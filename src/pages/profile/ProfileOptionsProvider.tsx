import { useEffect, useState, type ReactNode } from 'react'
import { LOCAL_OPTIONS, ProfileOptionsContext, loadProfileOptions, type ProfileOptions } from './profileOptions'

// Оборачивает страницу профиля; backend = false — локальные списки
export function ProfileOptionsProvider({ backend, children }: { backend: boolean; children: ReactNode }) {
  const [options, setOptions] = useState<ProfileOptions | null>(backend ? null : LOCAL_OPTIONS)
  useEffect(() => {
    if (!backend) return
    let alive = true
    loadProfileOptions()
      .then((value) => alive && setOptions(value))
      .catch(() => alive && setOptions(LOCAL_OPTIONS))
    return () => {
      alive = false
    }
  }, [backend])
  // Пока справочники грузятся, формы не показываем — иначе выбор уйдёт не в те значения
  if (!options) return null
  return <ProfileOptionsContext.Provider value={options}>{children}</ProfileOptionsContext.Provider>
}
