import { useNavigate, useSearchParams } from 'react-router'
import { LandingWithModal } from '@/pages/landing/LandingWithModal'
import { ApiError, BackendUnavailable, register } from '@/shared/api/backend'
import { rememberSignup } from './pendingSignup'
import { RegisterForm, type RegisterValues } from './RegisterForm'

// Понятный текст ошибки регистрации
function registerError(error: unknown) {
  if (!(error instanceof ApiError)) return 'Не получилось зарегистрироваться. Попробуйте ещё раз'
  if (error.status === 409) return 'Аккаунт с такой почтой уже есть — войдите'
  if (error.status === 429) return 'Слишком много попыток. Подождите немного'
  if (error.fields.password) return 'Пароль не подходит: придумайте другой'
  if (error.fields.email) return 'Проверьте адрес почты'
  return 'Не получилось зарегистрироваться. Попробуйте ещё раз'
}

export function RegisterPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const role = searchParams.get('role') ?? 'student'

  const submit = async ({ email, password }: RegisterValues) => {
    try {
      const ticket = await register(email, password)
      rememberSignup({ email, password, verificationId: ticket.verificationId })
      navigate('/register/confirm', { state: { email, role, verificationId: ticket.verificationId } })
    } catch (error) {
      // Бэкенд недоступен — продолжаем демо-сценарий с кодом 123456
      if (error instanceof BackendUnavailable) return navigate('/register/confirm', { state: { email, role, demo: true } })
      return registerError(error)
    }
  }

  return <LandingWithModal>{(titleId) => <RegisterForm titleId={titleId} onSubmit={submit} />}</LandingWithModal>
}
