// Пары, заявки и встречи вошедшего пользователя с именами собеседников
import { colorFor } from '@/pages/mentors/backendMentors'
import { avatarFor } from '@/shared/lib/avatar'
import {
  getMentee,
  getMentor,
  listCalendar,
  listMentorships,
  listRequests,
  myId,
  type CalendarMeeting,
  type Mentorship,
  type MentorshipRequest,
} from '@/shared/api/mentoring'

export type Person = { id: string; name: string; shortName: string; avatar: string; color: string }

// Ментору — менти, менти — ментор
// found = false: карточку не получили, имя временное
async function loadPerson(id: string, isMentor: boolean): Promise<Person & { found: boolean }> {
  let first = ''
  let last = ''
  let photo: string | null = null
  if (isMentor) {
    const mentor = await getMentor(id).catch(() => null)
    first = mentor?.firstName ?? ''
    last = mentor?.lastName ?? ''
    photo = mentor?.photoUrl ?? null
  } else {
    const card = await getMentee(id).catch(() => null)
    first = card?.firstName ?? ''
    last = card?.lastName ?? ''
    photo = card?.photoUrl ?? null
  }
  const name = `${first} ${last}`.trim() || (isMentor ? 'Наставник' : 'Менти')
  const shortName = last ? `${first} ${last.charAt(0)}.` : name
  return { id, name, shortName, avatar: avatarFor(name, photo), color: colorFor(id), found: Boolean(first) }
}

const people = new Map<string, Promise<Person>>()
export function person(id: string, isMentor: boolean) {
  const key = `${isMentor ? 'mentor' : 'mentee'}:${id}`
  let promise = people.get(key)
  if (!promise) {
    promise = loadPerson(id, isMentor).then(({ found, ...person }) => {
      // Без карточки не запоминаем — в следующий раз спросим снова
      if (!found) people.delete(key)
      return person
    })
    people.set(key, promise)
  }
  return promise
}

// Я ментор в этой паре или заявке
export const iAmMentor = (item: { mentorId: string }) => item.mentorId === myId()

// Собеседник по паре или заявке
export const otherOf = (item: { mentorId: string; menteeId: string }) =>
  iAmMentor(item) ? person(item.menteeId, false) : person(item.mentorId, true)

export type PairItem = { pair: Mentorship; other: Person }
export type RequestItem = { request: MentorshipRequest; other: Person }
export type MeetingItem = { meeting: CalendarMeeting; other: Person | null }

export async function loadPairs(): Promise<PairItem[]> {
  const pairs = await listMentorships()
  return Promise.all(pairs.map(async (pair) => ({ pair, other: await otherOf(pair) })))
}

export async function loadRequests(): Promise<RequestItem[]> {
  const requests = await listRequests()
  const sorted = [...requests].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  return Promise.all(sorted.map(async (request) => ({ request, other: await otherOf(request) })))
}

// Встречи за период вместе с отменёнными: собеседника находим по паре
export async function loadMeetings(from: Date, to: Date, pairs?: PairItem[]): Promise<MeetingItem[]> {
  const [meetings, pairList] = await Promise.all([listCalendar(from, to, true), pairs ? Promise.resolve(pairs) : loadPairs()])
  const byPair = new Map(pairList.map((item) => [item.pair.id, item.other]))
  return meetings
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    .map((meeting) => ({ meeting, other: byPair.get(meeting.mentorshipId) ?? null }))
}

// Момент уже прошёл
export const isPast = (iso: string) => Date.parse(iso) <= Date.now()

// ---------- Подписи ----------

const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря']

export const dateLabel = (iso: string, withYear = false) => {
  const date = new Date(iso)
  const base = `${date.getDate()} ${MONTHS[date.getMonth()]}`
  return withYear || date.getFullYear() !== new Date().getFullYear() ? `${base} ${date.getFullYear()}` : base
}

export const timeLabel = (iso: string) => new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })

export const PAIR_STATUS: Record<Mentorship['status'], string> = {
  active: 'Идёт',
  completed: 'Завершена',
  terminated: 'Прекращена досрочно',
}

export const REQUEST_STATUS: Record<MentorshipRequest['status'], string> = {
  pending: 'Ждёт ответа',
  accepted: 'Принята',
  rejected: 'Отклонена',
  cancelled: 'Отменена',
}
