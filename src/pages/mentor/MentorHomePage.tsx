import { LandingFooter } from '@/pages/landing/LandingFooter'
import landingStyles from '@/pages/landing/LandingPage.module.css'
import { Toast } from '@/shared/ui/Toast/Toast'
import { UserHeader } from '@/shared/ui/UserHeader/UserHeader'
import { MenteesCard, RequestsCard, ScheduleCard } from './MentorCards'
import styles from './MentorHomePage.module.css'
import { useMentorHome } from './useMentorHome'

// Главный экран ментора
export function MentorHomePage() {
  const { home, answer, toast, hideToast } = useMentorHome()

  return (
    <div className={`${landingStyles.page} ${styles.page}`}>
      <UserHeader
        name={home.shortName}
        roleLabel="ментор"
        avatar={home.avatar}
        unread={['/messages', '/notifications']}
        profilePath="/mentor/profile"
      />
      <main className={styles.main}>
        <h1 className={styles.title}>{home.firstName ? `Привет, ${home.firstName}!` : 'Привет!'}</h1>
        <p className={styles.subtitle}>Здесь вы управляете наставничеством, заявками и развитием своих менти.</p>
        <div className={styles.grid}>
          <RequestsCard requests={home.requests} onAnswer={answer} />
          <ScheduleCard events={home.events} calendarStart={home.calendarStart} />
          <MenteesCard mentees={home.mentees} />
        </div>
      </main>
      <LandingFooter />
      {toast && <Toast message={toast} onHide={hideToast} />}
    </div>
  )
}
