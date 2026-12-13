// Менторы, заявки, пары, встречи и переписка на бэкенде
import { api, getSession } from './backend'

export type Lookup = { id: string; name: string }

type Page<T> = { items: T[]; nextCursor: string | null }

// Забираем все страницы списка; страниц немного, но ограничиваем на всякий случай
async function listAll<T>(path: string, maxPages = 10): Promise<T[]> {
  const items: T[] = []
  let cursor: string | null = null
  const glue = path.includes('?') ? '&' : '?'
  for (let page = 0; page < maxPages; page++) {
    const data: Page<T> = await api<Page<T>>(`${path}${glue}limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`)
    items.push(...data.items)
    if (!data.nextCursor) break
    cursor = data.nextCursor
  }
  return items
}

export const isLoggedIn = () => getSession() !== null

// Имя до загрузки профиля: часть почты до @
export const emailName = () => getSession()?.account.email.split('@')[0] ?? ''
export const myId = () => getSession()?.account.id

// ---------- Менторы ----------

export type BackendMentor = {
  userId: string
  firstName: string
  lastName: string
  age: number
  photoUrl: string | null
  city: Lookup
  language: Lookup
  position: Lookup
  currentWorkplace: { company: string; title: string } | null
  experience: Lookup
  skills: { skill: Lookup; level: Lookup }[]
  directions: Lookup[]
  format: Lookup
  availability: Lookup
  pricingModel: Lookup
  price: string
  hasFreeTrial: boolean
  rating: number | null
  reviewCount: number
  completedMentorshipCount: number
  nextAvailableAt: string | null
}

export async function listMentors(): Promise<BackendMentor[]> {
  // У поиска параметры с большой буквы
  const items: BackendMentor[] = []
  let cursor: string | null = null
  for (let page = 0; page < 10; page++) {
    const data: Page<{ mentor: BackendMentor }> = await api(`/mentors?Limit=100${cursor ? `&Cursor=${encodeURIComponent(cursor)}` : ''}`)
    items.push(...data.items.map((item) => item.mentor))
    if (!data.nextCursor) break
    cursor = data.nextCursor
  }
  return items
}

// Один ментор; одинаковые запросы со страницы не дублируем
const mentorCache = new Map<string, Promise<BackendMentor>>()
export function getMentor(id: string) {
  let promise = mentorCache.get(id)
  if (!promise) {
    promise = api<BackendMentor>(`/mentors/${id}`)
    promise.catch(() => mentorCache.delete(id))
    mentorCache.set(id, promise)
  }
  return promise
}

// ---------- Карточка менти для ментора ----------

// limited — до пары (только имя), related — после пары (с фамилией и фото)
export type MenteeCard = {
  visibility: 'limited' | 'related'
  userId: string
  firstName: string | null
  lastName?: string | null
  photoUrl?: string | null
  age?: number | null
  city: Lookup | null
  language: Lookup | null
  skills: Lookup[] | null
  tasks: Lookup[] | null
  format: Lookup | null
  availability: Lookup | null
  budgetFrom: string | null
  budgetTo: string | null
  goals: { id: string; text: string; deadline: Lookup | null; directions: Lookup[] }[] | null
}

const menteeCache = new Map<string, Promise<MenteeCard>>()
export function getMentee(id: string) {
  let promise = menteeCache.get(id)
  if (!promise) {
    promise = api<MenteeCard>(`/mentees/${id}`)
    promise.catch(() => menteeCache.delete(id))
    menteeCache.set(id, promise)
  }
  return promise
}

// Имя менти: «Дарья О.» или «Дарья»; null, если карточки нет
export const menteeName = (card: MenteeCard | null) =>
  card?.firstName ? shortName(card.firstName, card.lastName ?? '') : null

// ---------- Заявки ----------

export type MentorshipRequest = {
  id: string
  menteeId: string
  mentorId: string
  durationMonths: number
  message: string | null
  status: 'pending' | 'accepted' | 'rejected' | 'cancelled'
  createdAt: string
  decidedAt: string | null
  decisionReason: string | null
  mentorshipId: string | null
}

// Числовые статусы в схеме без расшифровки, поэтому смотрим на поля
export type RequestState = 'pending' | 'accepted' | 'declined'
// Отклонённые и отменённые заявки для экрана одинаково неактивны
export const requestState = (request: MentorshipRequest): RequestState =>
  request.status === 'pending' || request.status === 'accepted' ? request.status : 'declined'

export const listRequests = () => listAll<MentorshipRequest>('/mentorship-requests')

