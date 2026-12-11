import { useNavigate } from 'react-router'
import { LandingWithModal } from '@/pages/landing/LandingWithModal'
import { ApiError, BackendUnavailable, homeFor, login } from '@/shared/api/backend'
import { LoginForm, type LoginValues } from './LoginForm'
import styles from './LoginPage.module.css'

function loginError(error: unknown) {
  if (error instanceof ApiError && (error.status === 400 || error.status === 401)) return 'Неверная почта или пароль'
  if (error instanceof ApiError && error.status === 403) return 'Почта не подтверждена'
  if (error instanceof ApiError && error.status === 429) return 'Слишком много попыток. Подождите немного'
  return 'Не получилось войти. Попробуйте ещё раз'
}

export function LoginPage() {
  const navigate = useNavigate()

  const submit = async ({ email, password }: LoginValues) => {
    try {
      const account = await login(email, password)
      navigate(homeFor(account))
    } catch (error) {
      // Бэкенд недоступен — демо: открываем экран менти
      if (error instanceof BackendUnavailable) return navigate('/student')
      return loginError(error)
    }
  }

  return (
    <LandingWithModal className={styles.dialog}>
      {(titleId) => <LoginForm titleId={titleId} onSubmit={submit} />}
    </LandingWithModal>
  )
}
