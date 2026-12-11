import { Link } from 'react-router'
import smallChevron from '@/assets/icons/chevron-small.svg'
import plusIcon from '@/assets/icons/plus.svg'
import { Calendar } from '@/shared/ui/Calendar/Calendar'
import { CardHead } from '@/shared/ui/DashboardCard/DashboardCard'
import cardStyles from '@/shared/ui/DashboardCard/DashboardCard.module.css'
import type { MenteeRequest, MenteeRow, MentorEvent } from './data'
import { useMenteeMatches } from './matchProfiles'
import styles from './MentorHomePage.module.css'

// Высокая совместимость — зелёная метка, остальные — оранжевая
const HIGH_COMPATIBILITY = 80

type RequestsCardProps = {
  requests: MenteeRequest[]
  onAnswer: (id: string, accepted: boolean) => void
}

export function RequestsCard({ requests, onAnswer }: RequestsCardProps) {
  // Совместимость от ИИ; пока сервис не ответил — примерная из данных
  const scores = useMenteeMatches()
  return (
    <section className={`${cardStyles.card} ${styles.requestsCard}`}>
      {/* Списков заявок и менти пока нет в макетах: стрелка ведёт на страницу из макета */}
      <CardHead more={{ to: '/mentor/requests/aleksey', label: 'Открыть заявку' }}>
        <h2 className={cardStyles.cardTitle}>Новые запросы</h2>
      </CardHead>
      {requests.length === 0 ? (
        <p className={styles.empty}>Новых запросов нет</p>
      ) : (
        <ul className={styles.requests}>
          {requests.map((request) => {
            const compatibility = scores.get(request.id) ?? request.compatibility
            return (
              <li key={request.id} className={styles.request}>
                <img className={styles.photo} src={request.photo} alt="" width={60} height={60} />
                <div>
                  <p className={styles.requestName}>
                    {request.backend ? (
                      request.name
                    ) : (
                      <Link to={`/mentor/requests/${request.id}`} className={styles.personLink}>
                        {request.name}
                      </Link>
                    )}
                  </p>
                  <p className={styles.requestPosition}>{request.position}</p>
                  <p className={styles.requestGoal}>Цель: {request.goal}</p>
                </div>
                <div className={styles.requestActions}>
                  {compatibility !== null && (
                    <span
                      className={`${cardStyles.pill} ${
                        compatibility >= HIGH_COMPATIBILITY ? cardStyles.pillGreen : cardStyles.pillOrange
                      } ${styles.compat}`}
                    >
                      {compatibility}% совместимости
                    </span>
                  )}
                  <button type="button" className={styles.accept} onClick={() => onAnswer(request.id, true)}>
                    Принять
                  </button>
                  <button type="button" className={styles.decline} onClick={() => onAnswer(request.id, false)}>
                    Отклонить
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

export function ScheduleCard({ events, calendarStart }: { events: MentorEvent[]; calendarStart: Date }) {
  const marked = new Set(events.map((event) => event.date))
  return (
    <section className={`${cardStyles.card} ${styles.scheduleCard}`} aria-labelledby="mentor-events">
      <div className={styles.calendarColumn}>
        {/* Месяц календарь берёт при появлении: пришли данные — показываем заново */}
        <Calendar key={calendarStart.toISOString()} initialMonth={calendarStart} markedDates={marked} compact />
        <Link to="/mentor/events" className={styles.createButton}>
          <img src={plusIcon} alt="" width={16} height={16} />
          Создать встречу
        </Link>
      </div>
      <div>
        <h2 id="mentor-events" className={`${cardStyles.cardTitle} ${styles.eventsTitle}`}>
          Ближайшие события
        </h2>
        {events.length === 0 && <p className={styles.empty}>Встреч пока нет</p>}
        <ul className={styles.events}>
          {events.slice(0, 3).map((event) => (
            <li key={event.id}>
              <Link to="/mentor/events" className={styles.event}>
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
      </div>
    </section>
  )
}

// Цвет полосы прогресса: хороший, средний, низкий
function progressLevel(progress: number) {
  if (progress >= 80) return styles.progressHigh
  if (progress >= 50) return styles.progressMedium
  return styles.progressLow
}

export function MenteesCard({ mentees }: { mentees: MenteeRow[] }) {
  return (
    <section className={`${cardStyles.card} ${styles.menteesCard}`}>
      <CardHead more={{ to: '/mentor/mentees/aleksey', label: 'Открыть страницу менти' }}>
        <h2 className={cardStyles.cardTitle}>Мои менти</h2>
      </CardHead>
      {mentees.length === 0 && <p className={styles.empty}>Менти пока нет</p>}
      <ul className={styles.mentees}>
        {mentees.map((mentee) => (
          <li key={mentee.id} className={styles.mentee}>
            <div className={styles.menteePerson}>
              <img className={styles.photo} src={mentee.photo} alt="" width={60} height={60} />
              <div>
                <p className={styles.menteeName}>
                  {/* Ссылка растянута на всю строку менти */}
                  {mentee.backend ? (
                    mentee.name
                  ) : (
                    <Link to={`/mentor/mentees/${mentee.id}`} className={`${styles.personLink} ${styles.rowLink}`}>
                      {mentee.name}
                    </Link>
                  )}
                </p>
                <p className={styles.menteeGoal}>{mentee.goal}</p>
              </div>
            </div>
            <span className={styles.nextMeeting}>
              {mentee.nextMeeting && (
                <>
                  <span className={styles.hidden}>Следующая встреча: </span>
                  {mentee.nextMeeting}
                </>
              )}
            </span>
            <span
              className={styles.progressTrack}
              role="progressbar"
              aria-label={`Прогресс: ${mentee.name}`}
              aria-valuenow={mentee.progress}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <span className={`${styles.progressFill} ${progressLevel(mentee.progress)}`} style={{ width: `${mentee.progress}%` }} />
            </span>
            <span className={styles.progressValue}>{mentee.progress}%</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
