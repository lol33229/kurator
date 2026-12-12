// Главная ментора из бэкенда: имя, новые заявки, менти и встречи; без входа — демо-данные
import { useCallback, useEffect, useState } from 'react'
import {
  acceptRequest,
  emailName,
  getMentee,
  getMyMentorProfile,
  isActive,
  isLoggedIn,
  listCalendar,
  listMentorships,
  listRequests,
  menteeName,
  type MenteeCard,
  rejectRequest,
  requestState,
  shortName,
} from '@/shared/api/mentoring'
import { avatarFor } from '@/shared/lib/avatar'
import { CALENDAR_START, EVENTS, MENTEES, MENTOR, REQUESTS, type MenteeRequest, type MentorEvent, type MenteeRow } from './data'

export type MentorHome = {
  // demo — примеры, backend — данные с сервера
  source: 'demo' | 'backend'
  firstName: string
  shortName: string
  avatar: string
  requests: MenteeRequest[]
  mentees: MenteeRow[]
  events: MentorEvent[]
  calendarStart: Date
}

const DEMO: MentorHome = {
  source: 'demo',
  ...MENTOR,
  requests: REQUESTS,
  mentees: MENTEES,
  events: EVENTS,
  calendarStart: CALENDAR_START,
}

const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']
const DAY = 24 * 60 * 60 * 1000

const time = (date: Date) => date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
const isoDate = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

// Если карточка менти не загрузилась
const MENTEE_NAME = 'Новый менти'

async function load(): Promise<MentorHome> {
  const now = new Date()
  const [profile, requests, mentorships, meetings] = await Promise.all([
    getMyMentorProfile().catch(() => null),
    listRequests(),
    listMentorships(),
    // Бэкенд отдаёт календарь не больше чем за 90 суток
    listCalendar(now, new Date(now.getTime() + 89 * DAY)).catch(() => []),
  ])
  // Карточки менти из заявок и пар — для имён и целей
  const ids = [...new Set([...requests.map((item) => item.menteeId), ...mentorships.map((item) => item.menteeId)])]
  const cards = new Map<string, MenteeCard | null>(
    await Promise.all(ids.map(async (id) => [id, await getMentee(id).catch(() => null)] as const)),
  )
  const firstName = profile?.personal.firstName ?? MENTOR.firstName
  const name = profile ? shortName(profile.personal.firstName, profile.personal.lastName) : MENTOR.shortName

  const events: MentorEvent[] = meetings
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    .map((meeting) => {
      const start = new Date(meeting.startsAt)
      return {
        id: meeting.entityId,
        date: isoDate(start),
        day: start.getDate(),
        month: MONTHS[start.getMonth()],
        title: meeting.title || 'Встреча с менти',
        time: `${time(start)} - ${time(new Date(meeting.endsAt))}`,
        place: '',
      }
    })
  const nextByPair = new Map<string, Date>()
  for (const meeting of meetings) {
    const start = new Date(meeting.startsAt)
    const known = nextByPair.get(meeting.mentorshipId)
    if (!known || start < known) nextByPair.set(meeting.mentorshipId, start)
  }

  const mentees: MenteeRow[] = mentorships.filter(isActive).map((pair, index) => {
    const start = Date.parse(pair.startsAt)
    const progress = Math.round(Math.min(1, Math.max(0, (now.getTime() - start) / (Date.parse(pair.plannedEndsAt) - start))) * 100)
    const next = nextByPair.get(pair.id)
    const card = cards.get(pair.menteeId) ?? null
    const label = menteeName(card) ?? `Менти ${index + 1}`
    return {
      id: pair.id,
      name: label,
      goal: card?.goals?.[0]?.text ?? `Наставничество на ${pair.durationMonths} мес.`,
      nextMeeting: next ? `${next.getDate()} ${MONTHS[next.getMonth()]}, ${time(next)}` : null,
      progress,
      photo: avatarFor(label),
      backend: true,
    }
  })

  return {
    source: 'backend',
    firstName,
    shortName: name,
    avatar: avatarFor(name, profile?.personal.photoUrl),
    requests: requests
      .filter((request) => requestState(request) === 'pending')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((request) => {
        const card = cards.get(request.menteeId) ?? null
        const label = menteeName(card) ?? MENTEE_NAME
        return {
          id: request.id,
          name: label,
          position: `На ${request.durationMonths} мес.`,
          goal: request.message || card?.goals?.[0]?.text || 'не указана',
          compatibility: null,
          photo: avatarFor(label, card?.photoUrl),
          backend: true,
        }
      }),
    mentees,
    events,
    calendarStart: events[0] ? new Date(events[0].date) : new Date(now.getFullYear(), now.getMonth(), 1),
  }
}

export function useMentorHome() {
  // Пока грузим данные вошедшего ментора — пустые карточки, а не чужие примеры
  const [home, setHome] = useState<MentorHome>(() =>
    isLoggedIn()
      ? { ...DEMO, source: 'backend', firstName: '', shortName: emailName(), avatar: avatarFor(emailName()), requests: [], mentees: [], events: [] }
      : DEMO,
  )
  const [toast, setToast] = useState<string | null>(null)

  useEffect(() => {
    if (!isLoggedIn()) return
    let alive = true
    load()
      .then((data) => alive && setHome(data))
      .catch(() => alive && setHome(DEMO))
    return () => {
      alive = false
    }
  }, [])

  const removeRequest = (id: string) => setHome((current) => ({ ...current, requests: current.requests.filter((item) => item.id !== id) }))

  // Ответ на заявку: в демо просто убираем её, на бэкенде — принимаем или отклоняем
  const answer = (id: string, accepted: boolean) => {
    removeRequest(id)
    if (home.source !== 'backend') return
    const action = accepted ? acceptRequest(id) : rejectRequest(id)
    action
      .then(() => {
        setToast(accepted ? 'Заявка принята — менти появится в списке' : 'Заявка отклонена')
        if (accepted) load().then(setHome).catch(() => undefined)
      })
      .catch(() => {
        setToast('Не получилось ответить на заявку, попробуйте ещё раз')
        load().then(setHome).catch(() => undefined)
      })
  }

  const hideToast = useCallback(() => setToast(null), [])
  return { home, answer, toast, hideToast }
}
