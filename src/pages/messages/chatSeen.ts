// Прочитанное в чатах: бэкенд не хранит его, поэтому помним на этом устройстве
import { getSession } from '@/shared/api/backend'
import type { ChatMessage } from '@/shared/api/mentoring'

// Событие для шапки: пересчитать точку у «Сообщений»
export const SEEN_EVENT = 'kurator:chat-seen'

const key = () => `kurator.chatSeen.${getSession()?.account.id ?? ''}`

function readSeen(): Record<string, string> {
  try {
    return JSON.parse(window.localStorage.getItem(key()) ?? '{}') as Record<string, string>
  } catch {
    return {}
  }
}

// Отмечаем прочитанным всё до времени at
export function markSeen(conversationId: string, at: string) {
  const seen = readSeen()
  if ((seen[conversationId] ?? '') >= at) return
  seen[conversationId] = at
  try {
    window.localStorage.setItem(key(), JSON.stringify(seen))
  } catch {
    // Хранилище недоступно — точка вернётся после перезагрузки
  }
  window.dispatchEvent(new Event(SEEN_EVENT))
}

// Чужие сообщения после прочитанного; свой ответ тоже значит, что чат прочитан
export function unreadCount(conversationId: string, messages: ChatMessage[], me: string | undefined) {
  let since = readSeen()[conversationId] ?? ''
  for (const message of messages) if (message.senderId === me && message.createdAt > since) since = message.createdAt
  return messages.filter((message) => message.senderId !== me && message.createdAt > since).length
}
