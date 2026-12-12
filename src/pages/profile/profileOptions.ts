import { createContext, useContext } from 'react'
import { loadCatalog } from '@/shared/api/catalogs'
import { DIRECTIONS, GOAL_TERMS, LEVELS, POPULAR_SKILLS, PRICE_MODELS } from './editOptions'

// Списки для форм профиля: из справочников бэкенда, без входа — локальные

export type ProfileOptions = {
  // true — значения сохраняются на сервер и должны быть из справочников
  backend: boolean
  levels: string[]
  directions: string[]
  goalTerms: string[]
  priceModels: string[]
  popularSkills: string[]
  // Подсказки при вводе: все навыки и города из справочников
  skills: string[]
  cities: string[]
}

const LOCAL_LIST: ProfileOptions = {
  backend: false,
  levels: LEVELS,
  directions: DIRECTIONS,
  goalTerms: GOAL_TERMS,
  priceModels: PRICE_MODELS,
  popularSkills: POPULAR_SKILLS,
  skills: [],
  cities: [],
}

export const LOCAL_OPTIONS = LOCAL_LIST

export const ProfileOptionsContext = createContext<ProfileOptions>(LOCAL_LIST)

export const useProfileOptions = () => useContext(ProfileOptionsContext)

const names = (kind: string) => loadCatalog(kind).then((items) => items.map((item) => item.name))

export async function loadProfileOptions(): Promise<ProfileOptions> {
  const [levels, directions, goalTerms, priceModels, skills, cities] = await Promise.all(
    ['skill-levels', 'mentoring-directions', 'goal-deadlines', 'pricing-models', 'skills', 'cities'].map(names),
  )
  return { backend: true, levels, directions, goalTerms, priceModels, popularSkills: skills.slice(0, 6), skills, cities }
}
