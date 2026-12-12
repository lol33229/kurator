import { useState } from 'react'

// Сохранение формы на сервер: защита от двойного нажатия и текст ошибки
export function useServerSave() {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  const run = async (save: () => Promise<void>) => {
    if (saving) return false
    setSaving(true)
    setError(undefined)
    try {
      await save()
      return true
    } catch (problem) {
      setError(problem instanceof Error && problem.message.startsWith('!') ? problem.message.slice(1) : 'Не получилось сохранить, попробуйте ещё раз')
      return false
    } finally {
      setSaving(false)
    }
  }
  return { saving, error, run, reset: () => setError(undefined) }
}

// Ошибка с понятным пользователю текстом (показывается как есть)
export const userError = (text: string) => new Error(`!${text}`)
