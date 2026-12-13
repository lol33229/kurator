// Запросы к бэкенду платформы. В разработке /api пересылает dev-сервер Vite (см. vite.config.ts)

const API_BASE = import.meta.env.VITE_API_URL ?? '/api/v1'
const SESSION_KEY = 'kurator.session.v1'

export type Account = { id: string; email: string; roles: string[] }

type Session = { accessToken: string; refreshToken: string; account: Account }

type TokenPair = Session & { accessTokenExpiresAt: string; refreshTokenExpiresAt: string }

// Ошибка от бэкенда: статус, код и ошибки полей (если есть)
export class ApiError extends Error {
  status: number
  code?: string
  fields: Record<string, string[]>

  constructor(status: number, code: string | undefined, fields: Record<string, string[]>, message: string) {
    super(message)
    this.status = status
    this.code = code
    this.fields = fields
  }
}

// Бэкенд не ответил: нет сети, сервер упал или спит
export class BackendUnavailable extends Error {}

// ---------- Сессия ----------

export function getSession(): Session | null {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY)
    return raw ? (JSON.parse(raw) as Session) : null
  } catch {
    return null
  }
}

function saveSession(session: Session | null) {
  try {
    if (session) window.localStorage.setItem(SESSION_KEY, JSON.stringify(session))
    else window.localStorage.removeItem(SESSION_KEY)
  } catch {
    // Хранилище недоступно — сессия живёт до перезагрузки страницы
  }
}

// ---------- Запрос ----------

type Options = { method?: string; body?: unknown; auth?: boolean }

async function send(path: string, { method = 'GET', body, auth = true }: Options, token?: string) {
  const headers: Record<string, string> = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (auth && token) headers.Authorization = `Bearer ${token}`
  try {
    return await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      // Сервер бывает медленным (до 15 с и больше), поэтому ждём с запасом
      signal: AbortSignal.timeout(30_000),
    })
  } catch {
    throw new BackendUnavailable('Бэкенд не отвечает')
  }
}

async function toError(response: Response): Promise<Error> {
  // 5xx и ответы прокси без бэкенда считаем недоступностью
  if (response.status >= 500) return new BackendUnavailable(`Бэкенд ответил ${response.status}`)
  let data: { title?: string; code?: string; errors?: Record<string, string[]> } = {}
  try {
    data = await response.json()
  } catch {
    // Тело не JSON — хватит статуса
  }
  return new ApiError(response.status, data.code, data.errors ?? {}, data.title ?? `Ошибка ${response.status}`)
}

let refreshing: Promise<boolean> | null = null

// Сессия истекла и не обновилась — приложение отправляет на вход, а не в демо
export const SESSION_LOST = 'kurator:session-lost'

// Обновляем токен один раз, даже если сразу несколько запросов получили 401
async function refresh(): Promise<boolean> {
  const session = getSession()
  if (!session) return false
  refreshing ??= (async () => {
    const response = await send('/session/refresh', { method: 'POST', body: { refreshToken: session.refreshToken }, auth: false })
    if (!response.ok) {
      saveSession(null)
      window.dispatchEvent(new Event(SESSION_LOST))
      return false
    }
    const pair: TokenPair = await response.json()
    saveSession({ accessToken: pair.accessToken, refreshToken: pair.refreshToken, account: pair.account })
    return true
  })().finally(() => {
    refreshing = null
  })
  return refreshing
}

// Роль появляется после анкеты, а старый токен выдан без неё — берём новый
export const refreshSession = refresh

// Одинаковые GET за пару секунд отдаём из одного запроса: бэкенд медленный,
// а шапка и страница часто спрашивают одно и то же одновременно
const RECENT_MS = 3000
const recent = new Map<string, { at: number; promise: Promise<unknown> }>()

