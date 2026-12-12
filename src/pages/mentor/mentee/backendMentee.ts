// Анкета менти для страниц заявки и менти у ментора — из бэкенда
import { useEffect, useState } from 'react'
import { colorFor } from '@/pages/mentors/backendMentors'
import { isBackendId } from '@/shared/api/catalogs'
import { getMenteeMatch, type Recommendation } from '@/shared/api/matching'
import {
  getMentee,
  getMentor,
  getMentorship,
  getRequest,
  isActive,
  listCalendar,
  myId,
  requestState,
  type MenteeCard,
  type Mentorship,
  type MentorshipRequest,
  type RequestState,
} from '@/shared/api/mentoring'
import type { MatchFactor, MenteeDetails } from './menteeData'

const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']
const MONTHS_FULL = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря']
const DAY = 24 * 60 * 60 * 1000

const longDate = (iso: string) => {
  const date = new Date(iso)
  return `${date.getDate()} ${MONTHS_FULL[date.getMonth()]} ${date.getFullYear()}`
}
const time = (date: Date) => date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })

// Названия критериев ИИ-подбора
const CRITERIA: Record<string, string> = {
  skills: 'Навыки',
  goals: 'Цель',
  interests: 'Интересы',
  level: 'Уровень',
  availability: 'Доступность',
  format: 'Формат',
  duration: 'Срок',
  domain: 'Направление',
}

const yearsWord = (age: number) => {
  const tail = age % 10
  if (age % 100 >= 11 && age % 100 <= 14) return 'лет'
  if (tail === 1) return 'год'
  if (tail >= 2 && tail <= 4) return 'года'
  return 'лет'
}

const money = (value: string | null) => (value ? Math.round(Number(value)).toLocaleString('ru-RU') : null)

function factorsOf(match: Recommendation | null): MatchFactor[] {
  return (match?.factors ?? [])
    .filter((factor) => factor.weight > 0)
    .sort((a, b) => b.weight - a.weight)
    .map((factor) => ({
      label: CRITERIA[factor.criterion] ?? factor.criterion,
      value: Math.round(factor.score * 100),
      note: `Вес в подборе — ${Math.round(factor.weight * 100)}%`,
    }))
}

function toDetails(card: MenteeCard, mySkills: string[], match: Recommendation | null, dates: { request?: string; pair?: string }): MenteeDetails {
  const name = [card.firstName, card.lastName].filter(Boolean).join(' ') || 'Менти'
  const goal = card.goals?.[0]
  const from = money(card.budgetFrom)
  const to = money(card.budgetTo)
  const mine = mySkills.map((skill) => skill.toLowerCase())
  const about = [
    { label: 'Имя и фамилия', value: name },
    ...(card.age ? [{ label: 'Возраст', value: `${card.age} ${yearsWord(card.age)}` }] : []),
    ...(card.city?.name ? [{ label: 'Город', value: card.city.name }] : []),
  ]
  return {
    id: card.userId,
    name,
    initials: name
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => word.charAt(0).toUpperCase())
      .join(''),
    color: colorFor(card.userId),
    subtitle: card.tasks?.[0] ? `Менти · ${card.tasks[0].name.toLowerCase()}` : 'Менти',
    // Пояса в карточке менти нет
    timezone: 'не указан',
    languages: card.language?.name ?? 'Русский',
    requestDate: dates.request ? longDate(dates.request) : '',
    pairSince: dates.pair ? longDate(dates.pair) : '',
    about,
    // Уровней навыков в карточке нет — показываем интересы без уровня
    skills: (card.skills ?? []).map((skill) => ({ skill: skill.name, level: '' })),
    wantedSkills: (card.skills ?? []).map((skill) => ({ name: skill.name, matched: mine.includes(skill.name.toLowerCase()) })),
    level: '',
    tasks: (card.tasks ?? []).map((task) => task.name),
    format: card.format?.name ?? '—',
    availability: card.availability?.name ?? '—',
    budget: from || to ? `${from ?? 0}–${to ?? '…'} ₽` : 'не указан',
    goal: { title: goal?.text ?? 'Цель не указана', term: goal?.deadline?.name ?? '—', deadline: '' },
    compatibility: match?.score ?? 0,
    factors: factorsOf(match),
    // Срока ответа на заявку бэкенд не задаёт
    responseDays: 0,
    nextMeeting: { day: 0, month: '', title: '', time: '' },
  }
}

async function loadCard(menteeId: string) {
  const me = myId()
  // Совместимость считает ML-сервис по данным бэкенда
  const [card, mentor, match] = await Promise.all([
    getMentee(menteeId),
    me ? getMentor(me).catch(() => null) : null,
    getMenteeMatch(menteeId).catch(() => null),
  ])
  return { card, mySkills: mentor?.skills.map((item) => item.skill.name) ?? [], match }
}

// ---------- Заявка ----------

export type BackendRequest = { mentee: MenteeDetails; request: MentorshipRequest; state: RequestState }

export async function loadRequest(id: string): Promise<BackendRequest> {
  const request = await getRequest(id)
  const { card, mySkills, match } = await loadCard(request.menteeId)
  const mentee = toDetails(card, mySkills, match, { request: request.createdAt })
  // Сообщение из заявки — в конце «О себе»
  if (request.message) mentee.about.push({ label: 'Сообщение', value: request.message })
  return { mentee, request, state: requestState(request) }
}

// ---------- Свой менти ----------

export type BackendPair = { mentee: MenteeDetails; pair: Mentorship; hasMeeting: boolean }

export async function loadPair(id: string): Promise<BackendPair> {
  const pair = await getMentorship(id)
  const now = new Date()
  const [{ card, mySkills, match }, meetings] = await Promise.all([
    loadCard(pair.menteeId),
    listCalendar(now, new Date(now.getTime() + 89 * DAY)).catch(() => []),
  ])
  const mentee = toDetails(card, mySkills, match, { pair: pair.startsAt })
  const next = meetings.filter((item) => item.mentorshipId === pair.id).sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0]
  if (next) {
    const start = new Date(next.startsAt)
    mentee.nextMeeting = {
      day: start.getDate(),
      month: MONTHS[start.getMonth()],
      title: next.title || 'Встреча',
      time: `${time(start)} - ${time(new Date(next.endsAt))}`,
    }
  }
  if (!isActive(pair)) mentee.subtitle = 'Пара завершена'
  return { mentee, pair, hasMeeting: Boolean(next) }
}

// Загрузка по id из адреса; демо-id (не uuid) не трогаем
export function useBackendData<T>(id: string | undefined, load: (id: string) => Promise<T>) {
  const backend = Boolean(id && isBackendId(id))
  const [state, setState] = useState<{ id?: string; data: T | null; failed: boolean }>({ data: null, failed: false })
  useEffect(() => {
    if (!id || !backend) return
    let alive = true
    load(id)
      .then((data) => alive && setState({ id, data, failed: false }))
      .catch(() => alive && setState({ id, data: null, failed: true }))
    return () => {
      alive = false
    }
  }, [id, backend, load])
  const current = state.id === id ? state : { data: null, failed: false }
  return { backend, data: current.data, failed: current.failed, loading: backend && !current.data && !current.failed }
}
