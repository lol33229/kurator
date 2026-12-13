import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { LandingWithModal } from '@/pages/landing/LandingWithModal'
import codeStyles from '@/pages/register/ConfirmEmail.module.css'
import { ApiError, confirmPasswordReset, resendPasswordReset, type VerificationTicket } from '@/shared/api/backend'
import { secondsLabel, secondsUntil } from '@/shared/lib/seconds'
import { validatePasswordPair } from '@/shared/lib/validation'
import formStyles from '@/shared/ui/AuthForm/AuthForm.module.css'
import { TextField } from '@/shared/ui/TextField/TextField'
import styles from './PasswordReset.module.css'

const CODE_LENGTH = 6
const MESSAGES = { emptyPassword: 'Введите новый пароль', emptyRepeat: 'Подтвердите пароль' }

type ResetState = { email: string; ticket: VerificationTicket }

function confirmError(error: unknown) {
  if (error instanceof ApiError && error.status === 429) return 'Слишком много попыток. Подождите немного'
  if (error instanceof ApiError && (error.status === 404 || error.status === 410)) return 'Код устарел — запросите новый'
  if (error instanceof ApiError && error.status === 400) return 'Неверный код'
  return 'Не получилось сменить пароль. Попробуйте ещё раз'
}

// Шаг 2: код из письма и новый пароль. Без кода (открыли напрямую) — обратно к шагу 1
export function NewPasswordPage() {
  const state = useLocation().state as ResetState | null
  if (!state?.ticket) return <Navigate to="/password-reset" replace />
  return <NewPasswordForm email={state.email} initialTicket={state.ticket} />
}

function NewPasswordForm({ email, initialTicket }: { email: string; initialTicket: VerificationTicket }) {
  const navigate = useNavigate()
  const [ticket, setTicket] = useState(initialTicket)
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [passwordRepeat, setPasswordRepeat] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [pending, setPending] = useState(false)
  const [serverError, setServerError] = useState<string>()
  const [secondsLeft, setSecondsLeft] = useState(() => secondsUntil(initialTicket.resendAvailableAt))

  useEffect(() => {
    if (secondsLeft === 0) return
    const timer = setTimeout(() => setSecondsLeft((seconds) => seconds - 1), 1000)
    return () => clearTimeout(timer)
  }, [secondsLeft])

  const errors = submitted ? validatePasswordPair(password, passwordRepeat, MESSAGES) : {}
  const codeError = (submitted && code.length < CODE_LENGTH ? 'Введите код из письма' : undefined) ?? serverError

  const resend = async () => {
    setServerError(undefined)
    setCode('')
    try {
      const next = await resendPasswordReset(ticket.verificationId)
      setTicket(next)
      setSecondsLeft(secondsUntil(next.resendAvailableAt))
    } catch (failed) {
      setServerError(confirmError(failed))
    }
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setSubmitted(true)
    setServerError(undefined)
    const invalid = code.length < CODE_LENGTH || Object.keys(validatePasswordPair(password, passwordRepeat, MESSAGES)).length > 0
    if (pending || invalid) return
    setPending(true)
    try {
      await confirmPasswordReset(ticket.verificationId, code, password)
      navigate('/login', { state: { email, passwordReset: true } })
    } catch (failed) {
      setServerError(confirmError(failed))
      setPending(false)
    }
  }

  return (
    <LandingWithModal className={styles.newPasswordDialog}>
      {(titleId) => (
        <>
          <h2 id={titleId} className={formStyles.title}>
            Новый пароль
          </h2>
          <p className={styles.hint}>
            Мы отправили код на <b>{email}</b>
          </p>
          <form className={formStyles.form} onSubmit={handleSubmit} noValidate>
            <TextField
              className={formStyles.field}
              label="Код из письма"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={CODE_LENGTH}
              placeholder="******"
              required
              autoFocus
              value={code}
              onChange={(event) => {
                setCode(event.target.value.replace(/\D/g, ''))
                setServerError(undefined)
              }}
              error={codeError}
            />
            {secondsLeft > 0 ? (
              <p className={codeStyles.timer} aria-live="polite">
                Запросить код повторно можно через <strong>{secondsLabel(secondsLeft)}</strong>
              </p>
            ) : (
              <button type="button" className={codeStyles.resend} onClick={resend}>
                Отправить код еще раз
              </button>
            )}
            <TextField
              className={formStyles.field}
              label="Новый пароль"
              type="password"
              autoComplete="new-password"
              placeholder="Не менее 12 символов"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              error={errors.password}
            />
            <TextField
              className={formStyles.field}
              label="Подтвердите пароль"
              type="password"
              autoComplete="new-password"
              placeholder="Повторите пароль"
              required
              value={passwordRepeat}
              onChange={(event) => setPasswordRepeat(event.target.value)}
              error={errors.passwordRepeat}
            />
            <button type="submit" className={formStyles.submit} disabled={pending}>
              {pending ? 'Сохраняем…' : 'Сохранить'}
            </button>
          </form>
        </>
      )}
    </LandingWithModal>
  )
}
