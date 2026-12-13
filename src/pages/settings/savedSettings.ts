// Настроек уведомлений на бэкенде пока нет — храним выбор на этом устройстве
import { getSession } from '@/shared/api/backend'

export type Saved = { topics: Record<string, boolean>; channels: Record<string, boolean> }
export const settingsKey = () => `kurator.settings.${getSession()?.account.id ?? 'demo'}`

export function loadSaved(): Saved | null {
  try {
    const raw = window.localStorage.getItem(settingsKey())
    return raw ? (JSON.parse(raw) as Saved) : null
  } catch {
    return null
  }
}

// Включена ли тема уведомлений; без сохранённого выбора — включена
export const topicOn = (topic: string) => loadSaved()?.topics[topic] !== false
