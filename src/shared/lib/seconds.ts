// «через 1 секунду», «через 3 секунды», «через 30 секунд»
export function secondsLabel(seconds: number) {
  const lastTwo = seconds % 100
  const last = seconds % 10
  if (lastTwo >= 11 && lastTwo <= 14) return `${seconds} секунд`
  if (last === 1) return `${seconds} секунду`
  if (last >= 2 && last <= 4) return `${seconds} секунды`
  return `${seconds} секунд`
}

// Сколько секунд ждать до времени из ответа бэкенда
export const secondsUntil = (iso: string) => Math.max(0, Math.ceil((Date.parse(iso) - Date.now()) / 1000))
