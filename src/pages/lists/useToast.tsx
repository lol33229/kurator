// Всплывающее сообщение после действия
import { useCallback, useState } from 'react'
import { Toast } from '@/shared/ui/Toast/Toast'

export function useToast() {
  const [toast, setToast] = useState<string | null>(null)
  const hide = useCallback(() => setToast(null), [])
  const node = toast ? <Toast message={toast} onHide={hide} /> : null
  return { show: setToast, node }
}
