// Менторы с бэкенда: карточки для поиска и анкеты для ИИ-подбора
import { useEffect, useState } from 'react'
import { mlCode, mlSkill } from '@/pages/onboarding/savedProfile'
import { isLoggedIn, listMentors, type BackendMentor } from '@/shared/api/mentoring'
import type { MentorProfile } from '@/shared/api/matching'
import { SEARCH_MENTORS, type Format, type SearchMentor } from './data'
import { MENTOR_PROFILES } from './matchProfiles'

const COLORS = ['#7c6cf2', '#e07a5f', '#3d9970', '#f2a541', '#4a90d9', '#c0587e', '#2bb3a6', '#8a6d3b']

// Один и тот же цвет аватарки для одного человека
const colorFor = (id: string) => COLORS[[...id].reduce((sum, char) => sum + char.charCodeAt(0), 0) % COLORS.length]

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

// ---------- Анкета для ИИ ----------

// ML-сервис принимает только значения из своих списков
const LANGUAGES = ['ru', 'en', 'de', 'fr', 'es', 'zh']
const POSITIONS = [
  'Frontend-разработчик',
  'Backend-разработчик',
  'UX/UI-дизайнер',
  'Графический дизайнер',
  'Аналитик данных',
  'ML-инженер',
  'Тестировщик',
  'Проектный менеджер',
  'Маркетолог',
  'Тимлид',
]
const DIRECTIONS = ['Освоение профессии', 'Подготовка к собеседованию', 'Карьерный рост', 'Ревью кода и работ', 'Помощь с проектом', 'Soft skills']
const FORMATS = ['online', 'offline', 'mixed']
const AVAILABILITY = ['1-2', '3-5', '6-10', '10+']
const EXPERIENCE = ['1-3', '3-5', '5-10']

// Направления бэкенда называются иначе, чем в ИИ-сервисе
const DIRECTION_NAMES: Record<string, string> = {
  'Подготовка к собеседованиям': 'Подготовка к собеседованию',
  'Смена профессии': 'Освоение профессии',
  'Hard skills': 'Освоение профессии',
  'Код-ревью и архитектура': 'Ревью кода и работ',
  'Запуск своего проекта': 'Помощь с проектом',
  'Управление командой': 'Карьерный рост',
}

function mlPosition(name: string) {
  if (POSITIONS.includes(name)) return name
  if (/аналит/i.test(name)) return 'Аналитик данных'
  if (/ml|data|машин/i.test(name)) return 'ML-инженер'
  if (/front|фронт/i.test(name)) return 'Frontend-разработчик'
  if (/граф/i.test(name)) return 'Графический дизайнер'
  if (/дизайн|ux|ui/i.test(name)) return 'UX/UI-дизайнер'
  if (/тест|qa/i.test(name)) return 'Тестировщик'
  if (/маркет/i.test(name)) return 'Маркетолог'
  if (/лид|lead|cto/i.test(name)) return 'Тимлид'
  if (/менеджер|продукт|product|manager/i.test(name)) return 'Проектный менеджер'
  return 'Backend-разработчик'
}

function mlExperience(name: string) {
  if (/менее|меньше/i.test(name)) return '<1'
  if (/более|больше|\+/i.test(name)) return '10+'
  const code = numbers(name).slice(0, 2).join('-')
  return EXPERIENCE.includes(code) ? code : '3-5'
}

function mlLevel(name: string) {
  if (/эксперт/i.test(name)) return 'expert'
  if (/продвин/i.test(name)) return 'advanced'
  if (/уверен|средн/i.test(name)) return 'confident'
  return 'basic'
}

// null — навыков ментора ИИ не знает, совместимость не посчитать
export function toMlProfile(mentor: BackendMentor): MentorProfile | null {
  const skills: Record<string, string> = {}
  for (const item of mentor.skills) {
    const skill = mlSkill(item.skill.name)
    if (skill) skills[skill] = mlLevel(item.level.name)
  }
  if (Object.keys(skills).length === 0) return null
  const directions = [
    ...new Set(mentor.directions.map((item) => DIRECTION_NAMES[item.name] ?? item.name).filter((name) => DIRECTIONS.includes(name))),
  ]
  const language = mlCode(mentor.language.name)
  const format = mlCode(mentor.format.name)
  const availability = mlCode(mentor.availability.name)
  return {
    id: mentor.userId,
    first_name: mentor.firstName,
    city: mentor.city.name,
    language: LANGUAGES.includes(language) ? language : 'ru',
    position: mlPosition(mentor.position.name),
    experience: mlExperience(mentor.experience.name),
    skills,
    directions: directions.length ? directions : ['Карьерный рост'],
    format: FORMATS.includes(format) ? format : 'online',
    availability: AVAILABILITY.includes(availability) ? availability : '3-5',
    price_model: { час: 'hour', сессия: 'session', пакет: 'package', месяц: 'month' }[priceUnit(mentor.pricingModel.name)] ?? 'hour',
    price: Math.round(Number(mentor.price) || 0),
    free_trial: mentor.hasFreeTrial,
    rating: mentor.rating && mentor.rating >= 1 ? Math.min(mentor.rating, 5) : undefined,
    reviews_count: mentor.reviewCount,
  }
}

// ---------- Каталог для страницы ----------

export type MentorCatalog = {
  // backend — настоящие менторы, demo — примеры (не вошли или бэкенд недоступен)
  source: 'loading' | 'backend' | 'demo'
  mentors: SearchMentor[]
  profiles: MentorProfile[]
}

const DEMO: MentorCatalog = { source: 'demo', mentors: SEARCH_MENTORS, profiles: MENTOR_PROFILES }

export function useMentorCatalog(): MentorCatalog {
  const [catalog, setCatalog] = useState<MentorCatalog>(() =>
    isLoggedIn() ? { source: 'loading', mentors: [], profiles: [] } : DEMO,
  )
  useEffect(() => {
    if (!isLoggedIn()) return
    let alive = true
    listMentors()
      .then((list) => {
        if (!alive) return
        // На бэкенде ещё нет менторов — показываем примеры, чтобы страница не была пустой
        if (list.length === 0) return setCatalog(DEMO)
        setCatalog({
          source: 'backend',
          mentors: list.map(toSearchMentor),
          profiles: list.map(toMlProfile).filter((profile): profile is MentorProfile => profile !== null),
        })
      })
      .catch(() => alive && setCatalog(DEMO))
    return () => {
      alive = false
    }
  }, [])
  return catalog
}
