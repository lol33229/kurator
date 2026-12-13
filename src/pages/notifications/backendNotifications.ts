// Уведомления из заявок, встреч, пар и чатов: своего API у бэкенда нет
import { sessionRole } from '@/pages/account/currentUser'
import { getSession } from '@/shared/api/backend'
import { dateLabel, iAmMentor, isPast, loadMeetings, loadPairs, loadRequests, otherOf, timeLabel } from '@/pages/account/myPairs'
import { unreadCount } from '@/pages/messages/chatSeen'
import { topicOn } from '@/pages/settings/savedSettings'
import { listConversations, listMessages, myId } from '@/shared/api/mentoring'
import type { AppNotification } from './notificationsData'

// Событие: пересчитать точку у «Уведомлений»
export const NOTIFICATIONS_SEEN_EVENT = 'kurator:notifications-seen'

const DAY = 24 * 60 * 60 * 1000
// Старше этого не показываем
const KEEP_DAYS = 30

// ---------- Прочитанные ----------

const seenKey = () => `kurator.notificationsSeen.${getSession()?.account.id ?? ''}`

function readSeen(): Set<string> {
  try {
    return new Set(JSON.parse(window.localStorage.getItem(seenKey()) ?? '[]') as string[])
  } catch {
    return new Set()
  }
}

export function markNotificationsSeen(ids: string[]) {
  const seen = readSeen()
  const before = seen.size
  ids.forEach((id) => seen.add(id))
  if (seen.size === before) return
  try {
    // Храним последние 500, чтобы список не рос бесконечно
    window.localStorage.setItem(seenKey(), JSON.stringify([...seen].slice(-500)))
  } catch {
    // Хранилище недоступно — точка вернётся после перезагрузки
  }
  window.dispatchEvent(new Event(NOTIFICATIONS_SEEN_EVENT))
}

// ---------- Сборка ----------

type Draft = Omit<AppNotification, 'group' | 'time' | 'unread'> & { at: string }

const eventsPath = () => (sessionRole() === 'mentor' ? '/mentor/events' : '/student/events')

async function fromRequests(): Promise<Draft[]> {
  const items = await loadRequests()
  const drafts: Draft[] = []
  for (const { request, other } of items) {
    if (iAmMentor(request)) {
      if (request.status === 'pending')
        drafts.push({
          id: `request-new-${request.id}`,
          at: request.createdAt,
          category: 'requests',
          icon: 'file',
          tone: 'blue',
          title: ['Новая заявка от ', other.name],
          text: request.message ? `«${request.message}»` : `Наставничество на ${request.durationMonths} мес.`,
          actions: [{ label: 'Ответить', primary: true, to: `/mentor/requests/${request.id}` }],
        })
      else if (request.status === 'cancelled' && request.decidedAt)
        drafts.push({
          id: `request-cancelled-${request.id}`,
          at: request.decidedAt,
          category: 'requests',
          icon: 'file',
          tone: 'pink',
          title: ['', other.name, ' отменил(а) заявку'],
          text: request.decisionReason ?? 'Заявка больше не активна.',
          actions: [],
        })
    } else if (request.decidedAt && (request.status === 'accepted' || request.status === 'rejected')) {
      const accepted = request.status === 'accepted'
      drafts.push({
        id: `request-${request.status}-${request.id}`,
        at: request.decidedAt,
        category: 'requests',
        icon: 'check',
        tone: accepted ? 'green' : 'pink',
        title: ['', other.name, accepted ? ' принял(а) вашу заявку' : ' отклонил(а) вашу заявку'],
        text: accepted
          ? 'Теперь вы пара! Напишите наставнику, чтобы договориться о первой встрече.'
          : (request.decisionReason ?? 'Попробуйте выбрать другого наставника.'),
        actions: accepted
          ? [{ label: 'Написать', primary: true, to: `/messages?mentor=${request.mentorId}` }]
          : [{ label: 'Найти наставника', primary: true, to: '/mentors' }],
      })
    }
  }
  return drafts
}

