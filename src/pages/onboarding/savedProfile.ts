// Анкета менти для ИИ-подбора. Пока бэкенд не считает подбор сам, храним её в браузере
// и переводим значения анкеты (локальные или из справочников бэкенда) в термины ИИ-сервиса

import { catalogName } from '@/shared/api/catalogs'
import type { StudentProfile } from '@/shared/api/matching'
import type { MenteeProfile } from '@/shared/api/mentoring'
import type { BasicInfo } from './BasicInfoStep'
import type { Goal } from './GoalStep'
import type { Preferences } from './PreferencesStep'

const KEY = 'kurator.studentProfile.v1'

// Навыки, которые знает ИИ-сервис; у бэкенда названия бывают другими
const SKILLS: Record<string, string> = {
  Интерфейсы: 'Интерфейсы',
  'UI-дизайн': 'Интерфейсы',
  'UX-исследования': 'Интерфейсы',
  'Графический дизайн': 'Графический дизайн',
  Figma: 'Графический дизайн',
  'C#': 'C#',
  '.NET': 'C#',
  Python: 'Python',
  JavaScript: 'JavaScript',
  TypeScript: 'JavaScript',
  'HTML и CSS': 'JavaScript',
  'Node.js': 'JavaScript',
  Angular: 'JavaScript',
  Vue: 'JavaScript',
  React: 'React',
  SQL: 'SQL',
  PostgreSQL: 'SQL',
  'Аналитика данных': 'Аналитика данных',
  'Анализ данных': 'Аналитика данных',
  'Машинное обучение': 'Машинное обучение',
  'Управление проектами': 'Управление проектами',
  'Agile и Scrum': 'Управление проектами',
  'Управление продуктом': 'Управление проектами',
  'Управление командой': 'Управление проектами',
  Маркетинг: 'Маркетинг',
}

const TASKS: Record<string, string> = {
  'Освоить новую профессию': 'Освоить новую профессию',
  'Сменить профессию': 'Освоить новую профессию',
  'Подготовиться к собеседованию': 'Подготовиться к собеседованию',
  'Разобраться в рабочем проекте': 'Разобраться в рабочем проекте',
  'Разобрать свой проект': 'Разобраться в рабочем проекте',
  'Построить карьерный план': 'Построить карьерный план',
  'Составить план развития': 'Построить карьерный план',
  'Получить повышение': 'Построить карьерный план',
  'Прокачать навыки': 'Прокачать навыки',
  'Освоить новый навык': 'Прокачать навыки',
  'Получить обратную связь по работам': 'Получить обратную связь по работам',
  'Подготовить резюме и портфолио': 'Получить обратную связь по работам',
}

// Локальные значения анкеты уже в терминах ИИ, названия из бэкенда переводим
const CODES: Record<string, string> = {
  Онлайн: 'online',
  Офлайн: 'offline',
  Смешанный: 'mixed',
  '1–2 часа в неделю': '1-2',
  '3–5 часов в неделю': '3-5',
  '6–10 часов в неделю': '6-10',
  'Более 10 часов в неделю': '10+',
  '1 месяц': '1m',
  '3 месяца': '3m',
  '6 месяцев': '6m',
  '1 год': '6m+',
  'Без срока': '6m+',
  Русский: 'ru',
  Английский: 'en',
  Немецкий: 'de',
  Французский: 'fr',
  Испанский: 'es',
  Китайский: 'zh',
}

const code = (value: string) => {
  const name = catalogName(value)
  return CODES[name] ?? name
}

// Те же переводы для анкет менторов из бэкенда
export const mlCode = code
export const mlSkill = (name: string): string | undefined => SKILLS[name]

const mapList = (values: string[], table: Record<string, string>) => [
  ...new Set(values.map((value) => table[catalogName(value)]).filter((value): value is string => Boolean(value))),
]

const toNumber = (value: string) => (value.trim() ? Number(value) : undefined)

export function saveStudentProfile(basic: BasicInfo, preferences: Preferences, goal: Goal) {
  const skills = mapList(preferences.skills, SKILLS)
  const tasks = mapList(preferences.tasks, TASKS)
  // ИИ нужны хотя бы один навык и одна задача; иначе подбор останется по демо-анкете
  if (skills.length === 0 || tasks.length === 0) return
  const profile: StudentProfile = {
    id: 'site-mentee',
    first_name: basic.firstName.trim() || 'Менти',
    city: catalogName(basic.city),
    language: code(basic.language) || 'ru',
    skills,
    level: preferences.level,
    tasks,
    format: code(preferences.format),
    availability: code(preferences.availability),
    budget_from: toNumber(preferences.budgetFrom),
    budget_to: toNumber(preferences.budgetTo),
    goal: goal.goal.trim(),
    deadline: code(goal.deadline),
  }
  try {
    window.localStorage.setItem(KEY, JSON.stringify(profile))
  } catch {
    // Хранилище недоступно — подбор будет по демо-анкете
  }
}

// Уровень менти по самому высокому уровню его навыков
function studentLevel(levels: string[]) {
  if (levels.some((name) => /продвин|эксперт/i.test(name))) return 'advanced'
  if (levels.some((name) => /уверен|средн/i.test(name))) return 'intermediate'
  return 'basic'
}

const toMoney = (value: string | null) => (value ? Math.round(Number(value)) : undefined)

// Анкета для ИИ из профиля менти на бэкенде; null — ИИ не с чем сравнивать
export function studentFromBackend(profile: MenteeProfile): StudentProfile | null {
  const skills = mapList(
    profile.skills.map((item) => item.name),
    SKILLS,
  )
  const tasks = mapList(
    profile.tasks.map((item) => item.name),
    TASKS,
  )
  if (skills.length === 0 || tasks.length === 0) return null
  const goal = profile.goals[0]
  return {
    id: profile.userId,
    first_name: profile.personal.firstName,
    city: profile.personal.city.name,
    language: code(profile.personal.language.name) || 'ru',
    skills,
    level: studentLevel(profile.ownedSkills.map((item) => item.level.name)),
    tasks,
    format: code(profile.format.name),
    availability: code(profile.weeklyAvailability.name),
    budget_from: toMoney(profile.budgetFrom),
    budget_to: toMoney(profile.budgetTo),
    goal: goal?.text ?? '',
    deadline: goal ? code(goal.deadline.name) : '6m+',
  }
}

// null — анкету ещё не заполняли
export function loadStudentProfile(): StudentProfile | null {
  try {
    const raw = window.localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as StudentProfile) : null
  } catch {
    return null
  }
}
