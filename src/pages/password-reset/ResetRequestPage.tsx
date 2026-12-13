import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { LandingWithModal } from '@/pages/landing/LandingWithModal'
import { ApiError, requestPasswordReset } from '@/shared/api/backend'
import { validateEmail } from '@/shared/lib/validation'
import formStyles from '@/shared/ui/AuthForm/AuthForm.module.css'
import { TextField } from '@/shared/ui/TextField/TextField'
import styles from './PasswordReset.module.css'

function requestError(error: unknown) {
  if (error instanceof ApiError && error.status === 429) return 'Слишком много попыток. Подождите немного'
  if (error instanceof ApiError && error.status === 400) return 'Проверьте email'
  return 'Не получилось отправить код. Попробуйте ещё раз'
}

// Шаг 1: почта, на которую придёт код
export function ResetRequestPage() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [pending, setPending] = useState(false)
  const [serverError, setServerError] = useState<string>()

  const error = (submitted ? validateEmail(email) : undefined) ?? serverError

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setSubmitted(true)
    setServerError(undefined)
    if (pending || validateEmail(email)) return
    setPending(true)
    try {
      const ticket = await requestPasswordReset(email.trim())
      navigate('/password-reset/new', { state: { email: email.trim(), ticket } })
    } catch (failed) {
      setServerError(requestError(failed))
      setPending(false)
    }
  }

  return (
    <LandingWithModal className={styles.requestDialog}>
      {(titleId) => (
        <>
          <h2 id={titleId} className={formStyles.title}>
            Восстановление пароля
          </h2>
          <form className={formStyles.form} onSubmit={handleSubmit} noValidate>
            <TextField
              className={formStyles.field}
              label="Введите Ваш Email"
              type="email"
              autoComplete="email"
              placeholder="example@gmail.com"
              required
              autoFocus
              value={email}
              onChange={(event) => {
                setEmail(event.target.value)
                setServerError(undefined)
              }}
              error={error}
            />
            <button type="submit" className={formStyles.submit} disabled={pending}>
              {pending ? 'Отправляем код…' : 'Восстановить'}
            </button>
          </form>
        </>
      )}
    </LandingWithModal>
  )
}
