import { AvailabilitySection, PersonalSection, SkillsSection } from '@/pages/profile/EditableSections'
import { HistorySection, ProfileLayout, ReviewsSection } from '@/pages/profile/ProfileParts'
import { useMenteeMe } from '@/pages/student/useMenteeMe'
import { GoalsSection } from './GoalsSection'
import styles from './StudentProfile.module.css'
import { ProfileOptionsProvider } from '@/pages/profile/ProfileOptionsProvider'
import {
  saveStudentAvailability,
  saveStudentGoals,
  saveStudentPersonal,
  saveStudentSkills,
  useStudentProfile,
} from './useStudentProfile'

// Профиль менти
export function StudentProfilePage() {
  const me = useMenteeMe()
  const profile = useStudentProfile()
  return (
    <ProfileLayout
      user={{ name: profile?.shortName ?? me.shortName, avatar: profile?.headerAvatar ?? me.avatar }}
      subtitle={profile ? 'Здесь вы можете управлять своими данными и целями' : 'Загружаем профиль…'}
      className={styles.page}
    >
      {profile && (
        <ProfileOptionsProvider backend={profile.backend}>
          <PersonalSection subtitle="Основная информация о вас, которая видна наставникам" photo={profile.photo}
            initial={profile.personal}
            onSave={profile.backend ? saveStudentPersonal : undefined}
          />
          <SkillsSection skills={profile.skills} onSave={profile.backend ? saveStudentSkills : undefined} />
          <GoalsSection initial={profile.goals} onSave={profile.backend ? saveStudentGoals : undefined} />
          <AvailabilitySection subtitle="Когда вам удобно взаимодействовать с наставником" initial={profile.availability}
            onSave={profile.backend ? saveStudentAvailability : undefined}
          />
          <HistorySection items={profile.history} currentLabel="Текущий наставник" />
          <ReviewsSection subtitle="Отзывы от ваших наставников" reviews={profile.reviews} />
        </ProfileOptionsProvider>
      )}
    </ProfileLayout>
  )
}
