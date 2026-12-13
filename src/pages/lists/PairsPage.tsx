// «Мои менти» у ментора и «История наставничества» у обоих
import { useCallback, useState } from 'react'
import { isPast } from '@/pages/account/myPairs'
import { Link } from 'react-router'
import { dateLabel, iAmMentor, loadPairs, PAIR_STATUS, type PairItem } from '@/pages/account/myPairs'
import { isActive, isLoggedIn, pairProgress } from '@/shared/api/mentoring'
import { EndPairDialog } from './EndPairDialog'
import { Badge, Group, ListLayout, ListState, PersonLine } from './ListLayout'
import { useToast } from './useToast'
import styles from './Lists.module.css'
import { useLoad } from './useLoad'

function PairRow({ item, onEnd }: { item: PairItem; onEnd: () => void }) {
  const { pair, other } = item
  const mentorSide = iAmMentor(pair)
  const active = isActive(pair)
  const progress = pairProgress(pair)
  const ended = pair.endedAt ?? pair.plannedEndsAt
  return (
    <li className={styles.item}>
      <PersonLine person={other} to={mentorSide ? `/mentor/mentees/${pair.id}` : undefined}>
        <p className={styles.meta}>
          {dateLabel(pair.startsAt, true)} — {dateLabel(ended, true)} · {pair.durationMonths} мес.
        </p>
        {active && (
          <div className={styles.progress} title={`Прошло ${progress}% срока`}>
            <span style={{ width: `${progress}%` }} />
          </div>
        )}
      </PersonLine>
      <div className={styles.side}>
        <Badge tone={active ? 'green' : pair.status === 'completed' ? 'gray' : 'red'}>{PAIR_STATUS[pair.status]}</Badge>
        {active && (
          <Link className={styles.button} to={mentorSide ? '/messages' : `/messages?mentor=${pair.mentorId}`}>
            Написать
          </Link>
        )}
        {active && (
          <button type="button" className={styles.ghost} onClick={onEnd}>
            Завершить
          </button>
        )}
      </div>
    </li>
  )
}

type MyPairsPageProps = { role: 'mentor' | 'mentee'; mode: 'mentees' | 'history' }

export function MyPairsPage({ role, mode }: MyPairsPageProps) {
  const loggedIn = isLoggedIn()
  const load = useCallback(() => loadPairs(), [])
  const { data, failed, reload } = useLoad(load, loggedIn)
  const toast = useToast()
  const [ending, setEnding] = useState<PairItem | null>(null)

  const items = data ?? []
  const active = items.filter((item) => isActive(item.pair))
  const ended = items.filter((item) => !isActive(item.pair))
  const mentees = mode === 'mentees'
  const mentor = role === 'mentor'
  const shown = mentees ? active : items

  return (
    <ListLayout
      title={mentees ? 'Мои менти' : 'История наставничества'}
      subtitle={
        mentees
          ? 'Менти, с которыми вы сейчас работаете'
          : mentor
            ? 'Все ваши пары с менти — текущие и завершённые'
            : 'Все ваши пары с наставниками — текущие и завершённые'
      }
    >
      {!loggedIn ? (
        <div className={styles.empty}>
          <Link to="/login">Войдите</Link>, чтобы увидеть пары
        </div>
      ) : (
        <>
          <ListState
            loading={!data && !failed}
            failed={failed && !data}
            empty={shown.length === 0}
            emptyText={
              mentor ? (
                <>
                  Пар пока нет — <Link to="/mentor/requests">посмотрите заявки</Link>
                </>
              ) : (
                <>
                  Пар пока нет — <Link to="/mentors">найдите наставника</Link>
                </>
              )
            }
          />
          <Group title="Сейчас" count={active.length}>
            {active.map((item) => (
              <PairRow key={item.pair.id} item={item} onEnd={() => setEnding(item)} />
            ))}
          </Group>
          {!mentees && (
            <Group title="Завершённые" count={ended.length}>
              {ended.map((item) => (
                <PairRow key={item.pair.id} item={item} onEnd={() => setEnding(item)} />
              ))}
            </Group>
          )}
        </>
      )}
      {ending && (
        <EndPairDialog
          pairId={ending.pair.id}
          name={ending.other.name}
          finished={isPast(ending.pair.plannedEndsAt)}
          onClose={() => setEnding(null)}
          onDone={(message) => {
            setEnding(null)
            toast.show(message)
            reload()
          }}
        />
      )}
      {toast.node}
    </ListLayout>
  )
}
