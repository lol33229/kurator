import { useEffect, useState } from 'react'
import { loadProfileOptions } from './profileOptions'
import { catalogId, loadCatalog } from '@/shared/api/catalogs'
import { uploadFile } from '@/shared/api/backend'
import { userError } from './useServerSave'
import type { SkillLevel } from './ProfileParts'
import { getMentee, getMentor, menteeName, isActive, isLoggedIn, myId, pairProgress, shortName, type BackendAvailability, type Mentorship } from '@/shared/api/mentoring'
import { avatarFor } from '@/shared/lib/avatar'
import type { AvailabilityData, PersonalData } from './EditableSections'
import type { HistoryItem } from './ProfileParts'

// Общие помощники для профилей с бэкенда

const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']
const day = (iso: string) => {
  const date = new Date(iso)
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`
}

// «С 11 дек 2026» или «11 дек 2026 - 11 мар 2027»
const pairPeriod = (pair: Mentorship) => (pair.endedAt ? `${day(pair.startsAt)} - ${day(pair.endedAt)}` : `С ${day(pair.startsAt)}`)

// Формат из справочника → чипы «Онлайн» / «Офлайн»
export function formatChips(name: string) {
  const value = name.toLowerCase()
  if (value.includes('смеш')) return ['Онлайн', 'Офлайн']
  if (value.includes('офлайн') || value.includes('очно')) return ['Офлайн']
  return value ? ['Онлайн'] : []
}

export const personal = (data: Partial<PersonalData> & Pick<PersonalData, 'firstName' | 'lastName'>): PersonalData => ({
  age: '',
  status: '',
  university: '',
  specialty: '',
  city: '',
  about: '',
  ...data,
})

export const availability = (data: Partial<AvailabilityData>): AvailabilityData => ({
  days: [],
  from: '',
  to: '',
  timezone: 'МСК',
  formats: [],
  city: '',
  ...data,
})

// ---------- Расписание: форма ↔ бэкенд ----------


const DAYS: Record<string, string> = {
  Пн: 'monday',
  Вт: 'tuesday',
  Ср: 'wednesday',
  Чт: 'thursday',
  Пт: 'friday',
  Сб: 'saturday',
  Вс: 'sunday',
}

// Пояса из формы в названия IANA, которые ждёт бэкенд
const ZONES: Record<string, string> = {
  'МСК −1': 'Europe/Kaliningrad',
  МСК: 'Europe/Moscow',
  'МСК +1': 'Europe/Samara',
  'МСК +2': 'Asia/Yekaterinburg',
  'МСК +3': 'Asia/Omsk',
  'МСК +4': 'Asia/Krasnoyarsk',
  'МСК +5': 'Asia/Irkutsk',
  'МСК +6': 'Asia/Yakutsk',
  'МСК +7': 'Asia/Vladivostok',
  'МСК +8': 'Asia/Magadan',
  'МСК +9': 'Asia/Kamchatka',
}

const FORMATS: Record<string, string> = { Онлайн: 'online', Офлайн: 'offline' }

const invert = (map: Record<string, string>) => Object.fromEntries(Object.entries(map).map(([key, value]) => [value, key]))
const ZONE_NAMES = invert(ZONES)
const FORMAT_NAMES = invert(FORMATS)

// Расписание с бэкенда → поля формы; null — расписание ещё не заполнено
export function fromBackendAvailability(value: BackendAvailability | null): Partial<AvailabilityData> {
  if (!value) return {}
  return {
    days: Object.keys(DAYS).filter((day) => value.days.includes(DAYS[day])),
    from: value.startTime.slice(0, 5),
    to: value.endTime.slice(0, 5),
    timezone: ZONE_NAMES[value.timeZoneId] ?? value.timeZoneId,
    formats: value.formats.map((format) => FORMAT_NAMES[format] ?? format),
    ...(value.meetingCity ? { city: value.meetingCity.name } : {}),
  }
}

// Поля формы → тело PATCH { availability }
export async function toBackendAvailability(data: AvailabilityData) {
  const offline = data.formats.includes('Офлайн') && data.city
  if (offline) await loadCatalog('cities').catch(() => [])
  return {
    days: data.days.map((day) => DAYS[day]),
    startTime: data.from,
    endTime: data.to,
    timeZoneId: ZONES[data.timezone] ?? 'Europe/Moscow',
    formats: data.formats.map((format) => FORMATS[format]).filter(Boolean),
    meetingCityId: offline ? (catalogId('cities', data.city) ?? null) : null,
  }
}

// История пар: у менти — наставники, у ментора — менти без имён (бэкенд их не отдаёт)
export function pairHistory(pairs: Mentorship[], goal: string): Promise<HistoryItem[]> {
  const me = myId()
  const sorted = [...pairs].sort((a, b) => Number(isActive(b)) - Number(isActive(a)) || b.startsAt.localeCompare(a.startsAt))
  return Promise.all(
    sorted.map(async (pair, index) => {
      const iAmMentor = pair.mentorId === me
      const mentor = iAmMentor ? null : await getMentor(pair.mentorId).catch(() => null)
      const mentee = iAmMentor ? await getMentee(pair.menteeId).catch(() => null) : null
      const name = mentor ? shortName(mentor.firstName, mentor.lastName) : iAmMentor ? (menteeName(mentee) ?? `Менти ${index + 1}`) : 'Наставник'
      const photoUrl = mentor?.photoUrl ?? mentee?.photoUrl ?? null
      return {
        id: pair.id,
        name,
        position: mentor?.position.name ?? `Наставничество на ${pair.durationMonths} мес.`,
        photo: avatarFor(name, photoUrl),
        current: isActive(pair),
        period: pairPeriod(pair),
        goal: mentee?.goals?.[0]?.text ?? goal,
        progress: pairProgress(pair),
      }
    }),
  )
}

// Данные страницы профиля: примеры без входа, null пока грузим, при ошибке — тоже примеры
export function useProfileData<T>(load: () => Promise<T>, demo: T): T | null {
  const [data, setData] = useState<T | null>(() => (isLoggedIn() ? null : demo))
  useEffect(() => {
    if (!isLoggedIn()) return
    let alive = true
    // Справочники для форм грузим сразу, а не после профиля
    loadProfileOptions().catch(() => undefined)
    load()
      .then((value) => alive && setData(value))
      .catch(() => alive && setData(demo))
    return () => {
      alive = false
    }
  }, [load, demo])
  return data
}

// ---------- Сохранение: названия из формы → id справочников ----------

// id по названию; если такого значения в справочнике нет — понятная ошибка
export function requireId(kind: string, name: string, what: string) {
  const id = catalogId(kind, name)
  if (!id) throw userError(`${what} «${name}» нет в списке — выберите из подсказок`)
  return id
}

export function skillIds(skills: SkillLevel[]) {
  return skills.map((item) => ({
    skillId: requireId('skills', item.skill, 'Навыка'),
    skillLevelId: requireId('skill-levels', item.level, 'Уровня'),
  }))
}

// Новое фото загружаем и отдаём его id; без нового — прежний id
export async function photoId(photo: File | null, current: string | null) {
  return photo ? (await uploadFile(photo, 'avatar')).id : current
}

export function ageNumber(age: string) {
  return age.trim() ? Number(age) : null
}

// Год из формы: пусто → null
export const yearOrNull = (value: string) => (value.trim() ? Number(value) : null)