export function api<T>(path: string, options: Options = {}): Promise<T> {
  const method = options.method ?? 'GET'
  if (method !== 'GET') {
    // Что-то изменили — прежние ответы больше не верны
    recent.clear()
    return request<T>(path, options)
  }
  const key = `${getSession()?.account.id ?? ''} ${path}`
  const hit = recent.get(key)
  if (hit && Date.now() - hit.at < RECENT_MS) return hit.promise as Promise<T>
  const promise = request<T>(path, options)
  recent.set(key, { at: Date.now(), promise })
  promise.catch(() => recent.delete(key))
  return promise
}

async function request<T>(path: string, options: Options): Promise<T> {
  let response = await send(path, options, getSession()?.accessToken)
  const staleRoles = response.status === 403 && getSession()?.account.roles.length === 0
  if ((response.status === 401 || staleRoles) && options.auth !== false && (await refresh())) {
    response = await send(path, options, getSession()?.accessToken)
  }
  if (!response.ok) throw await toError(response)
  if (response.status === 204) return undefined as T
  const text = await response.text()
  return (text ? JSON.parse(text) : undefined) as T
}

// ---------- Файлы ----------

export type UploadedFile = { id: string; url: string }

// Загрузка файла (фото профиля). purpose — назначение файла для бэкенда
export async function uploadFile(file: File, purpose: string): Promise<UploadedFile> {
  const form = new FormData()
  form.append('purpose', purpose)
  form.append('file', file)
  const post = (token?: string) =>
    fetch(`${API_BASE}/files`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form,
      signal: AbortSignal.timeout(30_000),
    }).catch(() => {
      throw new BackendUnavailable('Бэкенд не отвечает')
    })
  let response = await post(getSession()?.accessToken)
  if (response.status === 401 && (await refresh())) response = await post(getSession()?.accessToken)
  if (!response.ok) throw await toError(response)
  return response.json()
}

// ---------- Аккаунт ----------

export type VerificationTicket = { verificationId: string; expiresAt: string; resendAvailableAt: string }

export const register = (email: string, password: string) =>
  api<VerificationTicket>('/accounts', { method: 'POST', body: { email, password }, auth: false })

export const confirmRegistration = (verificationId: string, code: string) =>
  api<Account>(`/accounts/${verificationId}/confirm`, { method: 'POST', body: { code }, auth: false })

export const resendCode = (verificationId: string) =>
  api<VerificationTicket>(`/accounts/${verificationId}/resend`, { method: 'POST', auth: false })

// Восстановление пароля: код приходит на почту, с ним задаём новый пароль
export const requestPasswordReset = (email: string) =>
  api<VerificationTicket>('/password-resets', { method: 'POST', body: { email }, auth: false })

export const resendPasswordReset = (verificationId: string) =>
  api<VerificationTicket>(`/password-resets/${verificationId}/resend`, { method: 'POST', auth: false })

export const confirmPasswordReset = (verificationId: string, code: string, newPassword: string) =>
  api<void>(`/password-resets/${verificationId}/confirm`, { method: 'POST', body: { code, newPassword }, auth: false })

export async function login(email: string, password: string): Promise<Account> {
  const pair = await api<TokenPair>('/session', { method: 'POST', body: { email, password }, auth: false })
  saveSession({ accessToken: pair.accessToken, refreshToken: pair.refreshToken, account: pair.account })
  // Вход отдаёт аккаунт без ролей, а обновлённый токен — с ними
  if (pair.account.roles.length === 0) await refresh()
  return getSession()?.account ?? pair.account
}

export async function logout() {
  const session = getSession()
  saveSession(null)
  if (!session) return
  try {
    await api('/session', { method: 'DELETE', body: { refreshToken: session.refreshToken }, auth: false })
  } catch {
    // Выходим в любом случае: локальная сессия уже удалена
  }
}

// Куда вести после входа: по роли из аккаунта
export function homeFor(account: Account) {
  const roles = account.roles.map((role) => role.toLowerCase())
  if (roles.some((role) => role.includes('admin') || role.includes('curator'))) return '/admin'
  if (roles.some((role) => role.includes('mentor'))) return '/mentor'
  if (roles.some((role) => role.includes('mentee') || role.includes('student'))) return '/student'
  // Ролей ещё нет — человек не заполнил анкету
  return '/onboarding'
}
