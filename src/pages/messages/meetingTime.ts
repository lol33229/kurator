import type { Meeting } from './ChatModals'

// Длительность из формы встречи в минутах
const MINUTES: Record<string, number> = { '30 мин': 30, '1 час': 60, '1,5 часа': 90 }

// Начало и конец встречи из полей формы (время этого компьютера)
export function meetingRange(meeting: Meeting) {
  const start = new Date(`${meeting.date}T${meeting.time}`)
  const end = new Date(start.getTime() + (MINUTES[meeting.duration] ?? 60) * 60 * 1000)
  return { start, end }
}
