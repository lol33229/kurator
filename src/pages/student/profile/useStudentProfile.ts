import { forgetCurrentUser } from '@/pages/account/currentUser'
import {
  ageNumber,
  availability,
  formatChips,
  photoId,
  requireId,
  skillIds,
  fromBackendAvailability,
  pairHistory,
  personal,
  toBackendAvailability,
  useProfileData,
} from '@/pages/profile/backendProfile'
import type { AvailabilityData, PersonalData } from '@/pages/profile/EditableSections'
import type { HistoryItem, Review, SkillLevel } from '@/pages/profile/ProfileParts'
import { isBackendId } from '@/shared/api/catalogs'
import { getMenteeProfile, isActive, listMentorships, pairProgress, patchMenteeProfile, shortName, type MenteeProfile } from '@/shared/api/mentoring'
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

const toGoals = (profile: MenteeProfile, progress: number): Goal[] =>
  profile.goals.map((goal) => ({
    id: goal.id,
    title: goal.text,
    term: goal.deadline.name,
    directions: goal.directions.map((direction) => direction.name),
    progress,
  }))

async function load(): Promise<StudentProfile> {
  const [profile, pairs] = await Promise.all([getMenteeProfile(), listMentorships()])
  const { firstName, lastName } = profile.personal
  const avatar = avatarFor(`${firstName} ${lastName}`.trim(), profile.personal.photoUrl)
  // Прогресс цели считаем по сроку текущей пары
  const pair = pairs.find(isActive)
  const goals = toGoals(profile, pair ? pairProgress(pair) : 0)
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

// ---------- Сохранение на сервер ----------

export async function saveStudentAvailability(data: AvailabilityData) {
  await patchMenteeProfile({ availability: await toBackendAvailability(data) })
}

export async function saveStudentPersonal(data: PersonalData, photo: File | null) {
  const current = await getMenteeProfile()
  await patchMenteeProfile({
    personal: {
      firstName: data.firstName.trim(),
      lastName: data.lastName.trim(),
      age: ageNumber(data.age),
      cityId: requireId('cities', data.city, 'Города'),
      photoFileId: await photoId(photo, current.personal.photoFileId),
      status: data.status.trim(),
      university: data.university.trim(),
      specialty: data.specialty.trim() || null,
      aboutMe: data.about.trim() || null,
    },
  })
  // Имя и фото в шапке других страниц перечитаем
  forgetCurrentUser()
}

export async function saveStudentSkills(skills: SkillLevel[]) {
  await patchMenteeProfile({ ownedSkills: skillIds(skills) })
}

export async function saveStudentGoals(goals: Goal[]) {
  const profile = await patchMenteeProfile({
    goals: goals.map((goal) => ({
      // Новые цели без id — его выдаст сервер
      id: isBackendId(goal.id) ? goal.id : null,
      text: goal.title,
      deadlineId: requireId('goal-deadlines', goal.term, 'Срока'),
      directionIds: goal.directions.map((direction) => requireId('mentoring-directions', direction, 'Направления')),
    })),
  })
  return toGoals(profile, goals[0]?.progress ?? 0)
}
