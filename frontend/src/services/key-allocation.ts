// Offline allocation ledger. IDs refer only to synthetic inventory and customers.
import { ref } from 'vue'

export const customers = [
  { id: 'demo-a', name: '演示客户 A' },
  { id: 'demo-b', name: '演示客户 B' },
] as const
export type AssignmentStatus = '待交付' | '待核对' | '已交付' | '失败' | '已取消' | '本地删除' | '远端删除'
export interface Assignment { keyId: string; customerId: string; status: AssignmentStatus }
const assignmentStatuses: AssignmentStatus[] = ['待交付', '待核对', '已交付', '失败', '已取消', '本地删除', '远端删除']
const storageKey = 'keyhub.vue.inventory.assignments.v1'
function isAssignment(value: unknown): value is Assignment {
  if (!value || typeof value !== 'object') return false
  const e = value as Partial<Assignment>
  return typeof e.keyId === 'string' && customers.some(c => c.id === e.customerId) &&
    assignmentStatuses.includes(e.status as AssignmentStatus)
}
function readLedger(): Assignment[] {
  const raw = localStorage.getItem(storageKey)
  if (raw === null) return []
  try {
    const entries: unknown = JSON.parse(raw)
    if (Array.isArray(entries) && entries.every(isAssignment)) return entries
  } catch { /* An unreadable existing ledger must never be replaced with an empty one. */ }
  throw Error('本地分配账本无法读取，未写入新分配。请先检查或恢复原账本。')
}
function load(): Assignment[] {
  try { return readLedger() } catch { return [] }
}
export const assignments = ref<Assignment[]>(load())
export function allocateSelection(ids: string[], customerId: string, inventory: ReadonlySet<string>) {
  if (!ids.length || ids.some(id => !inventory.has(id)) || !customers.some(c => c.id === customerId)) throw Error('请选择有效的库存和客户')
  // This dialog creates one mock instance per key per confirmation, not a remote delivery.
  const additions = [...new Set(ids)].map(keyId => ({keyId, customerId, status: '待交付' as const}))
  // Re-read before appending: another page may have saved since this page opened.
  const next = [...readLedger(), ...additions]
  localStorage.setItem(storageKey, JSON.stringify(next))
  assignments.value = next
}

/** Update one local assignment's status (used by the customer-key delivery mock). */
export function updateAssignmentStatus(keyId: string, customerId: string, status: AssignmentStatus) {
  if (!assignmentStatuses.includes(status)) throw Error('无效的分配状态')
  const next = readLedger()
  const entry = next.find(a => a.keyId === keyId && a.customerId === customerId)
  if (!entry) throw Error('本地分配记录不存在')
  entry.status = status
  localStorage.setItem(storageKey, JSON.stringify(next))
  assignments.value = next
}
