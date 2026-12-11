import { useEffect, useState } from 'react'
import { loadStudentProfile, studentFromBackend } from '@/pages/onboarding/savedProfile'
import { getMenteeProfile, isLoggedIn } from '@/shared/api/mentoring'
import { getRecommendations, type MentorProfile, type Recommendation } from '@/shared/api/matching'
import { DEMO_STUDENT, MENTOR_PROFILES } from './matchProfiles'

// loading — ждём сервис, ready — проценты от ИИ, offline — сервис недоступен, остаются примерные
export type MatchStatus = 'loading' | 'ready' | 'offline'

type State = { status: MatchStatus; byId: Map<string, Recommendation> }

// Анкета менти: с бэкенда, если вошёл; иначе из онбординга на этом устройстве; иначе демо
async function studentForMatching() {
  const fromBackend = isLoggedIn() ? await getMenteeProfile().then(studentFromBackend).catch(() => null) : null
  return fromBackend ?? loadStudentProfile() ?? DEMO_STUDENT
}

// Совместимость менти с наставниками от ML-сервиса. profiles = null — список ещё грузится
export function useAiMatches(profiles: MentorProfile[] | null = MENTOR_PROFILES) {
  const [state, setState] = useState<State>({ status: 'loading', byId: new Map() })

  useEffect(() => {
    if (profiles === null) return
    let alive = true
    const request = profiles.length ? studentForMatching().then((student) => getRecommendations(student, profiles)) : Promise.resolve([])
    request
      .then((list) => alive && setState({ status: 'ready', byId: new Map(list.map((item) => [item.mentor_id, item])) }))
      .catch(() => alive && setState({ status: 'offline', byId: new Map() }))
    return () => {
      alive = false
    }
  }, [profiles])

  return state
}
