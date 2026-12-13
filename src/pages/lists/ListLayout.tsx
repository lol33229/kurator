// Каркас страниц-списков: заявки, менти, события, история
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { AppHeader } from '@/pages/account/AppHeader'
import type { Person } from '@/pages/account/myPairs'
import { LandingFooter } from '@/pages/landing/LandingFooter'
import landingStyles from '@/pages/landing/LandingPage.module.css'
import styles from './Lists.module.css'

type ListLayoutProps = {
  title: string
  subtitle: string
  // Кнопка или ссылка справа от заголовка
  action?: ReactNode
  children: ReactNode
}

export function ListLayout({ title, subtitle, action, children }: ListLayoutProps) {
  return (
    <div className={landingStyles.page}>
      <AppHeader />
      <main className={styles.main}>
        <div className={styles.head}>
          <div>
            <h1 className={styles.title}>{title}</h1>
            <p className={styles.subtitle}>{subtitle}</p>
          </div>
          {action}
        </div>
        {children}
      </main>
      <LandingFooter />
    </div>
  )
}

// Заголовок группы и список карточек; пустой группы не показываем
export function Group({ title, children, count }: { title: string; count: number; children: ReactNode }) {
  if (count === 0) return null
  return (
    <section className={styles.group}>
      <h2 className={styles.groupTitle}>
        {title} <span className={styles.groupCount}>{count}</span>
      </h2>
      <ul className={styles.list}>{children}</ul>
    </section>
  )
}

// Состояния загрузки: ещё грузим, ошибка, пусто
export function ListState({ loading, failed, empty, emptyText }: { loading: boolean; failed: boolean; empty: boolean; emptyText: ReactNode }) {
  if (loading) return <p className={styles.note}>Загружаем…</p>
  if (failed) return <p className={styles.note}>Не получилось загрузить. Обновите страницу.</p>
  if (empty) return <div className={styles.empty}>{emptyText}</div>
  return null
}

// Аватар и имя собеседника; to — ссылка на его страницу
export function PersonLine({ person, to, children }: { person: Person; to?: string; children?: ReactNode }) {
  return (
    <div className={styles.person}>
      <img className={styles.avatar} src={person.avatar} alt="" width={52} height={52} />
      <div>
        <p className={styles.name}>{to ? <Link to={to}>{person.name}</Link> : person.name}</p>
        {children}
      </div>
    </div>
  )
}

export function Badge({ tone, children }: { tone: 'green' | 'gray' | 'yellow' | 'red'; children: ReactNode }) {
  return <span className={`${styles.badge} ${styles[tone]}`}>{children}</span>
}
