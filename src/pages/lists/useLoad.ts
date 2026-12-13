// Загрузка данных страницы: reload — перечитать после действия
import { useCallback, useEffect, useState } from 'react'

export type Loaded<T> = { data: T | null; failed: boolean; reload: () => void }

export function useLoad<T>(load: () => Promise<T>, enabled = true): Loaded<T> {
  const [state, setState] = useState<{ data: T | null; failed: boolean }>({ data: null, failed: false })
  const [version, setVersion] = useState(0)

  useEffect(() => {
    if (!enabled) return
    let alive = true
    load()
      .then((data) => alive && setState({ data, failed: false }))
      .catch(() => alive && setState((current) => ({ data: current.data, failed: true })))
    return () => {
      alive = false
    }
  }, [load, enabled, version])

  const reload = useCallback(() => setVersion((value) => value + 1), [])
  return { ...state, reload }
}
