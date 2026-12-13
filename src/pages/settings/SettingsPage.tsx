import { useCallback, useEffect, useId, useState } from 'react'
import { useNavigate } from 'react-router'
import { useCurrentUser } from '@/pages/account/currentUser'
import { LandingFooter } from '@/pages/landing/LandingFooter'
import landingStyles from '@/pages/landing/LandingPage.module.css'
import { getSession, logout, requestPasswordReset } from '@/shared/api/backend'
import { Toast } from '@/shared/ui/Toast/Toast'
import { AppHeader } from '@/pages/account/AppHeader'
import { AccountForm, type Account } from './AccountForm'
import styles from './Settings.module.css'

type Topic = { id: string; title: string; text: string; on: boolean }

const topicsFor = (isMentor: boolean): Topic[] => [
  { id: 'requests', title: 'Заявки', text: isMentor ? 'Новые заявки от менти' : 'Ответы наставников на ваши заявки', on: true },
  { id: 'meetings', title: 'Встречи', text: 'Приглашения и напоминания за 1 час до начала', on: true },
  { id: 'messages', title: 'Сообщения', text: 'Новые сообщения в чатах', on: true },
  { id: 'recommendations', title: 'Рекомендации', text: isMentor ? 'Менти, которым вы подходите' : 'Новые подходящие наставники', on: true },
  { id: 'news', title: 'Новости платформы', text: 'Вебинары, обновления, события', on: false },
]

const CHANNELS = [
  { id: 'site', label: 'На сайте', on: true },
  { id: 'email', label: 'Email', on: true },
  { id: 'telegram', label: 'Telegram', on: false },
]

// Пример для просмотра без входа
const DEMO_ACCOUNT: Account = { email: 'alex.smirnov@mail.ru', passwordChanged: '2 ноября 2026' }

// Настроек уведомлений на бэкенде пока нет — храним выбор на этом устройстве
type Saved = { topics: Record<string, boolean>; channels: Record<string, boolean> }
const settingsKey = () => `kurator.settings.${getSession()?.account.id ?? 'demo'}`

function loadSaved(): Saved | null {
  try {
    const raw = window.localStorage.getItem(settingsKey())
    return raw ? (JSON.parse(raw) as Saved) : null
  } catch {
    return null
  }
}

function applySaved<T extends { id: string; on: boolean }>(list: T[], saved: Record<string, boolean> | undefined) {
  return list.map((item) => (saved && item.id in saved ? { ...item, on: saved[item.id] } : item))
}

const flags = (list: { id: string; on: boolean }[]) => Object.fromEntries(list.map((item) => [item.id, item.on]))

function Switch({ checked, onChange, labelledBy }: { checked: boolean; onChange: () => void; labelledBy: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-labelledby={labelledBy} className={styles.switch} onClick={onChange}>
      <span className={styles.thumb} />
    </button>
  )
}

