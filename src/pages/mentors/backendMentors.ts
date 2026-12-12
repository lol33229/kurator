// Менторы с бэкенда: карточки для поиска и анкеты для ИИ-подбора
import { useEffect, useState } from 'react'
import { isLoggedIn, listMentors, type BackendMentor } from '@/shared/api/mentoring'
import type { MentorProfile } from '@/shared/api/matching'
import { SEARCH_MENTORS, type Format, type SearchMentor } from './data'
import { MENTOR_PROFILES } from './matchProfiles'

const COLORS = ['#7c6cf2', '#e07a5f', '#3d9970', '#f2a541', '#4a90d9', '#c0587e', '#2bb3a6', '#8a6d3b']

// Один и тот же цвет аватарки для одного человека
export const colorFor = (id: string) => COLORS[[...id].reduce((sum, char) => sum + char.charCodeAt(0), 0) % COLORS.length]

const numbers = (text: string) => (text.match(/\d+/g) ?? []).map(Number)

// Направление для фильтра по должности
function directionFor(position: string) {
  if (/аналит/i.test(position)) return 'Аналитика'
  if (/ml|data|машин/i.test(position)) return 'Data Science'
  if (/дизайн|ux|ui/i.test(position)) return 'Дизайн'
  if (/безопас/i.test(position)) return 'Информационная безопасность'
  if (/менеджер|продукт|product|manager|лид|lead|cto/i.test(position)) return 'Менеджмент продукта'
  return 'Разработка'
}

function formatFor(name: string): Format {
  if (/смеш|гибрид/i.test(name)) return 'смешанный'
  if (/офлайн|очно/i.test(name)) return 'очно'
  return 'онлайн'
}

// «За сессию» → «сессия» для подписи «5 000 ₽ / сессия»
function priceUnit(model: string) {
  if (/сесси/i.test(model) && /пакет/i.test(model)) return 'пакет'
  if (/сесси/i.test(model)) return 'сессия'
  if (/месяч|месяц/i.test(model)) return 'месяц'
  return 'час'
}

export function toSearchMentor(mentor: BackendMentor): SearchMentor {
  const name = `${mentor.firstName} ${mentor.lastName}`.trim()
  const position = mentor.currentWorkplace?.title || mentor.position.name
  const years = numbers(mentor.experience.name)
  const hours = numbers(mentor.availability.name)
  const price = Number(mentor.price) || 0
  return {
    id: mentor.userId,
    name,
    initials: `${mentor.firstName.charAt(0)}${mentor.lastName.charAt(0)}`.toUpperCase(),
    color: colorFor(mentor.userId),
    position,
    company: mentor.currentWorkplace?.company ?? '',
    direction: directionFor(mentor.position.name),
    skills: mentor.skills.map((item) => item.skill.name),
    // «Менее 1 года» — 0, «3–5 лет» — 3
    experience: /менее|меньше/i.test(mentor.experience.name) ? 0 : (years[0] ?? 0),
    formats: [formatFor(mentor.format.name)],
    hoursPerWeek: hours.length ? Math.max(...hours) : 0,
    // Срока наставничества в анкете ментора пока нет
    durations: [1, 3, 6],
    price: price === 0 ? null : price,
    priceUnit: priceUnit(mentor.pricingModel.name),
    rating: mentor.rating ?? 0,
    reviews: mentor.reviewCount,
    city: mentor.city.name,
    languages: [mentor.language.name],
    compatibility: 0,
    reasons: [],
  }
}

// ---------- Каталог для страницы ----------

export type MentorCatalog = {
  // backend — настоящие менторы, demo — примеры (не вошли или бэкенд недоступен)
  source: 'loading' | 'backend' | 'demo'
  mentors: SearchMentor[]
  // Анкеты для ИИ нужны только примерам: настоящих ML-сервис берёт из бэкенда сам
  profiles: MentorProfile[]
}

const NO_PROFILES: MentorProfile[] = []

const DEMO: MentorCatalog = { source: 'demo', mentors: SEARCH_MENTORS, profiles: MENTOR_PROFILES }

export function useMentorCatalog(): MentorCatalog {
  const [catalog, setCatalog] = useState<MentorCatalog>(() =>
    isLoggedIn() ? { source: 'loading', mentors: [], profiles: NO_PROFILES } : DEMO,
  )
  useEffect(() => {
    if (!isLoggedIn()) return
    let alive = true
    listMentors()
      .then((list) => {
        if (!alive) return
        // На бэкенде ещё нет менторов — показываем примеры, чтобы страница не была пустой
        if (list.length === 0) return setCatalog(DEMO)
        setCatalog({ source: 'backend', mentors: list.map(toSearchMentor), profiles: NO_PROFILES })
      })
      .catch(() => alive && setCatalog(DEMO))
    return () => {
      alive = false
    }
  }, [])
  return catalog
}
