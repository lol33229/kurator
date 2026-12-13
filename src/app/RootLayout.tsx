import { useCallback, useEffect, useMemo } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router'
import { sessionRole, useCurrentUser } from '@/pages/account/currentUser'
import { receiveHandoff, receiveUserMessage, useChats, useChatsSync } from '@/pages/admin/bot/botStore'
import { useKnowledge } from '@/pages/admin/knowledge/knowledgeStore'
import { MENTOR } from '@/pages/mentor/data'
import { colorFor } from '@/pages/mentors/backendMentors'
import { STUDENT } from '@/pages/student/data'
import { SESSION_LOST } from '@/shared/api/backend'
import { ChatbotButton, type CuratorState, type HandoffMessage } from '@/shared/ui/ChatbotButton/ChatbotButton'

// Без входа боту пишет демо-пользователь
const SITE_USERS = {
  mentor: { id: 'site-mentor', name: MENTOR.shortName, role: 'Ментор', initials: 'АК', color: '#e09f3e' },
  mentee: { id: 'site-mentee', name: STUDENT.shortName, role: 'Менти', initials: 'АС', color: '#f4a261' },
} as const

// Общая обёртка всех страниц
export function RootLayout() {
  const { pathname } = useLocation()
  const navigate = useNavigate()

  // Вход истёк — просим войти заново, чтобы не показывать чужие примеры
  useEffect(() => {
    const onLost = () => navigate('/login')
    window.addEventListener(SESSION_LOST, onLost)
    return () => window.removeEventListener(SESSION_LOST, onLost)
  }, [navigate])
  // Роль из аккаунта; без входа — по разделу
  const isMentor = (sessionRole() ?? (pathname.startsWith('/mentor/') || pathname === '/mentor' ? 'mentor' : 'mentee')) === 'mentor'
  const user = useCurrentUser(isMentor)
  // В панели куратора свой раздел «ИИ-бот», плавающая кнопка не нужна
  const isAdmin = pathname.startsWith('/admin')
  const role = isMentor ? 'mentor' : 'mentee'
  // Вошедший пишет от своего имени — куратор видит, кто это
  const siteUser = useMemo(() => {
    if (!user.loggedIn) return SITE_USERS[role]
    const name = user.firstName ? user.shortName : user.email
    const initials = name
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => word.charAt(0).toUpperCase())
      .join('')
    return { id: user.id, name, role: isMentor ? 'Ментор' : 'Менти', initials, color: colorFor(user.id) } as const
  }, [user, role, isMentor])
  // Бот отвечает по базе знаний из админки
  const knowledge = useKnowledge()
  // Вопрос, на который бот не ответил, попадает во вкладку «ИИ-бот»
  const handoff = useCallback(
    (messages: HandoffMessage[]) => void receiveHandoff(siteUser, messages).catch(() => undefined),
    [siteUser],
  )

  // Диалог этого пользователя во вкладке «ИИ-бот»: на связи ли куратор и что он ответил
  const chat = useChats('site').find((item) => (item.userId ?? item.id) === siteUser.id)
  // В админке список ведёт страница «ИИ-бот»
  useChatsSync('site', !isAdmin)
  const curator = useMemo<CuratorState>(
    () => ({
      active: chat !== undefined && chat.status !== 'Завершён',
      replies: (chat?.messages ?? []).filter((message) => message.from === 'curator').map(({ id, text }) => ({ id, text })),
    }),
    [chat],
  )
  const toCurator = useCallback(
    (text: string) => void receiveUserMessage(siteUser.id, text).catch(() => undefined),
    [siteUser.id],
  )
  return (
    <>
      <Outlet />
      {!isAdmin && (
        <ChatbotButton
          key={siteUser.id}
          userId={siteUser.id}
          role={role}
          userName={user.firstName}
          knowledge={knowledge}
          onHandoff={handoff}
          curator={curator}
          onUserMessage={toCurator}
        />
      )}
    </>
  )
}
