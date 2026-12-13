import { useEffect } from 'react'
import { isStaffSession } from '@/pages/account/currentUser'
import { colorFor } from '@/pages/mentors/backendMentors'
import { listComplaints, setComplaintStatusRemote, type StoredComplaint } from '@/shared/api/support'
import { COMPLAINTS, type AdminUser, type Complaint, type ComplaintStatus } from '../adminData'
import { createStore } from '../createStore'

// Без доступа куратора — примеры; с доступом — жалобы из ML-сервиса
const store = createStore(COMPLAINTS)
const remote = createStore<Complaint[]>([])

export function useComplaints() {
  const local = store.use()
  const server = remote.use()
  return isStaffSession() ? server : local
}

const fromServer = (item: StoredComplaint): Complaint => ({
  id: item.id,
  number: item.number,
  userId: item.target_id,
  from: item.from_name,
  fromRole: item.from_role.toLowerCase(),
  reason: item.reason,
  comment: item.comment || 'Без комментария',
  date: new Date(item.created_at).toLocaleDateString('ru-RU'),
  status: item.status,
  target: { name: item.target_name, role: item.target_role, color: colorFor(item.target_id) },
})

const SYNC_MS = 15_000

// Подтягиваем жалобы, пока открыт раздел
export function useComplaintsSync() {
  const enabled = isStaffSession()
  useEffect(() => {
    if (!enabled) return
    let alive = true
    const load = () =>
      listComplaints()
        .then((list) => alive && remote.set(() => list.map(fromServer)))
        .catch(() => undefined)
    load()
    const timer = window.setInterval(load, SYNC_MS)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [enabled])
}

export async function setComplaintStatus(id: string, status: ComplaintStatus) {
  if (isStaffSession()) {
    const saved = fromServer(await setComplaintStatusRemote(id, status))
    remote.set((list) => list.map((item) => (item.id === id ? saved : item)))
    return
  }
  store.set((list) => list.map((complaint) => (complaint.id === id ? { ...complaint, status } : complaint)))
}

// На кого жалоба: пользователь из админки или собеседник с сайта
export function personOf(complaint: Complaint, users: AdminUser[]): AdminUser | undefined {
  const user = users.find((item) => item.id === complaint.userId)
  if (user || !complaint.target) return user
  const { name, role, color } = complaint.target
  return { id: complaint.userId, name, role, color, email: 'пользователь платформы', city: '', status: 'Активен', registered: '' }
}
