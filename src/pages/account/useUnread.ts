// Есть ли непрочитанное: от этого зависят зелёные точки в шапке
import { useEffect, useState } from 'react'
import { SEEN_EVENT, unreadCount } from '@/pages/messages/chatSeen'
import { CHATS } from '@/pages/messages/messagesData'
import { loadNotifications, NOTIFICATIONS_SEEN_EVENT } from '@/pages/notifications/backendNotifications'
import { NOTIFICATIONS } from '@/pages/notifications/notificationsData'
import { isLoggedIn, listConversations, listMessages, myId } from '@/shared/api/mentoring'

const POLL_MS = 30_000
const NOTIFICATIONS_POLL_MS = 90_000
// Бэкенд обрабатывает запросы по очереди: сначала даём загрузиться самой странице
const FIRST_CHECK_MS = 6_000
const FIRST_NOTIFICATIONS_MS = 12_000

// Без входа — по примерам на страницах
const DEMO = {
  messages: CHATS.some((chat) => chat.unread > 0),
  notifications: NOTIFICATIONS.some((item) => item.unread),
}

async function hasUnreadMessages() {
  const me = myId()
  const conversations = await listConversations()
  const counts = await Promise.all(
    conversations.map(async (item) => unreadCount(item.id, await listMessages(item.id).catch(() => []), me)),
  )
  return counts.some((count) => count > 0)
}

export function useUnread() {
  const loggedIn = isLoggedIn()
  const [messages, setMessages] = useState(false)
  const [notifications, setNotifications] = useState(false)

  useEffect(() => {
    if (!loggedIn) return
    let alive = true
    const check = () =>
      hasUnreadMessages()
        .then((value) => alive && setMessages(value))
        .catch(() => undefined)
    const first = window.setTimeout(check, FIRST_CHECK_MS)
    const timer = window.setInterval(check, POLL_MS)
    window.addEventListener(SEEN_EVENT, check)
    return () => {
      alive = false
      window.clearTimeout(first)
      window.clearInterval(timer)
      window.removeEventListener(SEEN_EVENT, check)
    }
  }, [loggedIn])

  // Уведомления собираем из нескольких списков — проверяем реже
  useEffect(() => {
    if (!loggedIn) return
    let alive = true
    const check = () =>
      loadNotifications()
        .then((items) => alive && setNotifications(items.some((item) => item.unread)))
        .catch(() => undefined)
    const first = window.setTimeout(check, FIRST_NOTIFICATIONS_MS)
    const timer = window.setInterval(check, NOTIFICATIONS_POLL_MS)
    window.addEventListener(NOTIFICATIONS_SEEN_EVENT, check)
    window.addEventListener(SEEN_EVENT, check)
    return () => {
      alive = false
      window.clearTimeout(first)
      window.clearInterval(timer)
      window.removeEventListener(NOTIFICATIONS_SEEN_EVENT, check)
      window.removeEventListener(SEEN_EVENT, check)
    }
  }, [loggedIn])

  if (!loggedIn) return DEMO
  return { messages, notifications }
}
