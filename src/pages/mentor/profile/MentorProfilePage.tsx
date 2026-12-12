import { AvailabilitySection, PersonalSection, SkillsSection } from '@/pages/profile/EditableSections'
import { HistorySection, ProfileLayout, ReviewsSection } from '@/pages/profile/ProfileParts'
import { emailName } from '@/shared/api/mentoring'
import { avatarFor } from '@/shared/lib/avatar'
import styles from './MentorProfile.module.css'
import { ExperienceSection, MentorshipSection } from './MentorProfileSections'
import { saveMentorAvailability, useMentorProfile } from './useMentorProfile'

// Профиль ментора
export function MentorProfilePage() {
  const profile = useMentorProfile()
  return (
    <ProfileLayout
      user={{ name: profile?.shortName ?? emailName(), roleLabel: 'ментор', avatar: profile?.headerAvatar ?? avatarFor(emailName(), null) }}
      profilePath="/mentor/profile"
      subtitle={profile ? 'Здесь вы можете управлять своими данными и наставничеством' : 'Загружаем профиль…'}
      className={styles.page}
    >
      {profile && (
        <>
          <PersonalSection subtitle="Основная информация о вас, которая видна менти" photo={profile.photo} initial={profile.personal} />
          <SkillsSection skills={profile.skills} />
          <ExperienceSection initialJobs={profile.jobs} initialProjects={profile.projects} />
          <AvailabilitySection subtitle="Когда вам удобно взаимодействовать с менти" initial={profile.availability}
            onSave={profile.backend ? saveMentorAvailability : undefined}
          />
          <MentorshipSection initial={profile.mentorship} />
          <HistorySection items={profile.history} currentLabel="Текущий менти" historyPath="/mentor/history" />
          <ReviewsSection subtitle="Отзывы от ваших менти" reviews={profile.reviews} reviewsPath="/mentor/reviews" />
        </>
      )}
    </ProfileLayout>
  )
}