async function fromMeetingsAndPairs(): Promise<Draft[]> {
  const pairs = await loadPairs()
  const now = Date.now()
  const meetings = await loadMeetings(new Date(now - 7 * DAY), new Date(now + 2 * DAY), pairs)
  const events = eventsPath()
  const drafts: Draft[] = []
  for (const { meeting, other } of meetings) {
    const name = other?.name ?? 'собеседник'
    const when = `${dateLabel(meeting.startsAt)}, ${timeLabel(meeting.startsAt)}`
    if (meeting.status === 'scheduled' && !isPast(meeting.endsAt)) {
      // Напоминание за сутки до начала
      drafts.push({
        id: `meeting-soon-${meeting.entityId}-${meeting.startsAt}`,
        at: new Date(Math.min(now, Date.parse(meeting.startsAt) - DAY)).toISOString(),
        category: 'meetings',
        icon: 'calendar',
        tone: 'lime',
        title: ['Скоро встреча: ', name],
        text: `${meeting.title || 'Встреча'} · ${when}`,
        actions: [{ label: 'Все встречи', primary: true, to: events }],
      })
    } else if (meeting.status === 'scheduled') {
      drafts.push({
        id: `meeting-outcome-${meeting.entityId}`,
        at: meeting.endsAt,
        category: 'meetings',
        icon: 'chartPie',
        tone: 'orange',
        title: ['Отметьте итог встречи: ', name],
        text: `${when} — отметьте, состоялась ли она.`,
        actions: [{ label: 'Отметить', primary: true, to: events }],
      })
    } else if (meeting.status === 'cancelled') {
      drafts.push({
        id: `meeting-cancelled-${meeting.entityId}`,
        at: meeting.startsAt,
        category: 'meetings',
        icon: 'calendar',
        tone: 'pink',
        title: ['Встреча отменена: ', name],
        text: `Была назначена на ${when}.`,
        actions: [{ label: 'Все встречи', to: events }],
      })
    }
  }
  for (const { pair, other } of pairs) {
    if (!pair.endedAt) continue
    drafts.push({
      id: `pair-ended-${pair.id}`,
      at: pair.endedAt,
      category: 'platform',
      icon: 'rocket',
      tone: 'violet',
      title: [pair.status === 'completed' ? 'Пара завершена: ' : 'Пара завершена досрочно: ', other.name],
      text: 'История пары сохранится в профиле.',
      actions: [{ label: 'История', to: iAmMentor(pair) ? '/mentor/history' : '/student/history' }],
    })
  }
  return drafts
}

async function fromChats(): Promise<Draft[]> {
  const me = myId()
  const conversations = await listConversations()
  const drafts = await Promise.all(
    conversations.map(async (item): Promise<Draft | null> => {
      const messages = await listMessages(item.id).catch(() => [])
      const count = unreadCount(item.id, messages, me)
      if (count === 0) return null
      const last = messages[messages.length - 1]
      const other = await otherOf(item)
      return {
        id: `chat-${item.id}-${last.createdAt}`,
        at: last.createdAt,
        category: 'messages',
        icon: 'plane',
        tone: 'blue',
        title: ['Новые сообщения: ', other.name],
        text: last.body.length > 120 ? `${last.body.slice(0, 120)}…` : last.body,
        actions: [{ label: 'Открыть чат', primary: true, to: '/messages' }],
      }
    }),
  )
  return drafts.filter((item): item is Draft => item !== null)
}

function groupOf(at: number) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  if (at >= today.getTime()) return 'Сегодня'
  if (at >= today.getTime() - DAY) return 'Вчера'
  return 'Ранее'
}

// Все уведомления, новые сверху; темы, выключенные в настройках, пропускаем
export async function loadNotifications(): Promise<AppNotification[]> {
  const parts = await Promise.all([
    topicOn('requests') ? fromRequests() : [],
    topicOn('meetings') ? fromMeetingsAndPairs() : [],
    topicOn('messages') ? fromChats() : [],
  ])
  const seen = readSeen()
  const since = Date.now() - KEEP_DAYS * DAY
  return parts
    .flat()
    .filter((item) => Date.parse(item.at) >= since)
    .sort((a, b) => b.at.localeCompare(a.at))
    .map(({ at, ...item }) => {
      const time = Date.parse(at)
      const group = groupOf(time)
      return {
        ...item,
        group,
        time: group === 'Ранее' ? dateLabel(at) : timeLabel(at),
        unread: !seen.has(item.id),
      }
    })
}
