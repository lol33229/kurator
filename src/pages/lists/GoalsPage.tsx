// Мои цели: тот же блок, что в профиле, отдельной страницей
import { Link } from 'react-router'
import { ProfileOptionsProvider } from '@/pages/profile/ProfileOptionsProvider'
import { GoalsSection } from '@/pages/student/profile/GoalsSection'
import { saveStudentGoals, useStudentProfile } from '@/pages/student/profile/useStudentProfile'
import { ListLayout } from './ListLayout'
import styles from './Lists.module.css'

export function GoalsPage() {
  const profile = useStudentProfile()
  return (
    <ListLayout
      title="Мои цели"
      subtitle="Чего вы хотите достичь с наставником. Прогресс растёт вместе со сроком пары"
      action={
        <Link className={styles.ghost} to="/student/profile">
          Весь профиль
        </Link>
      }
    >
      {profile ? (
        <div className={styles.group}>
          <ProfileOptionsProvider backend={profile.backend}>
            <GoalsSection initial={profile.goals} onSave={profile.backend ? saveStudentGoals : undefined} />
          </ProfileOptionsProvider>
        </div>
      ) : (
        <p className={styles.note}>Загружаем…</p>
      )}
    </ListLayout>
  )
}