// Настройки
export function SettingsPage() {
  const id = useId()
  const navigate = useNavigate()
  const user = useCurrentUser()
  const [topics, setTopics] = useState(() => applySaved(topicsFor(user.isMentor), loadSaved()?.topics))
  const [channels, setChannels] = useState(() => applySaved(CHANNELS, loadSaved()?.channels))
  // Что было включено до общего выключения, чтобы вернуть как было
  const [saved, setSaved] = useState<Topic[] | null>(null)
  const [account, setAccount] = useState(DEMO_ACCOUNT)
  const [editing, setEditing] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const hideToast = useCallback(() => setToast(null), [])
  const allOn = topics.some((topic) => topic.on)
  const [sendingCode, setSendingCode] = useState(false)

  // Код уходит на почту аккаунта, дальше — тот же экран, что при восстановлении
  const changePassword = () => {
    setSendingCode(true)
    requestPasswordReset(user.email)
      .then((ticket) => navigate('/password-reset/new', { state: { email: user.email, ticket } }))
      .catch(() => {
        setSendingCode(false)
        setToast('Не получилось отправить код, попробуйте ещё раз')
      })
  }

  useEffect(() => {
    try {
      window.localStorage.setItem(settingsKey(), JSON.stringify({ topics: flags(topics), channels: flags(channels) }))
    } catch {
      // Хранилище недоступно — выбор живёт до перезагрузки
    }
  }, [topics, channels])

  const toggleTopic = (topicId: string) => {
    setSaved(null)
    setTopics((list) => list.map((topic) => (topic.id === topicId ? { ...topic, on: !topic.on } : topic)))
  }
  // Общий переключатель выключает всё разом, а при включении возвращает прежний выбор
  const toggleAll = () => {
    if (allOn) {
      setSaved(topics)
      setTopics(topics.map((topic) => ({ ...topic, on: false })))
    } else {
      setTopics(saved ?? topics.map((topic) => ({ ...topic, on: true })))
      setSaved(null)
    }
  }
  const toggleChannel = (channelId: string) =>
    setChannels((list) => list.map((channel) => (channel.id === channelId ? { ...channel, on: !channel.on } : channel)))

  return (
    <div className={`${landingStyles.page} ${styles.page}`}>
      <AppHeader />
      <main className={styles.main}>
        <h1 className={styles.title}>Настройки</h1>
        <p className={styles.subtitle}>Управляйте уведомлениями и данными для входа</p>

        <section className={styles.card} aria-labelledby={`${id}-notifications`}>
          <h2 id={`${id}-notifications`} className={styles.cardTitle}>
            Уведомления
          </h2>
          <p className={styles.cardText}>Включите или выключите уведомления, которые хотите получать.</p>

          <div className={styles.master}>
            <div>
              <p id={`${id}-all`} className={styles.rowTitle}>
                Все уведомления
              </p>
              <p className={styles.masterText}>Быстро выключить всё разом</p>
            </div>
            <Switch checked={allOn} onChange={toggleAll} labelledBy={`${id}-all`} />
          </div>

          <ul className={styles.rows}>
            {topics.map((topic) => (
              <li key={topic.id} className={styles.row}>
                <div>
                  <p id={`${id}-${topic.id}`} className={styles.rowTitle}>
                    {topic.title}
                  </p>
                  <p className={styles.rowText}>{topic.text}</p>
                </div>
                <Switch checked={topic.on} onChange={() => toggleTopic(topic.id)} labelledBy={`${id}-${topic.id}`} />
              </li>
            ))}
          </ul>

          <div className={styles.channelsBlock}>
            <p id={`${id}-channels`} className={styles.rowTitle}>
              Куда присылать
            </p>
            <div className={styles.channels} role="group" aria-labelledby={`${id}-channels`}>
              {channels.map((channel) => (
                <button
                  key={channel.id}
                  type="button"
                  aria-pressed={channel.on}
                  className={[styles.channel, channel.on && styles.channelOn].filter(Boolean).join(' ')}
                  onClick={() => toggleChannel(channel.id)}
                >
                  {channel.on && <span aria-hidden="true">✓ </span>}
                  {channel.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className={`${styles.card} ${styles.account}`} aria-labelledby={`${id}-account`}>
          <div className={styles.accountHead}>
            <div>
              <h2 id={`${id}-account`} className={styles.cardTitle}>
                Личные данные
              </h2>
              <p className={styles.cardText}>
                {editing
                  ? 'Измените почту или пароль. Для подтверждения введите текущий пароль.'
                  : user.loggedIn
                    ? 'Данные для входа в аккаунт. Пароль меняется по коду из письма, почту сменить пока нельзя.'
                    : 'Данные для входа в аккаунт.'}
              </p>
            </div>
            {/* Вошедший меняет пароль по коду из письма; смены почты на бэкенде нет */}
            {!editing && user.loggedIn && (
              <button type="button" className={styles.edit} disabled={sendingCode} onClick={changePassword}>
                {sendingCode ? 'Отправляем код…' : 'Сменить пароль'}
              </button>
            )}
            {!editing && !user.loggedIn && (
              <button type="button" className={styles.edit} onClick={() => setEditing(true)}>
                Изменить
              </button>
            )}
          </div>
          {editing ? (
            <AccountForm
              account={account}
              onCancel={() => setEditing(false)}
              onSave={(next) => {
                setAccount(next)
                setEditing(false)
                setToast('Данные сохранены')
              }}
            />
          ) : (
            <dl className={styles.fields}>
              <div>
                <dt>Почта</dt>
                <dd>{user.loggedIn ? user.email : account.email}</dd>
              </div>
              <div>
                <dt>Пароль</dt>
                <dd>
                  <span aria-hidden="true">••••••••••</span>
                  <span className={styles.hidden}>скрыт</span>
                </dd>
                {!user.loggedIn && <dd className={styles.fieldNote}>Изменён {account.passwordChanged}</dd>}
              </div>
            </dl>
          )}
        </section>

        <section className={`${styles.card} ${styles.logout}`}>
          <div>
            <h2 className={styles.logoutTitle}>Выйти из аккаунта</h2>
            <p className={styles.logoutText}>Вы выйдете на этом устройстве. Данные и переписка сохранятся.</p>
          </div>
          <button type="button" className={styles.logoutButton} onClick={() => void logout().then(() => navigate('/'))}>
            Выйти
          </button>
        </section>
      </main>
      <LandingFooter />
      {toast && <Toast message={toast} onHide={hideToast} />}
    </div>
  )
}
