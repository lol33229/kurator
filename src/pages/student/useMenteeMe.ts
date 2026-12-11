// Имя и фото вошедшего менти из бэкенда; без входа — демо-менти
import { useEffect, useState } from 'react'
import { emailName, getMenteeProfile, isLoggedIn, shortName, type MenteeProfile } from '@/shared/api/mentoring'
import { avatarFor } from '@/shared/lib/avatar'
import { STUDENT } from './data'

export type MenteeMe = { firstName: string; shortName: string; avatar: string; profile: MenteeProfile | null }

const DEMO: MenteeMe = { ...STUDENT, profile: null }

export function useMenteeMe(): MenteeMe {
  // Вошедшему до загрузки профиля показываем имя из почты, а не демо-менти
  const [me, setMe] = useState<MenteeMe>(() =>
    isLoggedIn() ? { firstName: '', shortName: emailName(), avatar: avatarFor(emailName()), profile: null } : DEMO,
  )
  useEffect(() => {
    if (!isLoggedIn()) return
    let alive = true
    getMenteeProfile()
      .then((profile) => {
        if (!alive) return
        const { firstName, lastName, photoUrl } = profile.personal
        setMe({ firstName, shortName: shortName(firstName, lastName), avatar: avatarFor(`${firstName} ${lastName}`, photoUrl), profile })
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [])
  return me
}
