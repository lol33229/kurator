// Завершение пары: по сроку или досрочно с причиной
import { useId, useState } from 'react'
import chatStyles from '@/pages/messages/ChatModals.module.css'
import { ChatDialog } from '@/pages/messages/ChatModals'
import { completeMentorship, terminateMentorship, type EndReason } from '@/shared/api/mentoring'
import styles from './Lists.module.css'

const REASONS: { value: EndReason; label: string }[] = [
  { value: 'goals_changed', label: 'Изменились цели' },
  { value: 'unsatisfactory', label: 'Наставничество не подошло' },
  { value: 'other', label: 'Другое' },
]

type EndPairDialogProps = {
  pairId: string
  name: string
  // Срок пары уже вышел — можно завершить обычным образом
  finished: boolean
  onDone: (message: string) => void
  onClose: () => void
}

export function EndPairDialog({ pairId, name, finished, onDone, onClose }: EndPairDialogProps) {
  const id = useId()
  const [early, setEarly] = useState(!finished)
  const [reasonCode, setReasonCode] = useState<EndReason>('goals_changed')
  const [reason, setReason] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = () => {
    setPending(true)
    setError(null)
    const action = early ? terminateMentorship(pairId, reasonCode, reason.trim()) : completeMentorship(pairId, reason.trim())
    action
      .then(() => onDone(early ? 'Наставничество завершено досрочно' : 'Наставничество завершено'))
      .catch(() => {
        setPending(false)
        setError('Не получилось завершить. Попробуйте ещё раз')
      })
  }

  return (
    <ChatDialog
      title="Завершить наставничество"
      subtitle={`${name}: пара закроется, переписка сохранится.`}
      submitLabel={pending ? 'Завершаем…' : 'Завершить'}
      canSubmit={!pending && (!early || reasonCode !== 'other' || reason.trim() !== '')}
      onSubmit={submit}
      onClose={onClose}
    >
      <fieldset className={styles.choices}>
        <legend className={chatStyles.label}>Как завершаем</legend>
        <label>
          <input type="radio" name={`${id}-mode`} checked={!early} onChange={() => setEarly(false)} /> Цели достигнуты, срок вышел
        </label>
        <label>
          <input type="radio" name={`${id}-mode`} checked={early} onChange={() => setEarly(true)} /> Досрочно
        </label>
      </fieldset>
      {early && (
        <fieldset className={styles.choices}>
          <legend className={chatStyles.label}>Причина</legend>
          {REASONS.map((item) => (
            <label key={item.value}>
              <input
                type="radio"
                name={`${id}-reason`}
                checked={reasonCode === item.value}
                onChange={() => setReasonCode(item.value)}
              />{' '}
              {item.label}
            </label>
          ))}
        </fieldset>
      )}
      <label className={chatStyles.label} htmlFor={`${id}-comment`}>
        Комментарий{early && reasonCode === 'other' ? '' : ' (необязательно)'}
      </label>
      <textarea
        id={`${id}-comment`}
        className={chatStyles.input}
        rows={3}
        maxLength={4000}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
      />
      {error && <p className={styles.error}>{error}</p>}
    </ChatDialog>
  )
}
