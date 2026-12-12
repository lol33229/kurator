// Шапка вошедшего пользователя: имя, роль и точки непрочитанного — настоящие
import { useLocation } from 'react-router'
import { UserHeader } from '@/shared/ui/UserHeader/UserHeader'
import { useCurrentUser } from './currentUser'
import { useUnread } from './useUnread'

type AppHeaderProps = {
  // Страница сама знает о непрочитанных сообщениях (открытая переписка)
  unreadMessages?: boolean
  hiddenLinks?: string[]
  // Свежие имя и фото, если страница их только что изменила (профиль)
  user?: { name: string; avatar: string }
}

export function AppHeader({ unreadMessages, hiddenLinks, user: shown }: AppHeaderProps) {
  const { pathname } = useLocation()
  const user = useCurrentUser(pathname === '/mentor' || pathname.startsWith('/mentor/'))
  const unread = useUnread()
  const messages = unreadMessages ?? unread.messages
  const links = [messages && '/messages', unread.notifications && '/notifications'].filter((link): link is string => Boolean(link))
  return (
    <UserHeader
      name={shown?.name ?? user.shortName}
      roleLabel={user.roleLabel}
      avatar={shown?.avatar ?? user.avatar}
      profilePath={user.profilePath}
      unread={links}
      hiddenLinks={hiddenLinks}
    />
  )
}
