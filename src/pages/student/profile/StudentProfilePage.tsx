import { AvailabilitySection, PersonalSection, SkillsSection } from '@/pages/profile/EditableSections'
import { HistorySection, ProfileLayout, ReviewsSection } from '@/pages/profile/ProfileParts'
import { useMenteeMe } from '@/pages/student/useMenteeMe'
import { GoalsSection } from './GoalsSection'
import styles from './StudentProfile.module.css'
import { saveStudentAvailability, useStudentProfile } from './useStudentProfile'

// Профиль менти
export function StudentProfilePage() {
  const me = useMenteeMe()
  const profile = useStudentProfile()
  return (
    <ProfileLayout
      user={{ name: profile?.shortName ?? me.shortName, roleLabel: 'менти', avatar: profile?.headerAvatar ?? me.avatar }}
      profilePath="/student/profile"
      subtitle={profile ? 'Здесь вы можете управлять своими данными и целями' : 'Загружаем профиль…'}
      className={styles.page}
    >
      {profile && (
        <>
          <PersonalSection subtitle="Основная информация о вас, которая видна наставникам" photo={profile.photo} initial={profile.personal} />
          <SkillsSection skills={profile.skills} />
          <GoalsSection initial={profile.goals} />
          <AvailabilitySection subtitle="Когда вам удобно взаимодействовать с наставником" initial={profile.availability}
            onSave={profile.backend ? saveStudentAvailability : undefined}
          />
          <HistorySection items={profile.history} currentLabel="Текущий наставник" historyPath="/student/history" />
          <ReviewsSection subtitle="Отзывы от ваших наставников" reviews={profile.reviews} reviewsPath="/student/reviews" />
        </>
      )}
    </ProfileLayout>
  )
}
