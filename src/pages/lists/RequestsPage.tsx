// Заявки: менти видит свои и может отменить ждущие, ментор — входящие
import { useCallback, useState } from 'react'
import { Link } from 'react-router'
import { dateLabel, iAmMentor, loadRequests, REQUEST_STATUS, type RequestItem } from '@/pages/account/myPairs'
import { cancelRequest, isLoggedIn, type MentorshipRequest } from '@/shared/api/mentoring'
import { Badge, Group, ListLayout, ListState, PersonLine } from './ListLayout'
import { useToast } from './useToast'
import styles from './Lists.module.css'
import { useLoad } from './useLoad'

const TONE: Record<MentorshipRequest['status'], 'green' | 'gray' | 'yellow' | 'red'> = {
  pending: 'yellow',
  accepted: 'green',
  rejected: 'red',
  cancelled: 'gray',
}

function RequestRow({ item, onCancel, busy }: { item: RequestItem; onCancel?: () => void; busy: boolean }) {
  const { request, other } = item
  const mentorSide = iAmMentor(request)
  const to = mentorSide ? `/mentor/requests/${request.id}` : `/mentors?mentor=${request.mentorId}`
  return (
    <li className={styles.item}>
      <PersonLine person={other} to={mentorSide ? to : undefined}>
        <p className={styles.meta}>
          {dateLabel(request.createdAt)} · на {request.durationMonths} мес.
        </p>
        {request.message && <p className={styles.text}>«{request.message}»</p>}
        {request.decisionReason && <p className={styles.meta}>Причина: {request.decisionReason}</p>}
      </PersonLine>
      <div className={styles.side}>
        <Badge tone={TONE[request.status]}>{REQUEST_STATUS[request.status]}</Badge>
        {mentorSide && request.status === 'pending' && (
          <Link className={styles.button} to={to}>
            Ответить
          </Link>
        )}
        {!mentorSide && request.status === 'accepted' && (
          <Link className={styles.button} to={`/messages?mentor=${request.mentorId}`}>
            Написать
          </Link>
        )}
        {onCancel && (
          <button type="button" className={styles.ghost} disabled={busy} onClick={onCancel}>
            Отменить заявку
          </button>
        )}
      </div>
    </li>
  )
}

export function RequestsPage({ role }: { role: 'mentor' | 'mentee' }) {
  const loggedIn = isLoggedIn()
  const load = useCallback(() => loadRequests(), [])
  const { data, failed, reload } = useLoad(load, loggedIn)
  const toast = useToast()
  const [busyId, setBusyId] = useState<string | null>(null)

  const cancel = (id: string) => {
    if (!window.confirm('Отменить заявку? Наставник её больше не увидит.')) return
    setBusyId(id)
    cancelRequest(id)
      .then(() => {
        toast.show('Заявка отменена')
        reload()
      })
      .catch(() => toast.show('Не получилось отменить заявку'))
      .finally(() => setBusyId(null))
  }

  const items = data ?? []
  const pending = items.filter((item) => item.request.status === 'pending')
  const done = items.filter((item) => item.request.status !== 'pending')
  const mentor = role === 'mentor'

  return (
    <ListLayout
      title={mentor ? 'Запросы менти' : 'Мои заявки'}
      subtitle={mentor ? 'Заявки, которые вам отправили менти' : 'Заявки, которые вы отправили наставникам'}
      action={
        !mentor && (
          <Link className={styles.button} to="/mentors">
            Найти наставника
          </Link>
        )
      }
    >
      {!loggedIn ? (
        <div className={styles.empty}>
          <Link to="/login">Войдите</Link>, чтобы увидеть заявки
        </div>
      ) : (
        <>
          <ListState
            loading={!data && !failed}
            failed={failed && !data}
            empty={items.length === 0}
            emptyText={mentor ? 'Заявок пока нет' : <>Заявок пока нет — <Link to="/mentors">выберите наставника</Link></>}
          />
          <Group title={mentor ? 'Ждут ответа' : 'Ждут ответа наставника'} count={pending.length}>
            {pending.map((item) => (
              <RequestRow
                key={item.request.id}
                item={item}
                busy={busyId === item.request.id}
                onCancel={mentor ? undefined : () => cancel(item.request.id)}
              />
            ))}
          </Group>
          <Group title="Рассмотренные" count={done.length}>
            {done.map((item) => (
              <RequestRow key={item.request.id} item={item} busy={false} />
            ))}
          </Group>
        </>
      )}
      {toast.node}
    </ListLayout>
  )
}
