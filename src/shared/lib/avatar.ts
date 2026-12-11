// Аватарка: фото из бэкенда или кружок с инициалами, если фото нет

const COLORS = ['#7c6cf2', '#e07a5f', '#3d9970', '#f2a541', '#4a90d9', '#c0587e', '#2bb3a6', '#8a6d3b']

export function initialsAvatar(name: string) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join('')
  const color = COLORS[[...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % COLORS.length]
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="${color}"/><text x="50" y="50" dy=".35em" text-anchor="middle" font-family="sans-serif" font-size="40" fill="#fff">${initials}</text></svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

export const avatarFor = (name: string, photoUrl?: string | null) => photoUrl || initialsAvatar(name)
