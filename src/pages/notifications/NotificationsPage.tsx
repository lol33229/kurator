import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import botIcon from '@/assets/notifications/bot.svg'
import calendarIcon from '@/assets/notifications/calendar.svg'
import chartPieIcon from '@/assets/notifications/chart-pie.svg'
import checkIcon from '@/assets/notifications/check.svg'
import fileIcon from '@/assets/notifications/file.svg'
import planeIcon from '@/assets/notifications/plane.svg'
import rocketIcon from '@/assets/notifications/rocket.svg'
import { LandingFooter } from '@/pages/landing/LandingFooter'
import landingStyles from '@/pages/landing/LandingPage.module.css'
import { plural } from '@/pages/mentors/data'
import { Toast } from '@/shared/ui/Toast/Toast'
import { AppHeader } from '@/pages/account/AppHeader'
import { isLoggedIn } from '@/shared/api/mentoring'
import { loadNotifications, markNotificationsSeen } from './backendNotifications'
import {
  CATEGORY_TABS,
  NOTIFICATIONS,
  type AppNotification,
  type NotificationAction,
  type NotificationIcon,
  type RichText,
} from './notificationsData'
import styles from './Notifications.module.css'

const ICONS: Record<NotificationIcon, string> = {
  check: checkIcon,
  calendar: calendarIcon,
  plane: planeIcon,
  rocket: rocketIcon,
  chartPie: chartPieIcon,
  bot: botIcon,
  file: fileIcon,
}

type Tab = (typeof CATEGORY_TABS)[number]['value']

function Rich({ parts }: { parts: RichText }) {
  return parts.map((part, index) => (index % 2 === 1 ? <b key={index}>{part}</b> : part))
}

const unreadLabel = (count: number) =>
  `У вас ${count} ${plural(count, 'непрочитанное уведомление', 'непрочитанных уведомления', 'непрочитанных уведомлений')}`

// Уведомления
export function NotificationsPage() {
  const loggedIn = isLoggedIn()
  // После входа — собранные из данных бэкенда, без входа — пример
  const [items, setItems] = useState<AppNotification[] | null>(loggedIn ? null : NOTIFICATIONS)
  const [failed, setFailed] = useState(false)
  const [tab, setTab] = useState<Tab>('all')
  const [enabled, setEnabled] = useState(true)
  const [toast, setToast] = useState<string | null>(null)
  const hideToast = useCallback(() => setToast(null), [])

  useEffect(() => {
    if (!loggedIn) return
    let alive = true
    loadNotifications()
      .then((list) => alive && setItems(list))
      .catch(() => alive && setFailed(true))
    return () => {
      alive = false
    }
  }, [loggedIn])

  const list = items ?? []

  const unreadCount = list.filter((item) => item.unread).length
  const countFor = (value: Tab) =>
    value === 'all' ? list.length : value === 'unread' ? unreadCount : list.filter((item) => item.category === value).length
  const visible = list.filter((item) => tab === 'all' || (tab === 'unread' ? item.unread : item.category === tab))
  const groups = [...new Set(visible.map((item) => item.group))]

  const update = (id: string, change: Partial<AppNotification>) => {
    if (loggedIn && change.unread === false) markNotificationsSeen([id])
    setItems((current) => current && current.map((item) => (item.id === id ? { ...item, ...change } : item)))
  }

  const markAllRead = () => {
    if (loggedIn) markNotificationsSeen(list.map((item) => item.id))
    setItems((current) => current && current.map((item) => ({ ...item, unread: false })))
    setToast('Все уведомления прочитаны')
  }

  const runEffect = (item: AppNotification, action: Extract<NotificationAction, { effect: string }>) => {
    if (action.effect === 'acceptMeeting') {
      update(item.id, { title: [item.title[0], item.title[1], ' — встреча подтверждена'], tone: 'green', actions: [], unread: false })
      setToast('Встреча добавлена в календарь')
    } else {
      update(item.id, { title: ['Вы отклонили приглашение: ', item.title[1]], actions: [], unread: false })
    }
  }

  return (
    <div className={`${landingStyles.page} ${styles.page}`}>
      <AppHeader />
      <main className={styles.main}>
        <div className={styles.head}>
          <div>
            <h1 className={styles.title}>Уведомления</h1>
            <p className={styles.subtitle} aria-live="polite">
              {!items
                ? failed
                  ? 'Не получилось загрузить уведомления'
                  : 'Загружаем…'
                : unreadCount > 0
                  ? unreadLabel(unreadCount)
                  : 'Все уведомления прочитаны'}
            </p>
          </div>
          <div className={styles.controls}>
            {unreadCount > 0 && (
              <button type="button" className={styles.markAll} onClick={markAllRead}>
                ✓ Отметить все прочитанными
              </button>
            )}
            <label className={styles.toggleRow}>
              Включить/выключить уведомления
              <button
                type="button"
                role="switch"
                aria-checked={enabled}
                className={styles.switch}
                onClick={() => setEnabled(!enabled)}
              >
                <span className={styles.switchThumb} />
              </button>
            </label>
          </div>
        </div>

        <section className={styles.section}>
          <div className={styles.tabs} role="tablist" aria-label="Фильтр уведомлений">
            {CATEGORY_TABS.map((item) => {
              const count = countFor(item.value)
              return (
                <button
                  key={item.value}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.value}
                  className={[styles.tab, tab === item.value && styles.tabActive].filter(Boolean).join(' ')}
                  onClick={() => setTab(item.value)}
                >
                  {item.label}
                  {count > 0 && <span className={styles.tabCount}>{count}</span>}
                </button>
              )
            })}
          </div>

          <div className={styles.list} role="tabpanel">
            {items && groups.length === 0 && <p className={styles.empty}>Здесь пока пусто</p>}
            {groups.map((group) => (
              <div key={group} className={styles.group}>
                <h2 className={styles.groupTitle}>{group}</h2>
                <ul className={styles.items}>
                  {visible
                    .filter((item) => item.group === group)
                    .map((item) => (
                      <li key={item.id} className={[styles.item, item.unread && styles.unread].filter(Boolean).join(' ')}>
                        <span className={`${styles.icon} ${styles[item.tone]}`}>
                          <img src={ICONS[item.icon]} alt="" width={20} height={20} />
                        </span>
                        <div className={styles.body}>
                          <p className={styles.itemTitle}>
                            {item.unread && <span className={styles.hidden}>Новое: </span>}
                            <Rich parts={item.title} />
                          </p>
                          <p className={styles.itemText}>{item.text}</p>
                          {item.actions.length > 0 && (
                            <div className={styles.actions}>
                              {item.actions.map((action) => {
                                const className = `${styles.action} ${action.primary ? styles.primary : styles.secondary}`
                                return 'to' in action ? (
                                  <Link key={action.label} to={action.to} className={className} onClick={() => update(item.id, { unread: false })}>
                                    {action.label}
                                  </Link>
                                ) : (
                                  <button key={action.label} type="button" className={className} onClick={() => runEffect(item, action)}>
                                    {action.label}
                                  </button>
                                )
                              })}
                            </div>
                          )}
                        </div>
                        <span className={styles.time}>{item.time}</span>
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      </main>
      <LandingFooter />
      {toast && <Toast message={toast} onHide={hideToast} />}
    </div>
  )
}
