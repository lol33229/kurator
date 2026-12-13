// События: встречи пар — создать, перенести, отменить, отметить итог
import { useState } from 'react'
import { Link } from 'react-router'
import { dateLabel, isPast, loadMeetings, loadPairs, timeLabel, type MeetingItem, type PairItem } from '@/pages/account/myPairs'
import chatStyles from '@/pages/messages/ChatModals.module.css'
import { ChatDialog, MeetingModal, type Meeting } from '@/pages/messages/ChatModals'
import { meetingRange } from '@/pages/messages/meetingTime'
import {
  cancelMeeting,
  createMeeting,
  getFreeSlots,
  isActive,
  isLoggedIn,
  rescheduleMeeting,
  setMeetingOutcome,
  type MeetingStatus,
} from '@/shared/api/mentoring'
import { Badge, Group, ListLayout, ListState, PersonLine } from './ListLayout'
import { useToast } from './useToast'
import styles from './Lists.module.css'
import { useLoad } from './useLoad'

const DAY = 24 * 60 * 60 * 1000

const STATUS: Record<MeetingStatus, { label: string; tone: 'green' | 'gray' | 'yellow' | 'red' }> = {
  scheduled: { label: 'Запланирована', tone: 'yellow' },
  completed: { label: 'Состоялась', tone: 'green' },
  missed: { label: 'Не состоялась', tone: 'red' },
  cancelled: { label: 'Отменена', tone: 'gray' },
}

// Общие свободные окна пары на две недели вперёд
const freeSlots = (pairId: string) => getFreeSlots(pairId, new Date(), new Date(Date.now() + 14 * DAY))

type Data = { pairs: PairItem[]; meetings: MeetingItem[] }

async function loadData(): Promise<Data> {
  const pairs = await loadPairs()
  const now = Date.now()
  // Бэкенд отдаёт календарь не больше чем за 90 дней
  const meetings = await loadMeetings(new Date(now - 30 * DAY), new Date(now + 60 * DAY), pairs)
  return { pairs, meetings }
}

type RowProps = {
  item: MeetingItem
  busy: boolean
  onReschedule: () => void
  onCancel: () => void
  onOutcome: (status: 'completed' | 'missed') => void
}

function MeetingRow({ item, busy, onReschedule, onCancel, onOutcome }: RowProps) {
  const { meeting, other } = item
  const status = STATUS[meeting.status]
  const scheduled = meeting.status === 'scheduled'
  const over = isPast(meeting.endsAt)
  const when = `${dateLabel(meeting.startsAt)}, ${timeLabel(meeting.startsAt)}–${timeLabel(meeting.endsAt)}`
  const title = meeting.title || 'Встреча'
  return (
    <li className={styles.item}>
      {other ? (
        <PersonLine person={other}>
          <p className={styles.meta}>
            {title} · {when}
          </p>
        </PersonLine>
      ) : (
        <div>
          <p className={styles.name}>{title}</p>
          <p className={styles.meta}>{when}</p>
        </div>
      )}
      <div className={styles.side}>
        <Badge tone={status.tone}>{scheduled && over ? 'Ждёт итога' : status.label}</Badge>
        {scheduled && !over && (
          <>
            <button type="button" className={styles.button} disabled={busy} onClick={onReschedule}>
              Перенести
            </button>
            <button type="button" className={styles.ghost} disabled={busy} onClick={onCancel}>
              Отменить
            </button>
          </>
        )}
        {scheduled && over && (
          <>
            <button type="button" className={styles.button} disabled={busy} onClick={() => onOutcome('completed')}>
              Состоялась
            </button>
            <button type="button" className={styles.ghost} disabled={busy} onClick={() => onOutcome('missed')}>
              Не состоялась
            </button>
          </>
        )}
      </div>
    </li>
  )
}

// Выбор пары, если их несколько
function PairPicker({ pairs, onPick, onClose }: { pairs: PairItem[]; onPick: (pair: PairItem) => void; onClose: () => void }) {
  const [id, setId] = useState(pairs[0]?.pair.id ?? '')
  const picked = pairs.find((item) => item.pair.id === id)
  return (
    <ChatDialog
      title="Создать встречу"
      subtitle="С кем встречаемся?"
      submitLabel="Дальше"
      canSubmit={Boolean(picked)}
      onSubmit={() => picked && onPick(picked)}
      onClose={onClose}
    >
      <label className={chatStyles.label} htmlFor="pair-picker">
        Пара
      </label>
      <select id="pair-picker" className={chatStyles.input} value={id} onChange={(event) => setId(event.target.value)}>
        {pairs.map((item) => (
          <option key={item.pair.id} value={item.pair.id}>
            {item.other.name}
          </option>
        ))}
      </select>
    </ChatDialog>
  )
}

