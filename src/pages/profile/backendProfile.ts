import { useEffect, useState } from 'react'
import { getMentor, isActive, isLoggedIn, myId, pairProgress, shortName, type Mentorship } from '@/shared/api/mentoring'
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

// Расписания на бэкенде пока нет: дни и время пустые
export const availability = (data: Partial<AvailabilityData>): AvailabilityData => ({
  days: [],
  from: '',
  to: '',
  timezone: 'МСК',
  formats: [],
  city: '',
  ...data,
})

// История пар: у менти — наставники, у ментора — менти без имён (бэкенд их не отдаёт)
export function pairHistory(pairs: Mentorship[], goal: string): Promise<HistoryItem[]> {
  const me = myId()
  const sorted = [...pairs].sort((a, b) => Number(isActive(b)) - Number(isActive(a)) || b.startsAt.localeCompare(a.startsAt))
  return Promise.all(
    sorted.map(async (pair, index) => {
      const iAmMentor = pair.mentorId === me
      const mentor = iAmMentor ? null : await getMentor(pair.mentorId).catch(() => null)
      const name = mentor ? shortName(mentor.firstName, mentor.lastName) : iAmMentor ? `Менти ${index + 1}` : 'Наставник'
      return {
        id: pair.id,
        name,
        position: mentor?.position.name ?? `Наставничество на ${pair.durationMonths} мес.`,
        photo: avatarFor(name, mentor?.photoUrl ?? null),
        current: isActive(pair),
        period: pairPeriod(pair),
        goal,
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
    load()
      .then((value) => alive && setData(value))
      .catch(() => alive && setData(demo))
    return () => {
      alive = false
    }
  }, [load, demo])
  return data
}
