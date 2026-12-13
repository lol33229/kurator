// Кто вошёл: имя, фото и роль из сессии и профиля; без входа — демо-пользователь
import { useEffect, useState } from 'react'
import { MENTOR } from '@/pages/mentor/data'
import { STUDENT } from '@/pages/student/data'
import { getSession } from '@/shared/api/backend'
import { emailName, getMenteeProfile, getMyMentorProfile, shortName } from '@/shared/api/mentoring'
import { CURATOR_KEY } from '@/shared/api/support'
import { avatarFor } from '@/shared/lib/avatar'

export type CurrentUser = {
  // id аккаунта; у демо-пользователя пустой
  id: string
  loggedIn: boolean
  isMentor: boolean
  email: string
  firstName: string
  shortName: string
  avatar: string
  roleLabel: string
  profilePath: string
}

// Роль из аккаунта; null — не вошли
// Куратор или администратор: им доступны диалоги и база знаний в ML-сервисе
export function isStaffSession() {
  // Локальный ключ куратора открывает очередь и без такого аккаунта
  if (CURATOR_KEY) return true
  const roles = getSession()?.account.roles ?? []
  return roles.some((role) => /admin|curator/i.test(role))
}

export function sessionRole(): 'mentor' | 'mentee' | null {
  const account = getSession()?.account
  if (!account) return null
  return account.roles.some((role) => role.toLowerCase().includes('mentor')) ? 'mentor' : 'mentee'
}

const base = (isMentor: boolean) => ({
  isMentor,
  roleLabel: isMentor ? 'ментор' : 'менти',
  profilePath: isMentor ? '/mentor/profile' : '/student/profile',
})

function demoUser(isMentor: boolean): CurrentUser {
  const demo = isMentor ? MENTOR : STUDENT
  return { id: '', loggedIn: false, email: '', firstName: demo.firstName, shortName: demo.shortName, avatar: demo.avatar, ...base(isMentor) }
}

// Пока профиль грузится — имя из почты
function fromSession(): CurrentUser {
  const name = emailName()
  const account = getSession()?.account
  return { id: account?.id ?? '', loggedIn: true, email: account?.email ?? '', firstName: '', shortName: name, avatar: avatarFor(name), ...base(sessionRole() === 'mentor') }
}

// Профиль загружаем один раз на аккаунт, чтобы шапка не мигала между страницами
const cache = new Map<string, CurrentUser>()
const cacheKey = () => getSession()?.account.id ?? ''

async function loadUser(): Promise<CurrentUser> {
  const user = fromSession()
  const { firstName, lastName, photoUrl } = user.isMentor ? (await getMyMentorProfile()).personal : (await getMenteeProfile()).personal
  return { ...user, firstName, shortName: shortName(firstName, lastName), avatar: avatarFor(`${firstName} ${lastName}`, photoUrl) }
}

// demoMentor — какую роль показать без входа (на страницах ментора — ментора)
export function useCurrentUser(demoMentor = false): CurrentUser {
  const loggedIn = sessionRole() !== null
  const [loaded, setLoaded] = useState<CurrentUser | null>(() => cache.get(cacheKey()) ?? null)

  useEffect(() => {
    if (!loggedIn || cache.has(cacheKey())) return
    let alive = true
    const key = cacheKey()
    loadUser()
      .then((user) => {
        cache.set(key, user)
        if (alive) setLoaded(user)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [loggedIn])

  if (!loggedIn) return demoUser(demoMentor)
  return loaded ?? cache.get(cacheKey()) ?? fromSession()
}

// Короткое имя вошедшего; если профиль не загрузился — часть почты
export async function currentUserName() {
  const cached = cache.get(cacheKey())
  if (cached) return cached.shortName
  return loadUser()
    .then((user) => user.shortName || fromSession().shortName)
    .catch(() => fromSession().shortName)
}

// После сохранения профиля шапка должна показать новое имя и фото
export function forgetCurrentUser() {
  cache.delete(cacheKey())
}
