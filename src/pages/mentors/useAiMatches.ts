import { useEffect, useState } from 'react'
import { loadStudentProfile } from '@/pages/onboarding/savedProfile'
import { getMyRecommendations, getRecommendations, StudentIncomplete, type MentorProfile, type Recommendation } from '@/shared/api/matching'
import type { MentorCatalog } from './backendMentors'
import { DEMO_STUDENT } from './matchProfiles'

// loading — ждём сервис, ready — проценты от ИИ, offline — сервис недоступен, остаются примерные,
// incomplete — в анкете менти не хватает навыков или задач
export type MatchStatus = 'loading' | 'ready' | 'offline' | 'incomplete'

type State = { status: MatchStatus; byId: Map<string, Recommendation> }

// Вошедшему проценты считает ML-сервис по данным бэкенда.
// Примеры без входа — по анкете из онбординга на этом устройстве или по демо-анкете
function loadMatches(source: MentorCatalog['source'], profiles: MentorProfile[]) {
  if (source === 'backend') return getMyRecommendations()
  if (profiles.length === 0) return Promise.resolve([])
  return getRecommendations(loadStudentProfile() ?? DEMO_STUDENT, profiles)
}

export function useAiMatches(source: MentorCatalog['source'], profiles: MentorProfile[]) {
  const [state, setState] = useState<State>({ status: 'loading', byId: new Map() })

  useEffect(() => {
    if (source === 'loading') return
    let alive = true
    loadMatches(source, profiles)
      .then((list) => alive && setState({ status: 'ready', byId: new Map(list.map((item) => [item.mentor_id, item])) }))
      .catch((error: unknown) => alive && setState({ status: error instanceof StudentIncomplete ? 'incomplete' : 'offline', byId: new Map() }))
    return () => {
      alive = false
    }
  }, [source, profiles])

  return state
}
