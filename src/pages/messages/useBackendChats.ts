// Чаты с бэкенда: список, переписка, отправка. Без входа страница работает на примерах
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  createMeeting,
  getMentee,
  getMentor,
  isActive,
  isLoggedIn,
  listConversations,
  listMentorships,
  listMessages,
  myId,
  openConversation,
  sendMessage,
  type ChatMessage as BackendMessage,
  type Conversation,
} from '@/shared/api/mentoring'
import type { Meeting } from './ChatModals'
import type { Chat, ChatMessage } from './messagesData'

// Как часто подтягиваем новые сообщения открытого чата
const POLL_MS = 5000

const COLORS = ['#7c6cf2', '#d65db1', '#3d9970', '#f2a541', '#4a90d9', '#e07a5f']

function dayLabel(date: Date) {
  const today = new Date()
  const yesterday = new Date(today.getTime() - 24 * 60 * 60 * 1000)
  if (date.toDateString() === today.toDateString()) return 'Сегодня'
  if (date.toDateString() === yesterday.toDateString()) return 'Вчера'
  return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })
}

const toMessage = (message: BackendMessage, me: string | undefined): ChatMessage => {
  const date = new Date(message.createdAt)
  return {
    id: message.id,
    kind: 'text',
    from: message.senderId === me ? 'me' : 'them',
    day: dayLabel(date),
    time: date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
    text: message.body,
  }
}

async function toChat(conversation: Conversation, index: number): Promise<Chat> {
  const me = myId()
  const iAmMentee = conversation.menteeId === me
  const mentor = iAmMentee ? await getMentor(conversation.mentorId).catch(() => null) : null
  // Ментору — имя менти из его карточки
  const mentee = iAmMentee ? null : await getMentee(conversation.menteeId).catch(() => null)
  const menteeFull = mentee?.firstName ? `${mentee.firstName} ${mentee.lastName ?? ''}`.trim() : null
  const name = mentor ? `${mentor.firstName} ${mentor.lastName}`.trim() : (menteeFull ?? (iAmMentee ? 'Наставник' : 'Менти'))
  const messages = await listMessages(conversation.id).catch(() => [])
  return {
    id: conversation.id,
    name,
    initials: name
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => word.charAt(0).toUpperCase())
      .join(''),
    color: COLORS[index % COLORS.length],
    about: mentor ? [mentor.currentWorkplace?.title || mentor.position.name, mentor.currentWorkplace?.company].filter(Boolean).join(' · ') : '',
    online: false,
    unread: 0,
    messages: messages.map((message) => toMessage(message, me)),
  }
}

// Длительность из формы встречи в минутах
const MINUTES: Record<string, number> = { '30 мин': 30, '1 час': 60, '1,5 часа': 90 }

export type BackendChats = {
  // null — работаем на примерах
  chats: Chat[] | null
  // Чат, который надо открыть (пришли по кнопке «Написать»)
  openId: string | null
  send: (chatId: string, text: string) => Promise<void>
  schedule: (chatId: string, meeting: Meeting) => Promise<void>
}

export function useBackendChats(mentorToOpen: string | null): BackendChats {
  // Вошедшему сразу пустой список (идёт загрузка); null — примеры без входа или при ошибке
  const [chats, setChats] = useState<Chat[] | null>(() => (isLoggedIn() ? [] : null))
  const [openId, setOpenId] = useState<string | null>(null)
  const conversations = useRef(new Map<string, Conversation>())

  useEffect(() => {
    if (!isLoggedIn()) return
    let alive = true
    ;(async () => {
      // Кнопка «Написать» у наставника: открываем (или создаём) чат с ним
      const opened = mentorToOpen ? await openConversation(mentorToOpen).catch(() => null) : null
      const list = await listConversations()
      if (opened && !list.some((item) => item.id === opened.id)) list.unshift(opened)
      list.forEach((item) => conversations.current.set(item.id, item))
      const loaded = await Promise.all(list.map(toChat))
      if (!alive) return
      setChats(loaded)
      setOpenId(opened?.id ?? null)
    })().catch(() => alive && setChats(null))
    return () => {
      alive = false
    }
  }, [mentorToOpen])

  // Новые сообщения во всех чатах; переписка короткая, поэтому просто перечитываем
  const ready = chats !== null
  useEffect(() => {
    if (!ready) return
    const timer = window.setInterval(() => {
      const me = myId()
      for (const id of conversations.current.keys()) {
        listMessages(id)
          .then((messages) =>
            setChats((list) =>
              list?.map((chat) => {
                if (chat.id !== id) return chat
                const fresh = messages.map((message) => toMessage(message, me))
                // Пока сообщение отправляется, оно уже есть в ленте — не теряем его
                const pending = chat.messages.filter((message) => message.id.startsWith('sending-'))
                return { ...chat, messages: [...fresh, ...pending] }
              }) ?? null,
            ),
          )
          .catch(() => undefined)
      }
    }, POLL_MS)
    return () => window.clearInterval(timer)
  }, [ready])

  const send = useCallback(async (chatId: string, text: string) => {
    const tempId = `sending-${Date.now()}`
    const now = new Date()
    setChats((list) =>
      list?.map((chat) =>
        chat.id === chatId
          ? {
              ...chat,
              messages: [
                ...chat.messages,
                { id: tempId, kind: 'text', from: 'me', day: dayLabel(now), time: now.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }), text },
              ],
            }
          : chat,
      ) ?? null,
    )
    try {
      const saved = await sendMessage(chatId, text)
      const message = toMessage(saved, myId())
      setChats((list) => list?.map((chat) => (chat.id === chatId ? { ...chat, messages: chat.messages.map((item) => (item.id === tempId ? message : item)) } : chat)) ?? null)
    } catch (error) {
      setChats((list) => list?.map((chat) => (chat.id === chatId ? { ...chat, messages: chat.messages.filter((item) => item.id !== tempId) } : chat)) ?? null)
      throw error
    }
  }, [])

  // Встреча создаётся в паре с этим собеседником
  const schedule = useCallback(async (chatId: string, meeting: Meeting) => {
    const conversation = conversations.current.get(chatId)
    if (!conversation) throw new Error('Нет чата')
    const pairs = await listMentorships()
    const pair = pairs.find((item) => isActive(item) && item.mentorId === conversation.mentorId && item.menteeId === conversation.menteeId)
    if (!pair) throw new Error('Нет пары')
    const start = new Date(`${meeting.date}T${meeting.time}`)
    const end = new Date(start.getTime() + (MINUTES[meeting.duration] ?? 60) * 60 * 1000)
    await createMeeting(pair.id, start, end, meeting.format)
  }, [])

  return { chats, openId, send, schedule }
}
