import { LandingFooter } from '@/pages/landing/LandingFooter'
import landingStyles from '@/pages/landing/LandingPage.module.css'
import { UserHeader } from '@/shared/ui/UserHeader/UserHeader'
import { EventsCard, FindMentorCard, GoalCard, MentorCard, RequestsCard } from './StudentCards'
import styles from './StudentHomePage.module.css'
import { useMenteeHome } from './useMenteeHome'
import { useMenteeMe } from './useMenteeMe'

// Главный экран менти
export function StudentHomePage() {
  const me = useMenteeMe()
  const home = useMenteeHome(me.profile)
  const [firstMentor, secondMentor] = home.mentors
  return (
    <div className={`${landingStyles.page} ${styles.page}`}>
      <UserHeader name={me.shortName} roleLabel="менти" avatar={me.avatar} profilePath="/student/profile" />
      <main className={styles.main}>
        <h1 className={styles.title}>{me.firstName ? `Привет, ${me.firstName}!` : 'Привет!'}</h1>
        <p className={styles.subtitle}>Ваш путь к новым знаниям и возможностям начинается здесь.</p>
        <div className={styles.grid}>
          <div className={styles.column}>
            {firstMentor && <MentorCard mentor={firstMentor} />}
            <RequestsCard requests={home.requests} />
            <FindMentorCard />
          </div>
          <div className={styles.column}>
            {secondMentor && <MentorCard mentor={secondMentor} />}
            <EventsCard events={home.events} />
            <GoalCard goal={home.goal} />
          </div>
        </div>
      </main>
      <LandingFooter />
    </div>
  )
}
