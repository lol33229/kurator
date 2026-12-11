// Данные регистрации между шагами «почта и пароль» и «код из письма».
// Пароль нужен только для входа сразу после подтверждения, поэтому живёт лишь в памяти страницы
type PendingSignup = { email: string; password: string; verificationId: string }

let pending: PendingSignup | null = null

export const rememberSignup = (signup: PendingSignup) => {
  pending = signup
}

export const takeSignup = () => {
  const value = pending
  pending = null
  return value
}

export const peekSignup = () => pending