export const sendRequest = (mentorId: string, durationMonths: number, message?: string) =>
  api<MentorshipRequest>('/mentorship-requests', { method: 'POST', body: { mentorId, durationMonths, message } })

export const getRequest = (id: string) => api<MentorshipRequest>(`/mentorship-requests/${id}`)

export async function acceptRequest(id: string) {
  const result = await api<{ request: MentorshipRequest; mentorship: Mentorship }>(`/mentorship-requests/${id}/accept`, { method: 'POST' })
  // После пары бэкенд открывает фамилию и фото — старую карточку забываем
  menteeCache.delete(result.request.menteeId)
  return result
}

export const rejectRequest = (id: string, reason?: string) =>
  api<MentorshipRequest>(`/mentorship-requests/${id}/reject`, { method: 'POST', body: { reason } })

export const cancelRequest = (id: string, reason?: string) =>
  api<MentorshipRequest>(`/mentorship-requests/${id}/cancel`, { method: 'POST', body: { reason } })

// ---------- Пары ----------

export type Mentorship = {
  id: string
  requestId: string
  menteeId: string
  mentorId: string
  startsAt: string
  durationMonths: number
  plannedEndsAt: string
  status: 'active' | 'completed' | 'terminated'
  endedAt: string | null
}

export const isActive = (mentorship: Mentorship) => mentorship.status === 'active'

export const listMentorships = () => listAll<Mentorship>('/mentorships')

export const getMentorship = (id: string) => api<Mentorship>(`/mentorships/${id}`)

export type EndReason = 'unsatisfactory' | 'goals_changed' | 'other'

// Пара отработала свой срок
export const completeMentorship = (id: string, reason?: string) =>
  api<Mentorship>(`/mentorships/${id}/complete`, { method: 'POST', body: { reason: reason || null } })

// Досрочное завершение с причиной
export const terminateMentorship = (id: string, reasonCode: EndReason, reason?: string) =>
  api<Mentorship>(`/mentorships/${id}/terminate`, { method: 'POST', body: { reasonCode, reason: reason || null } })

// Сколько процентов срока пары уже прошло
export function pairProgress(pair: Mentorship, now = Date.now()) {
  if (pair.endedAt) return 100
  const start = Date.parse(pair.startsAt)
  const end = Date.parse(pair.plannedEndsAt)
  return Math.round(Math.min(1, Math.max(0, (now - start) / (end - start))) * 100)
}

// ---------- Встречи ----------

// Общие свободные окна пары по расписаниям обоих
export const getFreeSlots = async (mentorshipId: string, from: Date, to: Date) =>
  (
    await api<{ items: { startsAt: string; endsAt: string }[] }>(
      `/mentorships/${mentorshipId}/availability?from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}`,
    )
  ).items.map((item) => ({ start: new Date(item.startsAt), end: new Date(item.endsAt) }))

export type MeetingStatus = 'scheduled' | 'completed' | 'cancelled' | 'missed'

export type CalendarMeeting = {
  mentorshipId: string
  entityId: string
  startsAt: string
  endsAt: string
  status: MeetingStatus
  kind: string | null
  title: string | null
}

// Отменённые встречи по умолчанию не показываем
export const listCalendar = async (from: Date, to: Date, withCancelled = false) =>
  (
    await listAll<CalendarMeeting>(`/calendar?from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}`)
  ).filter((meeting) => withCancelled || meeting.status !== 'cancelled')

export type Meeting = {
  id: string
  mentorshipId: string
  startsAt: string
  endsAt: string
  locationOrUrl: string | null
  status: MeetingStatus
}

export const createMeeting = (mentorshipId: string, startsAt: Date, endsAt: Date, locationOrUrl?: string) =>
  api<Meeting>(`/mentorships/${mentorshipId}/meetings`, {
    method: 'POST',
    body: { startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(), locationOrUrl },
  })

export const rescheduleMeeting = (id: string, startsAt: Date, endsAt: Date, reason?: string) =>
  api<Meeting>(`/meetings/${id}/reschedule`, {
    method: 'POST',
    body: { startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(), reason: reason || null },
  })

export const cancelMeeting = (id: string, reason?: string) =>
  api<Meeting>(`/meetings/${id}/cancel`, { method: 'POST', body: { reason: reason || null } })

// Итог прошедшей встречи: состоялась или нет
export const setMeetingOutcome = (id: string, status: 'completed' | 'missed') =>
  api<Meeting>(`/meetings/${id}/outcome`, { method: 'PUT', body: { status } })

// ---------- Переписка ----------

