import {
  availability,
  formatChips,
  fromBackendAvailability,
  pairHistory,
  personal,
  toBackendAvailability,
  useProfileData,
} from '@/pages/profile/backendProfile'
import type { AvailabilityData, PersonalData } from '@/pages/profile/EditableSections'
import type { HistoryItem, Review, SkillLevel } from '@/pages/profile/ProfileParts'
import { catalogName, loadCatalog } from '@/shared/api/catalogs'
import { getMyMentorProfile, listMentorships, patchMentorProfile, shortName } from '@/shared/api/mentoring'
import { avatarFor } from '@/shared/lib/avatar'
import { AVAILABILITY, EXPERIENCE, HISTORY, MENTORSHIP, PROFILE, PROJECTS, REVIEWS, SKILLS, type Job } from './mentorProfileData'

export type MentorProfileView = {
  backend: boolean
  shortName: string
  headerAvatar: string
  photo: string
  personal: PersonalData
  skills: SkillLevel[]
  jobs: Job[]
  projects: typeof PROJECTS
  availability: AvailabilityData
  mentorship: typeof MENTORSHIP
  history: HistoryItem[]
  reviews: Review[]
}

const DEMO: MentorProfileView = {
  backend: false,
  ...PROFILE,
  skills: SKILLS,
  jobs: EXPERIENCE,
  projects: PROJECTS,
  availability: AVAILABILITY,
  mentorship: MENTORSHIP,
  history: HISTORY,
  reviews: REVIEWS,
}

// Названия моделей цены на бэкенде и в форме профиля отличаются
const PRICE_MODEL: Record<string, string> = { 'Пакет сессий': 'Пакет занятий', Помесячно: 'Подписка на месяц' }

// Профиль ментора приходит с id справочников — сначала грузим справочники
const CATALOGS = ['cities', 'positions', 'experience', 'skills', 'skill-levels', 'mentoring-directions', 'formats', 'availability', 'pricing-models']

async function load(): Promise<MentorProfileView> {
  const [profile, pairs] = await Promise.all([
    getMyMentorProfile(),
    listMentorships(),
    ...CATALOGS.map((kind) => loadCatalog(kind).catch(() => [])),
  ])
  const name = (id: string | null) => (id ? catalogName(id) : '')
  const { firstName, lastName } = profile.personal
  const avatar = avatarFor(`${firstName} ${lastName}`.trim(), profile.personal.photoUrl)
  const pricing = name(profile.pricingModelId)
  const experience = name(profile.experienceId)
  return {
    backend: true,
    shortName: shortName(firstName, lastName),
    headerAvatar: avatar,
    photo: avatar,
    personal: personal({
      firstName,
      lastName,
      age: profile.personal.age ? String(profile.personal.age) : '',
      status: [name(profile.positionId), experience && `опыт ${experience.toLowerCase()}`].filter(Boolean).join(', '),
      city: name(profile.personal.cityId),
    }),
    skills: profile.ownedSkills.map((item) => ({ skill: name(item.skillId), level: name(item.skillLevelId) })),
    jobs: profile.workplaces.map((place) => ({
      id: place.id,
      company: place.company,
      position: place.title,
      from: String(place.startYear),
      to: place.endYear === null ? '' : String(place.endYear),
      current: place.isCurrent,
    })),
    // Проектов и желаемого уровня менти на бэкенде пока нет
    projects: [],
    availability: availability({
      formats: formatChips(name(profile.formatId)),
      city: name(profile.personal.cityId),
      hours: name(profile.availabilityId),
      priceModel: PRICE_MODEL[pricing] ?? pricing,
      price: profile.price ? String(Math.round(Number(profile.price))) : '',
      ...fromBackendAvailability(profile.availability),
    }),
    mentorship: { directions: profile.directionIds.map(name), menteeLevels: [] },
    history: await pairHistory(pairs, 'не указана'),
    reviews: [],
  }
}

export const useMentorProfile = () => useProfileData(load, DEMO)

// Сохраняем расписание ментора; цену PATCH пока не принимает
export async function saveMentorAvailability(data: AvailabilityData) {
  await patchMentorProfile({ availability: await toBackendAvailability(data) })
}
