// База знаний и диалоги с куратором хранятся в ML-сервисе: у бэкенда для них нет таблиц
import { getSession, refreshSession } from './backend'
import type { KnowledgeDocument } from './chatbot'
import { ML_URL } from './ml'

// Ключ куратора для локального показа без аккаунта куратора (.env.local)
export const CURATOR_KEY: string = import.meta.env.VITE_ML_CURATOR_KEY ?? ''

async function ml<T>(path: string, init: { method?: string; body?: unknown; auth?: boolean } = {}): Promise<T> {
  const call = () =>
    fetch(`${ML_URL}${path}`, {
      method: init.method ?? 'GET',
      headers: {
        ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(init.auth === false ? {} : { Authorization: `Bearer ${getSession()?.accessToken ?? ''}` }),
        ...(init.auth !== false && CURATOR_KEY ? { 'X-Curator-Key': CURATOR_KEY } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(30_000),
    })
  let response = await call()
  // Токен истёк — обновляем и пробуем ещё раз
  if (response.status === 401 && init.auth !== false && (await refreshSession())) response = await call()
  if (!response.ok) throw new Error(`ML-сервис ответил ${response.status}`)
  return response.json() as Promise<T>
}

// ---------- База знаний ----------

export type StoredKnowledge = KnowledgeDocument & { updated?: string | null }

// null — в сервисе базу ещё не сохраняли
export const getKnowledge = async () => (await ml<{ items: StoredKnowledge[] | null }>('/knowledge', { auth: false })).items

export const putKnowledge = (items: StoredKnowledge[]) => ml<{ items: StoredKnowledge[] }>('/knowledge', { method: 'PUT', body: { items } })

// ---------- Диалоги с куратором ----------

export type SupportStatus = 'Ждёт оператора' | 'В работе' | 'Завершён'
export type SupportMessage = { id: string; from: 'user' | 'bot' | 'curator' | 'system'; text: string; at: string }
export type SupportChat = {
  id: string
  user_id: string
  name: string
  role: 'Ментор' | 'Менти'
  initials: string
  color: string
  status: SupportStatus
  messages: SupportMessage[]
  updated_at: string
}

export type HandoffUser = { name: string; role: 'Ментор' | 'Менти'; initials: string; color: string }

export const getMySupportChat = () => ml<SupportChat | null>('/support/chats/me')

export const handoffToCurator = (user: HandoffUser, messages: { from: 'user' | 'bot'; text: string }[]) =>
  ml<SupportChat>('/support/chats/me/handoff', { method: 'POST', body: { ...user, messages } })

export const sendToCurator = (text: string) => ml<SupportChat>('/support/chats/me/messages', { method: 'POST', body: { text } })

export const listSupportChats = () => ml<SupportChat[]>('/support/chats')

export const replySupportChat = (id: string, text: string) =>
  ml<SupportChat>(`/support/chats/${id}/messages`, { method: 'POST', body: { text } })

export const setSupportStatus = (id: string, status: SupportStatus) =>
  ml<SupportChat>(`/support/chats/${id}/status`, { method: 'POST', body: { status } })

// ---------- Жалобы ----------

export type ComplaintStatus = 'Новая' | 'На рассмотрении' | 'Решена'
type Role = 'Ментор' | 'Менти'

export type ComplaintDraft = {
  target_id: string
  target_name: string
  target_role: Role
  from_name: string
  from_role: Role
  reason: string
  comment: string
}

export type StoredComplaint = ComplaintDraft & {
  id: string
  number: number
  from_id: string
  status: ComplaintStatus
  created_at: string
}

export const sendComplaint = (draft: ComplaintDraft) => ml<StoredComplaint>('/complaints', { method: 'POST', body: draft })

export const listComplaints = () => ml<StoredComplaint[]>('/complaints')

export const setComplaintStatusRemote = (id: string, status: ComplaintStatus) =>
  ml<StoredComplaint>(`/complaints/${id}/status`, { method: 'POST', body: { status } })
