import { forgetCurrentUser } from '@/pages/account/currentUser'
import {
  ageNumber,
  availability,
  formatChips,
  photoId,
  requireId,
  skillIds,
  yearOrNull,
  fromBackendAvailability,
  pairHistory,
  personal,
  toBackendAvailability,
  useProfileData,
} from '@/pages/profile/backendProfile'
import type { AvailabilityData, PersonalData } from '@/pages/profile/EditableSections'
import type { HistoryItem, Review, SkillLevel } from '@/pages/profile/ProfileParts'
import { catalogName, isBackendId, loadCatalog } from '@/shared/api/catalogs'
import { getMyMentorProfile, listMentorships, patchMentorProfile, putMentorProfile, shortName, type MyMentorProfile } from '@/shared/api/mentoring'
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

// Профиль ментора приходит с id справочников — сначала грузим справочники
const CATALOGS = ['cities', 'positions', 'experience', 'skills', 'skill-levels', 'mentoring-directions', 'formats', 'availability', 'pricing-models']

const toJobs = (profile: MyMentorProfile): Job[] =>
  profile.workplaces.map((place) => ({
    id: place.id,
    company: place.company,
    position: place.title,
    from: String(place.startYear),
    to: place.endYear === null ? '' : String(place.endYear),
    current: place.isCurrent,
  }))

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
    jobs: toJobs(profile),
    // Проектов и желаемого уровня менти на бэкенде пока нет
    projects: [],
    availability: availability({
      formats: formatChips(name(profile.formatId)),
      city: name(profile.personal.cityId),
      hours: name(profile.availabilityId),
      priceModel: pricing,
      price: profile.price ? String(Math.round(Number(profile.price))) : '',
      ...fromBackendAvailability(profile.availability),
    }),
    mentorship: { directions: profile.directionIds.map(name), menteeLevels: [] },
    history: await pairHistory(pairs, 'не указана'),
    reviews: [],
  }
}

export const useMentorProfile = () => useProfileData(load, DEMO)

// ---------- Сохранение на сервер ----------

// Цена в формате бэкенда: «2000.00»
const money = (value: string | undefined) => `${Math.round(Number(value) || 0)}.00`

// Расписание — через PATCH, модель цены и цена — только через полную перезапись
export async function saveMentorAvailability(data: AvailabilityData) {
  await patchMentorProfile({ availability: await toBackendAvailability(data) })
  const current = await getMyMentorProfile()
  const pricingModelId = data.priceModel ? requireId('pricing-models', data.priceModel, 'Модели цены') : current.pricingModelId
  const price = data.priceModel === 'Бесплатно' ? '0.00' : money(data.price)
  if (pricingModelId !== current.pricingModelId || Number(price) !== Number(current.price)) {
    await putMentorProfile({ pricingModelId, price })
  }
}

export async function saveMentorPersonal(data: PersonalData, photo: File | null) {
  const { personal } = await getMyMentorProfile()
  await putMentorProfile({
    personal: {
      firstName: data.firstName.trim(),
      lastName: data.lastName.trim(),
      age: ageNumber(data.age),
      cityId: requireId('cities', data.city, 'Города'),
      languageId: personal.languageId,
      photoFileId: await photoId(photo, personal.photoFileId),
    },
  })
  // Имя и фото в шапке других страниц перечитаем
  forgetCurrentUser()
}

// Навыки из поиска и профиля (ownedSkills) меняются только полной перезаписью;
// PATCH пишет в другое поле skills, которое нигде не показывается
export async function saveMentorSkills(skills: SkillLevel[]) {
  await putMentorProfile({ ownedSkills: skillIds(skills) })
}

export async function saveMentorJobs(jobs: Job[]) {
  const profile = await patchMentorProfile({
    workplaces: jobs.map((job) => ({
      id: isBackendId(job.id) ? job.id : null,
      company: job.company,
      title: job.position,
      startYear: yearOrNull(job.from),
      endYear: job.current ? null : yearOrNull(job.to),
      isCurrent: job.current,
    })),
  })
  return toJobs(profile)
}

export async function saveMentorDirections(data: { directions: string[] }) {
  await putMentorProfile({ directionIds: data.directions.map((name) => requireId('mentoring-directions', name, 'Направления')) })
}
