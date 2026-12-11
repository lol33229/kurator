// Отправка анкеты онбординга на бэкенд
import { ApiError, api, getSession, refreshSession, uploadFile } from '@/shared/api/backend'
import { catalogId, isBackendId, loadCatalog } from '@/shared/api/catalogs'
import type { BasicInfo } from './BasicInfoStep'
import type { Goal } from './GoalStep'
import type { MentorProfile } from './MentorProfileStep'
import type { MentorTerms } from './MentorTermsStep'
import type { Preferences } from './PreferencesStep'

const idOrNull = (value: string) => (isBackendId(value) ? value : null)
const numberOrNull = (value: string) => (value.trim() ? Number(value) : null)
// Деньги бэкенд принимает строкой с копейками: «3000.00»
const money = (value: string) => {
  const digits = value.replace(/\D/g, '')
  return digits ? `${Number(digits)}.00` : null
}

// Общий уровень менти → уровень владения каждым навыком в справочнике бэкенда
const SKILL_LEVEL: Record<string, string> = {
  beginner: 'Базовый',
  basic: 'Базовый',
  intermediate: 'Уверенный',
  advanced: 'Продвинутый',
}

// Город можно выбрать из списка (id) или ввести руками — тогда ищем по названию
const cityId = (city: string) => (isBackendId(city) ? city : (catalogId('cities', city) ?? null))

async function personal(basic: BasicInfo) {
  let photoFileId: string | null = null
  if (basic.photo) {
    try {
      photoFileId = (await uploadFile(basic.photo, 'avatar')).id
    } catch {
      // Без фото анкету всё равно сохраняем
    }
  }
  return {
    firstName: basic.firstName.trim(),
    lastName: basic.lastName.trim(),
    age: numberOrNull(basic.age),
    cityId: cityId(basic.city),
    languageId: idOrNull(basic.language),
    photoFileId,
  }
}

// Без входа или без справочников бэкенда — демо, анкета остаётся только на сайте
const canSave = (...values: string[]) => getSession() !== null && values.every(isBackendId)

// true — анкета сохранена на бэкенде
export async function saveMenteeProfile(basic: BasicInfo, preferences: Preferences, goal: Goal) {
  if (!canSave(preferences.format, preferences.availability, goal.deadline)) return false
  await loadCatalog('skill-levels')
  const levelId = catalogId('skill-levels', SKILL_LEVEL[preferences.level] ?? 'Базовый') ?? null
  const skillIds = preferences.skills.filter(isBackendId)
  await api('/me/mentee-profile', {
    method: 'PUT',
    body: {
      personal: await personal(basic),
      skillIds,
      // Навыки, которые у менти уже есть, с уровнем из анкеты
      ownedSkills: skillIds.map((skillId) => ({ skillId, skillLevelId: levelId })),
      taskIds: preferences.tasks.filter(isBackendId),
      formatId: preferences.format,
      availabilityId: preferences.availability,
      budgetFrom: money(preferences.budgetFrom),
      budgetTo: money(preferences.budgetTo),
      goals: [{ text: goal.goal.trim(), deadlineId: goal.deadline, directionIds: [] }],
    },
  })
  // Анкета дала роль менти — без нового токена заявки и чаты ответят 403
  await refreshSession()
  return true
}

export async function saveMentorProfile(basic: BasicInfo, profile: MentorProfile, terms: MentorTerms) {
  if (!canSave(profile.position, profile.experience, terms.format, terms.availability, terms.priceModel)) return false
  await api('/me/mentor-profile', {
    method: 'PUT',
    body: {
      personal: await personal(basic),
      positionId: profile.position,
      experienceId: profile.experience,
      ownedSkills: profile.skills
        .filter(isBackendId)
        .map((skill) => ({ skillId: skill, skillLevelId: idOrNull(profile.levels[skill] ?? '') })),
      directionIds: profile.directions.filter(isBackendId),
      formatId: terms.format,
      availabilityId: terms.availability,
      pricingModelId: terms.priceModel,
      price: money(terms.price) ?? '0.00',
      hasFreeTrial: terms.freeTrial,
    },
  })
  // Анкета дала роль ментора — без нового токена заявки и чаты ответят 403
  await refreshSession()
  return true
}

// Понятный текст ошибки сохранения
export function profileError(error: unknown) {
  if (error instanceof ApiError && error.status === 409) return 'Анкета для этого аккаунта уже заполнена'
  if (error instanceof ApiError && error.status === 400) {
    const fields = Object.keys(error.fields)
    return `Не получилось сохранить анкету: проверьте поля${fields.length ? ` (${fields.join(', ')})` : ''}`
  }
  if (error instanceof ApiError && error.status === 401) return 'Сессия истекла — войдите заново'
  return 'Не получилось сохранить анкету. Попробуйте ещё раз'
}
