import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { LandingWithModal } from '@/pages/landing/LandingWithModal'
import { ApiError, BackendUnavailable, confirmRegistration, login, resendCode } from '@/shared/api/backend'
import formStyles from '@/shared/ui/AuthForm/AuthForm.module.css'
import styles from './ConfirmEmail.module.css'
import { takeSignup } from './pendingSignup'

const CODE_LENGTH = 6
const RESEND_DELAY = 30
// Без бэкенда (демо) верным считается этот код
const DEMO_CODE = '123456'

function confirmError(error: unknown) {
  if (error instanceof ApiError && error.status === 429) return 'Слишком много попыток. Подождите немного'
  if (error instanceof ApiError && (error.status === 404 || error.status === 410)) return 'Код устарел — запросите новый'
  if (error instanceof ApiError) return 'Неверный код'
  return 'Не получилось проверить код. Попробуйте ещё раз'
}

function secondsLabel(seconds: number) {
  const lastTwo = seconds % 100
  const last = seconds % 10
  if (lastTwo >= 11 && lastTwo <= 14) return `${seconds} секунд`
  if (last === 1) return `${seconds} секунду`
  if (last >= 2 && last <= 4) return `${seconds} секунды`
  return `${seconds} секунд`
}

export function ConfirmEmailPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const inputId = useId()
  const errorId = `${inputId}-error`
  const [code, setCode] = useState('')
  const [error, setError] = useState<string>()
  const [secondsLeft, setSecondsLeft] = useState(RESEND_DELAY)
  const [pending, setPending] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const role = location.state?.role
  // Нет id проверки — бэкенд был недоступен при регистрации, идёт демо
  const verificationId: string | undefined = location.state?.demo ? undefined : location.state?.verificationId

  useEffect(() => {
    if (secondsLeft === 0) return
    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000)
    return () => clearTimeout(timer)
  }, [secondsLeft])

  const resend = async () => {
    setSecondsLeft(RESEND_DELAY)
    setError(undefined)
    setCode('')
    inputRef.current?.focus()
    if (!verificationId) return
    try {
      await resendCode(verificationId)
    } catch (resendError) {
      if (!(resendError instanceof BackendUnavailable)) setError(confirmError(resendError))
    }
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (pending) return
    if (code.length < CODE_LENGTH) return setError('Введите код из письма')
    if (!verificationId) {
      if (code !== DEMO_CODE) return setError('Неверный код')
      return navigate('/onboarding', { state: { role } })
    }
    setPending(true)
    setError(undefined)
    try {
      await confirmRegistration(verificationId, code)
    } catch (confirmFailed) {
      setPending(false)
      return setError(confirmError(confirmFailed))
    }
    // Почта подтверждена — сразу входим тем же паролем и идём заполнять анкету
    const signup = takeSignup()
    try {
      if (signup) await login(signup.email, signup.password)
      navigate(signup ? '/onboarding' : '/login', { state: { role } })
    } catch {
      navigate('/login')
    }
  }

  return (
    <LandingWithModal className={[styles.dialog, error && styles.dialogWithError].filter(Boolean).join(' ')}>
      {(titleId) => (
        <>
          <h2 id={titleId} className={formStyles.title}>
            Регистрация
          </h2>
          <form className={formStyles.form} onSubmit={handleSubmit} noValidate>
            <div className={styles.codeField}>
              <label className={styles.label} htmlFor={inputId}>
                Код из письма
              </label>
              <input
                id={inputId}
                ref={inputRef}
                className={[styles.input, error && styles.inputInvalid].filter(Boolean).join(' ')}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={CODE_LENGTH}
                placeholder="******"
                autoFocus
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? errorId : undefined}
              />
              {error && (
                <p id={errorId} className={styles.error}>
                  {error}
                </p>
              )}
            </div>
            {secondsLeft > 0 ? (
              <p className={styles.timer} aria-live="polite">
                Запросить код повторно можно через <strong>{secondsLabel(secondsLeft)}</strong>
              </p>
            ) : (
              <button type="button" className={styles.resend} onClick={resend}>
                Отправить код еще раз
              </button>
            )}
            <button type="submit" className={formStyles.submit} disabled={pending}>
              {pending ? 'Проверяем…' : 'Подтвердить'}
            </button>
          </form>
        </>
      )}
    </LandingWithModal>
  )
}