export function EventsPage() {
  const loggedIn = isLoggedIn()
  const { data, failed, reload } = useLoad(loadData, loggedIn)
  const toast = useToast()
  const [busyId, setBusyId] = useState<string | null>(null)
  const [picking, setPicking] = useState(false)
  const [creating, setCreating] = useState<PairItem | null>(null)
  const [moving, setMoving] = useState<MeetingItem | null>(null)

  const activePairs = (data?.pairs ?? []).filter((item) => isActive(item.pair))
  const meetings = data?.meetings ?? []
  const upcoming = meetings.filter((item) => item.meeting.status === 'scheduled' && !isPast(item.meeting.endsAt))
  const waiting = meetings.filter((item) => item.meeting.status === 'scheduled' && isPast(item.meeting.endsAt))
  const past = meetings.filter((item) => item.meeting.status !== 'scheduled').reverse()

  // Действие над встречей: блокируем кнопки, потом перечитываем список
  const run = (id: string, action: Promise<unknown>, done: string) => {
    setBusyId(id)
    action
      .then(() => {
        toast.show(done)
        reload()
      })
      .catch(() => toast.show('Не получилось. Попробуйте ещё раз'))
      .finally(() => setBusyId(null))
  }

  const startCreate = () => {
    if (activePairs.length === 1) setCreating(activePairs[0])
    else setPicking(true)
  }

  const create = (pair: PairItem, form: Meeting) => {
    setCreating(null)
    const { start, end } = meetingRange(form)
    run(pair.pair.id, createMeeting(pair.pair.id, start, end, form.format), 'Встреча назначена')
  }

  const move = (item: MeetingItem, form: Meeting) => {
    setMoving(null)
    const { start, end } = meetingRange(form)
    run(item.meeting.entityId, rescheduleMeeting(item.meeting.entityId, start, end), 'Встреча перенесена')
  }

  const cancel = (item: MeetingItem) => {
    const reason = window.prompt('Отменить встречу? Можно указать причину — собеседник её увидит.', '')
    if (reason === null) return
    run(item.meeting.entityId, cancelMeeting(item.meeting.entityId, reason.trim()), 'Встреча отменена')
  }

  const rowProps = (item: MeetingItem) => ({
    item,
    busy: busyId === item.meeting.entityId,
    onReschedule: () => setMoving(item),
    onCancel: () => cancel(item),
    onOutcome: (status: 'completed' | 'missed') =>
      run(item.meeting.entityId, setMeetingOutcome(item.meeting.entityId, status), status === 'completed' ? 'Отметили: встреча состоялась' : 'Отметили: встреча не состоялась'),
  })

  return (
    <ListLayout
      title="События"
      subtitle="Встречи с вашими парами за последний месяц и на два месяца вперёд"
      action={
        activePairs.length > 0 && (
          <button type="button" className={styles.button} onClick={startCreate}>
            Создать встречу
          </button>
        )
      }
    >
      {!loggedIn ? (
        <div className={styles.empty}>
          <Link to="/login">Войдите</Link>, чтобы увидеть встречи
        </div>
      ) : (
        <>
          <ListState
            loading={!data && !failed}
            failed={failed && !data}
            empty={meetings.length === 0}
            emptyText={activePairs.length > 0 ? 'Встреч пока нет — создайте первую' : 'Встречи появятся, когда у вас будет пара'}
          />
          <Group title="Ждут итога" count={waiting.length}>
            {waiting.map((item) => (
              <MeetingRow key={item.meeting.entityId} {...rowProps(item)} />
            ))}
          </Group>
          <Group title="Предстоящие" count={upcoming.length}>
            {upcoming.map((item) => (
              <MeetingRow key={item.meeting.entityId} {...rowProps(item)} />
            ))}
          </Group>
          <Group title="Прошедшие и отменённые" count={past.length}>
            {past.map((item) => (
              <MeetingRow key={item.meeting.entityId} {...rowProps(item)} />
            ))}
          </Group>
        </>
      )}
      {picking && (
        <PairPicker
          pairs={activePairs}
          onClose={() => setPicking(false)}
          onPick={(pair) => {
            setPicking(false)
            setCreating(pair)
          }}
        />
      )}
      {creating && (
        <MeetingModal
          recipient={creating.other.name}
          chatId={creating.pair.id}
          loadSlots={freeSlots}
          onSubmit={(form) => create(creating, form)}
          onClose={() => setCreating(null)}
        />
      )}
      {moving && (
        <MeetingModal
          reschedule
          recipient={moving.other?.name ?? 'собеседник'}
          chatId={moving.meeting.mentorshipId}
          loadSlots={freeSlots}
          onSubmit={(form) => move(moving, form)}
          onClose={() => setMoving(null)}
        />
      )}
      {toast.node}
    </ListLayout>
  )
}
