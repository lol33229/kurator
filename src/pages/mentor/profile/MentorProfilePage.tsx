import { AvailabilitySection, PersonalSection, SkillsSection } from '@/pages/profile/EditableSections'
import { HistorySection, ProfileLayout, ReviewsSection } from '@/pages/profile/ProfileParts'
import { emailName } from '@/shared/api/mentoring'
import { avatarFor } from '@/shared/lib/avatar'
import styles from './MentorProfile.module.css'
import { ExperienceSection, MentorshipSection } from './MentorProfileSections'
import { ProfileOptionsProvider } from '@/pages/profile/ProfileOptionsProvider'
import {
  saveMentorAvailability,
  saveMentorDirections,
  saveMentorJobs,
  saveMentorPersonal,
  saveMentorSkills,
  useMentorProfile,
} from './useMentorProfile'

// Профиль ментора
export function MentorProfilePage() {
  const profile = useMentorProfile()
  return (
    <ProfileLayout
      user={{ name: profile?.shortName ?? emailName(), avatar: profile?.headerAvatar ?? avatarFor(emailName(), null) }}
      subtitle={profile ? 'Здесь вы можете управлять своими данными и наставничеством' : 'Загружаем профиль…'}
      className={styles.page}
    >
      {profile && (
        <ProfileOptionsProvider backend={profile.backend}>
          <PersonalSection subtitle="Основная информация о вас, которая видна менти" photo={profile.photo}
            initial={profile.personal}
            // Статуса и вуза у ментора на сервере нет
            required={profile.backend ? ['firstName', 'lastName', 'age', 'city'] : undefined}
            onSave={profile.backend ? saveMentorPersonal : undefined}
          />
          <SkillsSection skills={profile.skills} onSave={profile.backend ? saveMentorSkills : undefined} />
          <ExperienceSection
            initialJobs={profile.jobs}
            initialProjects={profile.projects}
            onSaveJobs={profile.backend ? saveMentorJobs : undefined}
          />
          <AvailabilitySection subtitle="Когда вам удобно взаимодействовать с менти" initial={profile.availability}
            onSave={profile.backend ? saveMentorAvailability : undefined}
          />
          <MentorshipSection initial={profile.mentorship} onSave={profile.backend ? saveMentorDirections : undefined} />
          <HistorySection items={profile.history} currentLabel="Текущий менти" />
          <ReviewsSection subtitle="Отзывы от ваших менти" reviews={profile.reviews} />
        </ProfileOptionsProvider>
      )}
    </ProfileLayout>
  )
}
