import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import searchIcon from '@/assets/messages/search.svg'
import { LandingFooter } from '@/pages/landing/LandingFooter'
import landingStyles from '@/pages/landing/LandingPage.module.css'
import { ApiError } from '@/shared/api/backend'
import { isBackendId } from '@/shared/api/catalogs'
import { Toast } from '@/shared/ui/Toast/Toast'
import { AppHeader } from '@/pages/account/AppHeader'
import { ComplaintModal, MeetingModal, type Meeting } from './ChatModals'
import { ChatAvatar, ChatView } from './ChatView'
import { CHATS, lastMessage, type Chat, type ChatFile } from './messagesData'
import styles from './Messages.module.css'
import { useBackendChats } from './useBackendChats'

const now = () => new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })

// Сообщения
export function MessagesPage() {
  // ?mentor=<id> — пришли по кнопке «Написать» у наставника
  const [params] = useSearchParams()
  const mentorParam = params.get('mentor')
  const backend = useBackendChats(mentorParam && isBackendId(mentorParam) ? mentorParam : null)
  const [demoChats, setChats] = useState(CHATS)
  // Удалённые чаты бэкенда просто скрываем на странице
  const [hidden, setHidden] = useState<string[]>([])
  const chats = (backend.chats ?? demoChats).filter((chat) => !hidden.includes(chat.id))
  // undefined — чат ещё не выбирали, null — выбранный чат удалили
  const [chosenId, setActiveId] = useState<string | null | undefined>(undefined)
  const activeId = chosenId === undefined ? (backend.openId ?? chats[0]?.id ?? null) : chosenId
  // На телефоне список и переписка показываются по очереди
  const [chatOpenState, setMobileChatOpen] = useState(false)
  // Пришли по «Написать» — на телефоне сразу показываем переписку
  const mobileChatOpen = chatOpenState || (chosenId === undefined && backend.openId !== null)
  const [query, setQuery] = useState('')
  const [toast, setToast] = useState<string | null>(null)
  const [dialog, setDialog] = useState<'meeting' | 'complaint' | null>(null)

  const hideToast = useCallback(() => setToast(null), [])

  const active = chats.find((chat) => chat.id === activeId)

  // Открытая переписка прочитана, в том числе пришедшие в неё новые сообщения
  const { markRead } = backend
  const activeUnread = active?.unread ?? 0
  useEffect(() => {
    if (backend.chats && activeId && activeUnread > 0) markRead(activeId)
  }, [backend.chats, activeId, activeUnread, markRead])
  // Точка в шапке — только за непрочитанное в других чатах
  const unreadElsewhere = chats.some((chat) => chat.id !== activeId && chat.unread > 0)
  const visible = chats.filter((chat) => chat.name.toLowerCase().includes(query.trim().toLowerCase()))

  const updateChat = (id: string, update: (chat: Chat) => Chat) =>
    setChats((list) => list.map((chat) => (chat.id === id ? update(chat) : chat)))

  const open = (id: string) => {
    setActiveId(id)
    setMobileChatOpen(true)
    updateChat(id, (chat) => ({ ...chat, unread: 0 }))
  }

  const send = (text: string, file?: ChatFile) => {
    if (!active) return
    if (backend.chats) {
      // Файлы бэкенд пока не принимает — отправляем текст или имя файла
      backend.send(active.id, text || file?.name || '').catch(() => setToast('Не получилось отправить сообщение'))
      return
    }
    updateChat(active.id, (chat) => ({
      ...chat,
      messages: [
        ...chat.messages,
        { id: `new-${Date.now()}`, kind: 'text', from: 'me', day: 'Сегодня', time: now(), text, file },
      ],
    }))
  }

  // Назначенная встреча появляется в переписке отдельной карточкой
  const schedule = (meeting: Meeting) => {
    if (!active) return
    if (backend.chats) {
      setDialog(null)
      backend
        .schedule(active.id, meeting)
        .then(() => setToast('Встреча назначена'))
        .catch((error: Error) => {
          if (error.message === 'Нет пары') return setToast('Встречу можно назначить, когда наставник примет заявку')
          // Бэкенд разрешает встречи только в часы из расписания обоих
          if (error instanceof ApiError && error.code === 'schedule_conflict')
            return setToast('Это время недоступно: выберите часы из расписания наставника')
          setToast('Не получилось назначить встречу')
        })
      return
    }
    const day = new Date(`${meeting.date}T00:00`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })
    updateChat(active.id, (chat) => ({
      ...chat,
      messages: [
        ...chat.messages,
        {
          id: `event-${Date.now()}`,
          kind: 'event',
          day: 'Сегодня',
          text: `Встреча назначена · ${meeting.topic} · ${day}, ${meeting.time} · ${meeting.format}`,
        },
      ],
    }))
    setDialog(null)
    setToast('Приглашение отправлено')
  }

  const complain = (reason: string, comment: string) => {
    setDialog(null)
    const done = 'Жалоба отправлена. Мы рассмотрим её в течение 24 часов'
    if (!backend.chats || !active) {
      setToast(done)
      return
    }
    backend
      .complain(active.id, active.name, reason, comment)
      .then(() => setToast(done))
      .catch(() => setToast('Не получилось отправить жалобу. Попробуйте ещё раз'))
  }

  const remove = () => {
    if (!active) return
    setHidden((list) => [...list, active.id])
    setActiveId(null)
    setMobileChatOpen(false)
    setToast('Чат удалён')
  }

  return (
    <div className={`${landingStyles.page} ${styles.page}`}>
      <AppHeader unreadMessages={unreadElsewhere} />
      <main className={styles.main}>
        <h1 className={styles.title}>Сообщения</h1>
        <div className={[styles.layout, mobileChatOpen && active && styles.chatOpen].filter(Boolean).join(' ')}>
          <aside className={styles.list} aria-label="Чаты">
            <label className={styles.search}>
              <img src={searchIcon} alt="" width={18} height={18} />
              <input
                type="search"
                placeholder="Поиск по чатам"
                aria-label="Поиск по чатам"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            <ul className={styles.chats}>
              {visible.map((chat) => {
                const last = lastMessage(chat)
                return (
                  <li key={chat.id}>
                    <button
                      type="button"
                      className={[styles.chatItem, chat.id === activeId && styles.chatItemActive].filter(Boolean).join(' ')}
                      aria-current={chat.id === activeId || undefined}
                      onClick={() => open(chat.id)}
                    >
                      <ChatAvatar chat={chat} />
                      <span className={styles.chatMain}>
                        <span className={styles.chatTop}>
                          <span className={styles.chatName}>{chat.name}</span>
                          <span className={styles.chatTime}>{last?.time}</span>
                        </span>
                        <span className={styles.chatBottom}>
                          <span className={[styles.preview, chat.unread > 0 && styles.previewUnread].filter(Boolean).join(' ')}>
                            {last?.from === 'me' && 'Вы: '}
                            {last?.text || last?.file?.name}
                          </span>
                          {chat.unread > 0 && (
                            <span className={styles.unread} aria-label={`Непрочитанных: ${chat.unread}`}>
                              {chat.unread}
                            </span>
                          )}
                        </span>
                      </span>
                    </button>
                  </li>
                )
              })}
              {visible.length === 0 && (
                <li className={styles.noChats}>{backend.loading ? 'Загружаем чаты…' : 'Чатов не найдено'}</li>
              )}
            </ul>
          </aside>

          {active ? (
            <ChatView
              // На телефоне переписка появляется заново: пересоздаём, чтобы прокрутить вниз
              key={`${active.id}-${mobileChatOpen}`}
              chat={active}
              onSend={send}
              onDelete={remove}
              onSchedule={() => setDialog('meeting')}
              onComplain={() => setDialog('complaint')}
              onBack={() => {
                setActiveId(activeId)
                setMobileChatOpen(false)
              }}
            />
          ) : (
            <section className={styles.empty}>
              <span className={styles.emptyIcon} aria-hidden="true">
                💬
              </span>
              <h2 className={styles.emptyTitle}>{backend.loading ? 'Загружаем переписку…' : 'Выберите чат'}</h2>
              <p className={styles.emptyText} hidden={backend.loading}>
                Здесь появится переписка с вашими наставниками.
                <br />
                Найти нового наставника можно в разделе <Link to="/mentors">Менторы</Link>.
              </p>
            </section>
          )}
        </div>
      </main>
      <LandingFooter />
      {dialog === 'meeting' && active && (
        <MeetingModal
          recipient={active.name}
          onSubmit={schedule}
          onClose={() => setDialog(null)}
          chatId={active.id}
          loadSlots={backend.chats ? backend.freeSlots : undefined}
        />
      )}
      {dialog === 'complaint' && <ComplaintModal onSubmit={complain} onClose={() => setDialog(null)} />}
      {toast && <Toast message={toast} onHide={hideToast} />}
    </div>
  )
}
