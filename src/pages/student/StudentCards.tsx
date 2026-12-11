import { Link } from 'react-router'
import calendarIcon from '@/assets/icons/calendar.svg'
import chartIcon from '@/assets/icons/chart-mixed.svg'
import smallChevron from '@/assets/icons/chevron-small.svg'
import chevronIcon from '@/assets/icons/chevron-wide.svg'
import pencilIcon from '@/assets/icons/pencil.svg'
import { useMentorCatalog } from '@/pages/mentors/backendMentors'
import { useAiMatches } from '@/pages/mentors/useAiMatches'
import { avatarFor } from '@/shared/lib/avatar'
import { CardHead } from '@/shared/ui/DashboardCard/DashboardCard'
import cardStyles from '@/shared/ui/DashboardCard/DashboardCard.module.css'
import { SUGGESTIONS, type EventRow, type Goal, type Mentor, type RequestRow, type RequestStatus } from './data'
import styles from './StudentHomePage.module.css'

type PersonProps = {
  name: string
  position: string
  photo: string
}

function Person({ name, position, photo }: PersonProps) {
  return (
    <div className={styles.person}>
      <img className={styles.personPhoto} src={photo} alt="" width={60} height={60} />
      <div>
        <p className={styles.personName}>{name}</p>
        <p className={styles.personPosition}>{position}</p>
      </div>
    </div>
  )
}

export function MentorCard({ mentor }: { mentor: Mentor }) {
  // Полный ряд навыков растягиваем на всю ширину, короткий — нет
  const isFullRow = Boolean(mentor.moreTags)
  return (
    <article className={`${cardStyles.card} ${styles.mentorCard}`}>
      <CardHead more={{ to: '/mentors', label: `Профиль наставника ${mentor.name}` }}>
        <span className={styles.badge}>Ваш наставник</span>
      </CardHead>
      <div className={styles.mentorProfile}>
        <img className={styles.mentorPhoto} src={mentor.photo} alt="" width={100} height={100} />
        <div>
          <h2 className={styles.mentorName}>{mentor.name}</h2>
          <p className={styles.mentorPosition}>
            {mentor.position}
            <br />
            {mentor.company}
          </p>
        </div>
      </div>
      <ul className={[styles.tags, isFullRow && styles.tagsFull].filter(Boolean).join(' ')}>
        {mentor.tags.map((tag) => (
          <li key={tag} className={styles.tag}>
            {tag}
          </li>
        ))}
        {mentor.moreTags && <li className={styles.tag}>+{mentor.moreTags}</li>}
      </ul>
      <Link to={`/messages?mentor=${mentor.id}`} className={styles.writeButton}>
        <img src={pencilIcon} alt="" width={16} height={16} />
        Написать
      </Link>
    </article>
  )
}

const STATUS_LABELS: Record<RequestStatus, string> = {
  pending: 'Ожидает ответа',
  accepted: 'Согласовано',
  declined: 'Отклонена',
}

const STATUS_PILLS: Record<RequestStatus, string> = {
  pending: cardStyles.pillOrange,
  accepted: cardStyles.pillGreen,
  declined: cardStyles.pillGray,
}

