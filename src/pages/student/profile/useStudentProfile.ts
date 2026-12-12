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
import { getMenteeProfile, isActive, listMentorships, pairProgress, patchMenteeProfile, shortName } from '@/shared/api/mentoring'
import { avatarFor } from '@/shared/lib/avatar'
import { AVAILABILITY, GOALS, HISTORY, PROFILE, REVIEWS, SKILLS, type Goal } from './profileData'

export type StudentProfile = {
  backend: boolean
  shortName: string
  headerAvatar: string
  photo: string
  personal: PersonalData
  skills: SkillLevel[]
  goals: Goal[]
  availability: AvailabilityData
  history: HistoryItem[]
  reviews: Review[]
}

const DEMO: StudentProfile = { backend: false, ...PROFILE, skills: SKILLS, goals: GOALS, availability: AVAILABILITY, history: HISTORY, reviews: REVIEWS }

async function load(): Promise<StudentProfile> {
  const [profile, pairs] = await Promise.all([getMenteeProfile(), listMentorships()])
  const { firstName, lastName } = profile.personal
  const avatar = avatarFor(`${firstName} ${lastName}`.trim(), profile.personal.photoUrl)
  // Прогресс цели считаем по сроку текущей пары
  const pair = pairs.find(isActive)
  const goals = profile.goals.map((goal) => ({
    id: goal.id,
    title: goal.text,
    term: goal.deadline.name,
    directions: goal.directions.map((direction) => direction.name),
    progress: pair ? pairProgress(pair) : 0,
  }))
  return {
    backend: true,
    shortName: shortName(firstName, lastName),
    headerAvatar: avatar,
    photo: avatar,
    personal: personal({
      firstName,
      lastName,
      age: profile.personal.age ? String(profile.personal.age) : '',
      status: profile.personal.status ?? '',
      university: profile.personal.university ?? '',
      specialty: profile.personal.specialty ?? '',
      city: profile.personal.city.name,
      about: profile.personal.aboutMe ?? '',
    }),
    skills: profile.ownedSkills.map((item) => ({ skill: item.skill.name, level: item.level.name })),
    goals,
    availability: availability({
      formats: formatChips(profile.format.name),
      city: profile.personal.city.name,
      hours: profile.weeklyAvailability.name,
      ...fromBackendAvailability(profile.availability),
    }),
    history: await pairHistory(pairs, goals[0]?.title ?? 'не указана'),
    // Отзывов на бэкенде пока нет
    reviews: [],
  }
}

export const useStudentProfile = () => useProfileData(load, DEMO)

// Сохраняем расписание менти на сервер
export async function saveStudentAvailability(data: AvailabilityData) {
  await patchMenteeProfile({ availability: await toBackendAvailability(data) })
}
