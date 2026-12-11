// Справочники бэкенда для анкет: города, навыки, форматы и т. д.
import { useEffect, useState } from 'react'
import type { DropdownOption } from '@/shared/ui/Dropdown/Dropdown'
import { api, getSession } from './backend'

type Lookup = { id: string; name: string }
type Page = { items: Lookup[]; nextCursor: string | null }

const cache = new Map<string, Promise<Lookup[]>>()
// id → название и название → id по каждому справочнику
const nameById = new Map<string, string>()
const idByName = new Map<string, Map<string, string>>()

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const isBackendId = (value: string) => UUID.test(value)

async function fetchAll(kind: string): Promise<Lookup[]> {
  const items: Lookup[] = []
  let cursor: string | null = null
  // Справочники небольшие; ограничиваем число страниц на всякий случай
  for (let page = 0; page < 20; page++) {
    const query = `?limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`
    const data: Page = await api<Page>(`/catalogs/${kind}${query}`)
    items.push(...data.items)
    if (!data.nextCursor) break
    cursor = data.nextCursor
  }
  const byName = new Map<string, string>()
  for (const item of items) {
    nameById.set(item.id, item.name)
    byName.set(item.name.toLowerCase(), item.id)
  }
  idByName.set(kind, byName)
  return items
}

export function loadCatalog(kind: string) {
  let promise = cache.get(kind)
  if (!promise) {
    promise = fetchAll(kind)
    // Ошибку не кэшируем — в следующий раз попробуем снова
    promise.catch(() => cache.delete(kind))
    cache.set(kind, promise)
  }
  return promise
}

// Название по id из уже загруженных справочников; для локальных значений — само значение
export const catalogName = (value: string) => nameById.get(value) ?? value

// id по названию (город, введённый вручную)
export const catalogId = (kind: string, name: string) => idByName.get(kind)?.get(name.trim().toLowerCase())

// Варианты для выпадающего списка: из бэкенда, если пользователь вошёл, иначе локальные
export function useCatalogOptions(kind: string, fallback: DropdownOption[]) {
  const [options, setOptions] = useState(fallback)
  useEffect(() => {
    if (!getSession()) return
    let alive = true
    loadCatalog(kind)
      .then((items) => alive && items.length > 0 && setOptions(items.map((item) => ({ value: item.id, label: item.name }))))
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [kind])
  return options
}