export function RequestsCard({ requests }: { requests: RequestRow[] }) {
  return (
    <section className={`${cardStyles.card} ${styles.requestsCard}`}>
      <CardHead more={{ to: '/student/requests', label: 'Все заявки' }}>
        <h2 className={cardStyles.cardTitle}>Мои заявки</h2>
      </CardHead>
      {requests.length === 0 && <p className={styles.findText}>Заявок пока нет — выберите наставника в подборе.</p>}
      <ul className={styles.requests}>
        {requests.map((request) => (
          <li key={request.id} className={styles.request}>
            <Person {...request} />
            <span className={`${cardStyles.pill} ${STATUS_PILLS[request.status]}`}>{STATUS_LABELS[request.status]}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

// Два лучших наставника по совместимости от ИИ
function useSuggestions() {
  const catalog = useMentorCatalog()
  const ai = useAiMatches(catalog.source === 'loading' ? null : catalog.profiles)
  // Вошедшему не показываем примеры, пока грузятся настоящие менторы
  if (catalog.source === 'loading') return []
  if (catalog.source !== 'backend') {
    // Примеры: совместимость от ИИ, пока сервис не ответил — примерная из данных
    return SUGGESTIONS.map((mentor) => ({ ...mentor, compatibility: ai.byId.get(mentor.id)?.score ?? mentor.compatibility }))
  }
  return catalog.mentors
    .map((mentor) => ({
      id: mentor.id,
      name: mentor.name,
      position: mentor.position,
      photo: avatarFor(mentor.name),
      // null — ИИ-сервис не ответил, процент не показываем
      compatibility: ai.byId.get(mentor.id)?.score ?? null,
    }))
    .sort((a, b) => (b.compatibility ?? 0) - (a.compatibility ?? 0))
    .slice(0, 2)
}

export function FindMentorCard() {
  const suggestions = useSuggestions()
  return (
    <section className={`${cardStyles.card} ${styles.findCard}`}>
      <CardHead more={{ to: '/mentors', label: 'Все рекомендации' }}>
        <h2 className={cardStyles.cardTitle}>Найти ментора</h2>
      </CardHead>
      <p className={styles.findText}>
        Еще не нашли идеального наставника?
        <br />
        Мы подобрали для вас рекомендации!
      </p>
      <ul className={styles.suggestions}>
        {suggestions.map((mentor) => (
          <li key={mentor.id}>
            <Link to="/mentors" className={styles.suggestion}>
              <Person {...mentor} />
              <span className={styles.suggestionFooter}>
                {mentor.compatibility !== null && (
                  <span className={`${cardStyles.pill} ${cardStyles.pillGreen} ${styles.compat}`}>{mentor.compatibility}% совместимости</span>
                )}
                <img className={styles.suggestionChevron} src={chevronIcon} alt="" width={23} height={24} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function EventsCard({ events }: { events: EventRow[] }) {
  return (
    <section className={`${cardStyles.card} ${styles.eventsCard}`}>
      <CardHead more={{ to: '/student/events', label: 'Все события' }}>
        <h2 className={`${cardStyles.cardTitle} ${styles.eventsTitle}`}>
          <img src={calendarIcon} alt="" width={25} height={25} />
          Ближайшие события
        </h2>
      </CardHead>
      {events.length === 0 && <p className={styles.findText}>Встреч пока нет.</p>}
      <ul className={styles.events}>
        {events.map((event) => (
          <li key={event.id}>
            <Link to="/student/events" className={styles.event}>
              <span className={styles.eventDate}>
                {event.day}
                <br />
                {event.month}
              </span>
              <span className={styles.eventInfo}>
                <span className={styles.eventTitle}>{event.title}</span>
                <span className={styles.eventTime}>
                  {event.time} {event.place}
                </span>
              </span>
              <img className={styles.eventChevron} src={smallChevron} alt="" width={12} height={5} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function GoalCard({ goal }: { goal: Goal }) {
  return (
    <section className={`${cardStyles.card} ${styles.goalCard}`}>
      <CardHead more={{ to: '/student/goals', label: 'Все цели' }}>
        <h2 className={cardStyles.cardTitle}>Ваша цель</h2>
      </CardHead>
      <div className={styles.goal}>
        <span className={styles.goalIcon}>
          <img src={chartIcon} alt="" width={45} height={45} />
        </span>
        <div>
          <p className={styles.goalTitle}>{goal.title}</p>
          <p className={styles.goalText}>{goal.description}</p>
        </div>
      </div>
      <div className={styles.progress}>
        <div
          className={styles.progressTrack}
          role="progressbar"
          aria-label="Прогресс цели"
          aria-valuenow={goal.progress}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className={styles.progressFill} style={{ width: `${goal.progress}%` }} />
        </div>
        <span className={styles.progressValue}>{goal.progress}%</span>
      </div>
    </section>
  )
}
