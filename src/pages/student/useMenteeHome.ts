// Главная менти: наставники, заявки, встречи и цель из бэкенда; без входа — демо-данные
import { useEffect, useState } from 'react'
import {
  getMentor,
  isActive,
  isLoggedIn,
  listCalendar,
  listMentorships,
  listRequests,
  requestState,
  shortName,
  type BackendMentor,
  type MenteeProfile,
} from '@/shared/api/mentoring'
import { avatarFor } from '@/shared/lib/avatar'
import { EVENTS, GOAL, MY_MENTORS, REQUESTS, type EventRow, type Goal, type Mentor, type RequestRow } from './data'

export type MenteeHome = {
  mentors: Mentor[]
  requests: RequestRow[]
  events: EventRow[]
  goal: Goal
}

const DEMO: MenteeHome = { mentors: MY_MENTORS, requests: REQUESTS, events: EVENTS, goal: GOAL }

// Пока грузим данные вошедшего менти — пустые карточки, а не чужие примеры
const LOADING: MenteeHome = { mentors: [], requests: [], events: [], goal: { title: 'Загружаем цель…', description: '', progress: 0 } }

const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']
const DAY = 24 * 60 * 60 * 1000

const time = (date: Date) => date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
const fullName = (mentor: BackendMentor) => `${mentor.firstName} ${mentor.lastName}`.trim()

// Навыки в карточку: три штуки и «+N»
const VISIBLE_TAGS = 4

function toMentorCard(mentor: BackendMentor): Mentor {
  const tags = mentor.skills.map((item) => item.skill.name)
  return {
    id: mentor.userId,
    name: fullName(mentor),
    position: mentor.currentWorkplace?.title || mentor.position.name,
    company: mentor.currentWorkplace?.company ?? '',
    photo: avatarFor(fullName(mentor), mentor.photoUrl),
    tags: tags.slice(0, VISIBLE_TAGS),
    moreTags: tags.length > VISIBLE_TAGS ? tags.length - VISIBLE_TAGS : undefined,
  }
}

async function load(profile: MenteeProfile | null): Promise<MenteeHome> {
  const now = new Date()
  const [mentorships, requests, meetings] = await Promise.all([
    listMentorships(),
    listRequests(),
    // Бэкенд отдаёт календарь не больше чем за 90 суток
    listCalendar(now, new Date(now.getTime() + 89 * DAY)).catch(() => []),
  ])
  const active = mentorships.filter(isActive)
  const mentorIds = [...new Set([...active.map((item) => item.mentorId), ...requests.map((item) => item.mentorId)])]
  const mentors = new Map(
    (await Promise.all(mentorIds.map((id) => getMentor(id).catch(() => null))))
      .filter((mentor): mentor is BackendMentor => mentor !== null)
      .map((mentor) => [mentor.userId, mentor]),
  )
  const mentorByPair = new Map(active.map((pair) => [pair.id, mentors.get(pair.mentorId)]))

  // Свежие заявки сверху; принятые уже видны карточкой наставника, но тоже показываем
  const requestRows: RequestRow[] = requests
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 3)
    .flatMap((request) => {
      const mentor = mentors.get(request.mentorId)
      if (!mentor) return []
      return [
        {
          id: request.id,
          name: shortName(mentor.firstName, mentor.lastName),
          position: mentor.currentWorkplace?.title || mentor.position.name,
          photo: avatarFor(fullName(mentor), mentor.photoUrl),
          status: requestState(request),
        },
      ]
    })

  const events: EventRow[] = meetings
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    .slice(0, 4)
    .map((meeting) => {
      const start = new Date(meeting.startsAt)
      const mentor = mentorByPair.get(meeting.mentorshipId)
      return {
        id: meeting.entityId,
        day: start.getDate(),
        month: MONTHS[start.getMonth()],
        title: meeting.title || (mentor ? `Встреча: ${fullName(mentor)}` : 'Встреча с наставником'),
        time: `${time(start)} - ${time(new Date(meeting.endsAt))}`,
        place: '',
      }
    })

  // Прогресс цели — сколько прошло от срока первой пары
  const goal = profile?.goals[0]
  const pair = active[0]
  const progress = pair
    ? Math.round(
        Math.min(1, Math.max(0, (now.getTime() - Date.parse(pair.startsAt)) / (Date.parse(pair.plannedEndsAt) - Date.parse(pair.startsAt)))) * 100,
      )
    : 0

  return {
    mentors: active.flatMap((pair) => {
      const mentor = mentors.get(pair.mentorId)
      return mentor ? [toMentorCard(mentor)] : []
    }),
    requests: requestRows,
    events,
    goal: goal
      ? { title: goal.text, description: `Срок: ${goal.deadline.name.toLowerCase()}`, progress }
      : { title: 'Цель не указана', description: 'Добавьте цель в профиле', progress: 0 },
  }
}

export function useMenteeHome(profile: MenteeProfile | null): MenteeHome {
  const [home, setHome] = useState(() => (isLoggedIn() ? LOADING : DEMO))
  useEffect(() => {
    if (!isLoggedIn()) return
    let alive = true
    // Бэкенд недоступен — остаются демо-данные
    load(profile)
      .then((data) => alive && setHome(data))
      .catch(() => alive && setHome(DEMO))
    return () => {
      alive = false
    }
  }, [profile])
  return home
}