export type Conversation = { id: string; menteeId: string; mentorId: string; createdAt: string }
export type ChatMessage = { id: string; clientMessageId: string; conversationId: string; senderId: string; body: string; createdAt: string }

export const listConversations = () => listAll<Conversation>('/conversations')

// Открыть чат с ментором (повторный вызов вернёт тот же чат)
export const openConversation = (mentorId: string) => api<Conversation>('/conversations', { method: 'POST', body: { mentorId } })

export async function listMessages(conversationId: string) {
  const messages = await listAll<ChatMessage>(`/conversations/${conversationId}/messages`, 5)
  return messages.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

export const sendMessage = (conversationId: string, body: string) =>
  api<ChatMessage>(`/conversations/${conversationId}/messages`, {
    method: 'POST',
    body: { clientMessageId: crypto.randomUUID(), body },
  })

// ---------- Мой профиль ----------

// Расписание в профиле: дни, время, пояс, форматы
export type BackendAvailability = {
  days: string[]
  startTime: string
  endTime: string
  timeZoneId: string
  formats: string[]
  meetingCity: Lookup | null
}

export type MenteeProfile = {
  userId: string
  personal: {
    firstName: string
    lastName: string
    age: number | null
    photoFileId: string | null
    photoUrl: string | null
    city: Lookup
    language: Lookup
    status: string | null
    university: string | null
    specialty: string | null
    aboutMe: string | null
  }
  ownedSkills: { skill: Lookup; level: Lookup }[]
  skills: Lookup[]
  tasks: Lookup[]
  format: Lookup
  weeklyAvailability: Lookup
  availability: BackendAvailability | null
  budgetFrom: string | null
  budgetTo: string | null
  goals: { id: string; text: string; deadline: Lookup; directions: Lookup[] }[]
}

// Одна загрузка на все страницы; ошибку не запоминаем
let menteeProfile: Promise<MenteeProfile> | null = null
export function getMenteeProfile() {
  menteeProfile ??= api<MenteeProfile>('/me/mentee-profile')
  menteeProfile.catch(() => {
    menteeProfile = null
  })
  return menteeProfile
}

export type MyMentorProfile = {
  userId: string
  personal: {
    firstName: string
    lastName: string
    age: number | null
    cityId: string | null
    languageId: string | null
    photoFileId: string | null
    photoUrl: string | null
  }
  positionId: string | null
  experienceId: string | null
  ownedSkills: { skillId: string; skillLevelId: string }[]
  directionIds: string[]
  formatId: string | null
  availabilityId: string | null
  availability: BackendAvailability | null
  pricingModelId: string | null
  price: string | null
  hasFreeTrial: boolean
  workplaces: { id: string; company: string; title: string; startYear: number | string; endYear: number | string | null; isCurrent: boolean }[]
}

export const getMyMentorProfile = () => api<MyMentorProfile>('/me/mentor-profile')

// Полная перезапись профиля ментора: берём текущий и меняем только переданное
export async function putMentorProfile(changes: Partial<Record<'personal' | 'ownedSkills' | 'directionIds' | 'pricingModelId' | 'price', unknown>>) {
  const current = await getMyMentorProfile()
  const { personal } = current
  return api<MyMentorProfile>('/me/mentor-profile', {
    method: 'PUT',
    body: {
      personal: {
        firstName: personal.firstName,
        lastName: personal.lastName,
        age: personal.age,
        cityId: personal.cityId,
        languageId: personal.languageId,
        photoFileId: personal.photoFileId,
      },
      positionId: current.positionId,
      experienceId: current.experienceId,
      ownedSkills: current.ownedSkills,
      directionIds: current.directionIds,
      formatId: current.formatId,
      availabilityId: current.availabilityId,
      pricingModelId: current.pricingModelId,
      price: current.price ?? '0.00',
      hasFreeTrial: current.hasFreeTrial,
      ...changes,
    },
  })
}

// Частичное обновление профиля: меняются только переданные поля
export const patchMentorProfile = (body: object) => api<MyMentorProfile>('/me/mentor-profile', { method: 'PATCH', body })

export async function patchMenteeProfile(body: object) {
  const profile = await api<MenteeProfile>('/me/mentee-profile', { method: 'PATCH', body })
  // Обновляем общий кэш, чтобы другие страницы видели новые данные
  menteeProfile = Promise.resolve(profile)
  return profile
}

// «Анна С.» из имени и фамилии
export const shortName = (firstName: string, lastName: string) =>
  lastName ? `${firstName} ${lastName.charAt(0)}.` : firstName
