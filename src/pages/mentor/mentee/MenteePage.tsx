import { useCallback, useState } from 'react'
import { Link, useParams } from 'react-router'
import { MENTEE_CRITERIA } from '@/pages/reviews/criteria'
import { ReviewModal } from '@/pages/reviews/ReviewModal'
import { ListLayout } from '@/pages/lists/ListLayout'
import { PagePlaceholder } from '@/shared/ui/PagePlaceholder'
import { Toast } from '@/shared/ui/Toast/Toast'
import { MENTOR } from '../data'
import { useMenteeMatches } from '../matchProfiles'
import { loadPair, useBackendData } from './backendMentee'
import { findMentee, type MenteeDetails } from './menteeData'
import { AboutCard, GoalCard, InteractionCard, MatchRing, MenteeLayout, SkillsCard } from './MenteeParts'
import styles from './MenteeDetails.module.css'

// Страница своего менти: из бэкенда по id пары или из примеров
export function MenteePage() {
  const id = useParams().id
  const remote = useBackendData(id, loadPair)
  const scores = useMenteeMatches()
  if (remote.backend) {
    if (remote.data) {
      const { mentee, hasMeeting } = remote.data
      return <MenteeView key={id} mentee={mentee} score={mentee.compatibility} hasMeeting={hasMeeting} backend />
    }
    return (
      <ListLayout title={remote.failed ? 'Менти не найден' : 'Менти'} subtitle={remote.failed ? 'Возможно, пара уже завершена' : 'Загружаем…'}>
        {null}
      </ListLayout>
    )
  }
  const mentee = findMentee(id)
  if (!mentee) return <PagePlaceholder title="Менти не найден" />
  return <MenteeView key={id} mentee={mentee} score={scores.get(mentee.id) ?? mentee.compatibility} hasMeeting />
}

type MenteeViewProps = { mentee: MenteeDetails; score: number; hasMeeting: boolean; backend?: boolean }

function MenteeView({ mentee, score, hasMeeting, backend }: MenteeViewProps) {
  const [done, setDone] = useState<string[]>([])
  const [reviewOpen, setReviewOpen] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const hideToast = useCallback(() => setToast(null), [setToast])
  const closeReview = useCallback(() => setReviewOpen(false), [setReviewOpen])
  const toggleTask = (task: string) =>
    setDone((list) => (list.includes(task) ? list.filter((item) => item !== task) : [...list, task]))
  const meeting = mentee.nextMeeting

  const aside = (
    <div className={styles.sticky}>
      <section className={`${styles.sideCard} ${styles.actions}`} aria-label="Действия">
        <Link to="/messages" className={`${styles.button} ${styles.primary}`}>
          Написать
        </Link>
        {/* Встреча с сервера назначается из чата */}
        <Link to={backend ? '/messages' : '/mentor/events'} className={`${styles.button} ${styles.primary}`}>
          Запланировать встречу
        </Link>
        <button type="button" className={`${styles.button} ${styles.secondary}`} onClick={() => setReviewOpen(true)}>
          Оценить
        </button>
      </section>

      <section className={`${styles.sideCard} ${styles.matchSmall}`}>
        <MatchRing value={score} size="sm" />
        <div>
          <h2 className={styles.sideTitle}>Процент совместимости</h2>
          <p className={styles.matchText}>{backend ? strongest(mentee) : 'Совпадают цель, навыки, формат и часовой пояс'}</p>
        </div>
      </section>

      <section className={`${styles.sideCard} ${styles.meetingCard}`}>
        <h2 className={styles.sideTitle}>Ближайшая встреча</h2>
        {!hasMeeting && <p className={styles.matchText}>Встреч пока нет — назначьте её в чате</p>}
        {hasMeeting && (
          <Link to="/mentor/events" className={styles.meeting}>
            <span className={styles.meetingDate}>
              <b>{meeting.day}</b>
              {meeting.month}
            </span>
            <span>
              <span className={styles.meetingTitle}>{meeting.title}</span>
              <span className={styles.meetingTime}>{meeting.time}</span>
            </span>
          </Link>
        )}
      </section>
    </div>
  )

  const badge = (
    <p className={`${styles.badge} ${styles.badgePair}`}>
      {mentee.subtitle === 'Пара завершена' ? 'Пара завершена' : 'Ваш менти'} · пара с {mentee.pairSince}
    </p>
  )

  return (
    <>
      <MenteeLayout crumb={{ to: '/mentor/mentees', label: 'Мои менти' }} mentee={mentee} badge={badge} aside={aside} lower>
        <AboutCard mentee={mentee} />
        <SkillsCard mentee={mentee} />
        <InteractionCard mentee={mentee} tone="light" showLevel={!backend} done={done} onToggleTask={toggleTask} />
        <GoalCard mentee={mentee} />
      </MenteeLayout>
      {reviewOpen && (
        <ReviewModal
          title="Оценить менти"
          author={{ id: 'anton', name: MENTOR.shortName, role: 'Ментор' }}
          target={{ id: mentee.id, name: mentee.name, role: 'Менти' }}
          criteria={MENTEE_CRITERIA}
          onDone={(message) => {
            setReviewOpen(false)
            setToast(message)
          }}
          onClose={closeReview}
        />
      )}
      {toast && <Toast message={toast} onHide={hideToast} />}
    </>
  )
}

// Самые сильные совпадения по оценке ИИ
function strongest(mentee: MenteeDetails) {
  const top = mentee.factors
    .filter((factor) => factor.value >= 70)
    .slice(0, 3)
    .map((factor) => factor.label.toLowerCase())
  return top.length > 0 ? `Сильнее всего совпадают: ${top.join(', ')}` : 'Рассчитан ИИ по анкетам — вашей и менти'
}
