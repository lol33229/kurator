import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { acceptRequest, rejectRequest } from '@/shared/api/mentoring'
import { ListLayout } from '@/pages/lists/ListLayout'
import { PagePlaceholder } from '@/shared/ui/PagePlaceholder'
import { useMenteeMatches } from '../matchProfiles'
import { loadRequest, useBackendData, type BackendRequest } from './backendMentee'
import { findMentee, type MatchFactor, type MenteeDetails } from './menteeData'
import { AboutCard, GoalCard, InteractionCard, MatchRing, MenteeLayout, SkillsCard } from './MenteeParts'
import styles from './MenteeDetails.module.css'

type Status = 'new' | 'accepted' | 'declined'

const STATUS = { pending: 'new', accepted: 'accepted', declined: 'declined' } as const

// Полоса совпадения: полное совпадение темнее
function Factor({ factor }: { factor: MatchFactor }) {
  return (
    <li className={styles.factor}>
      <div className={styles.factorHead}>
        <span>{factor.label}</span>
        <b>{factor.valueLabel ?? `${factor.value}%`}</b>
      </div>
      <div className={styles.factorTrack}>
        <span className={factor.value >= 90 ? styles.factorFull : styles.factorPart} style={{ width: `${factor.value}%` }} />
      </div>
      <p className={styles.factorNote}>{factor.note}</p>
    </li>
  )
}

type RequestViewProps = {
  mentee: MenteeDetails
  score: number
  status: Status
  // Ссылка на страницу менти после принятия
  menteeLink: string
  busy?: boolean
  error?: string | null
  onAccept: () => void
  onDecline: () => void
}

function RequestView({ mentee, score, status, menteeLink, busy, error, onAccept, onDecline }: RequestViewProps) {
  const aside = (
    <>
      <section className={`${styles.sideCard} ${styles.match}`}>
        <h2 className={styles.matchTitle}>Процент совместимости</h2>
        <MatchRing value={score} size="lg" />
        <p className={styles.matchCaption}>Рассчитан ИИ по анкетам — вашей и менти</p>
        <ul className={styles.factors}>
          {mentee.factors.map((factor) => (
            <Factor key={factor.label} factor={factor} />
          ))}
        </ul>
      </section>

      <section className={`${styles.sideCard} ${styles.decision}`} aria-live="polite">
        {status === 'new' && (
          <>
            {mentee.responseDays > 0 && (
              <p className={styles.deadline}>Ответьте в течение {mentee.responseDays} дней, иначе заявка закроется</p>
            )}
            <button type="button" className={`${styles.button} ${styles.primary}`} disabled={busy} onClick={onAccept}>
              Принять заявку
            </button>
            <button type="button" className={`${styles.button} ${styles.secondary}`} disabled={busy} onClick={onDecline}>
              Отклонить
            </button>
            {error && <p className={styles.declined}>{error}</p>}
            <p className={styles.sideNote}>Чат и контакты менти откроются после принятия заявки</p>
          </>
        )}
        {status === 'accepted' && (
          <>
            <p className={styles.accepted}>Заявка принята — {mentee.name} теперь ваш менти</p>
            <Link to={menteeLink} className={`${styles.button} ${styles.primary}`}>
              Перейти к менти
            </Link>
          </>
        )}
        {status === 'declined' && (
          <>
            <p className={styles.declined}>Заявка отклонена</p>
            <Link to="/mentor" className={`${styles.button} ${styles.secondary}`}>
              На главную
            </Link>
          </>
        )}
      </section>
    </>
  )

  const badge =
    status === 'new' ? (
      <p className={`${styles.badge} ${styles.badgeNew}`}>
        <span aria-hidden="true">● </span>
        Новая заявка · получена {mentee.requestDate}
      </p>
    ) : (
      <p className={`${styles.badge} ${styles.badgePair}`}>
        {status === 'accepted' ? 'Заявка принята' : 'Заявка закрыта'} · получена {mentee.requestDate}
      </p>
    )

  return (
    <MenteeLayout crumb={{ to: '/mentor/requests', label: 'Заявки' }} mentee={mentee} badge={badge} aside={aside}>
      <AboutCard mentee={mentee} />
      <SkillsCard mentee={mentee} />
      <InteractionCard mentee={mentee} tone="gray" />
      <GoalCard mentee={mentee} />
    </MenteeLayout>
  )
}

// Заявка с сервера: решение уходит на бэкенд
function BackendRequestView({ data }: { data: BackendRequest }) {
  const [state, setState] = useState(data.state)
  const [pairId, setPairId] = useState(data.request.mentorshipId)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const decide = (accept: boolean) => {
    setBusy(true)
    setError(null)
    const id = data.request.id
    const action = accept
      ? acceptRequest(id).then((result) => {
          setPairId(result.mentorship.id)
          setState('accepted')
        })
      : rejectRequest(id).then(() => setState('declined'))
    action.catch(() => setError('Не получилось ответить на заявку, попробуйте ещё раз')).finally(() => setBusy(false))
  }

  return (
    <RequestView
      mentee={data.mentee}
      score={data.mentee.compatibility}
      status={STATUS[state]}
      menteeLink={pairId ? `/mentor/mentees/${pairId}` : '/mentor'}
      busy={busy}
      error={error}
      onAccept={() => decide(true)}
      onDecline={() => decide(false)}
    />
  )
}

// Заявка из примеров
function DemoRequestView({ mentee }: { mentee: MenteeDetails }) {
  const [status, setStatus] = useState<Status>('new')
  const scores = useMenteeMatches()
  return (
    <RequestView
      mentee={mentee}
      score={scores.get(mentee.id) ?? mentee.compatibility}
      status={status}
      menteeLink={`/mentor/mentees/${mentee.id}`}
      onAccept={() => setStatus('accepted')}
      onDecline={() => setStatus('declined')}
    />
  )
}

// Заявка менти к ментору
export function MenteeRequestPage() {
  const id = useParams().id
  const remote = useBackendData(id, loadRequest)
  if (remote.backend) {
    if (remote.data) return <BackendRequestView key={id} data={remote.data} />
    return (
      <ListLayout title={remote.failed ? 'Заявка не найдена' : 'Заявка'} subtitle={remote.failed ? 'Возможно, её уже отменили' : 'Загружаем…'}>
        {null}
      </ListLayout>
    )
  }
  const mentee = findMentee(id)
  if (!mentee) return <PagePlaceholder title="Заявка не найдена" />
  return <DemoRequestView key={id} mentee={mentee} />
}
