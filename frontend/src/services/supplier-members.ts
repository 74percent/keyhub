import {ref, watch} from 'vue'
import {supplierStore} from './suppliers'

export interface SupplierMember {
  id: string
  account: string
  displayName: string
  adminId: string
  channels: string
  calls: number
  pendingCalls: number
  settlementMethod: string
  settlementRate?: number | null
  paid: number
  createdAt: string
  updatedAt: string
  status: '正常' | '停用'
  lastMockPasswordResetAt: string
}
export interface MemberInput {
  account: string
  displayName: string
  adminId: string
  status: '正常' | '停用'
  channels?: string
  settlementMethod?: string
  settlementRate?: number | null
}

const storageKey = 'keyhub.vue.supplier-members.v1'
function seed(): SupplierMember[] {
  return [
    {id: 'M-1001', account: 'demo-member-a', displayName: '演示成员 A', adminId: '1', channels: 'VertexGemini', calls: 100, pendingCalls: 20, settlementMethod: '月结', settlementRate: 4, paid: 30, createdAt: '2026-07-01', updatedAt: '2026-07-01', status: '正常', lastMockPasswordResetAt: ''},
    {id: 'M-1002', account: 'demo-member-b', displayName: '演示成员 B', adminId: '2', channels: 'ClaudeSmall', calls: 40, pendingCalls: 0, settlementMethod: '预付款', settlementRate: 3, paid: 10, createdAt: '2026-07-01', updatedAt: '2026-07-01', status: '正常', lastMockPasswordResetAt: ''},
    {id: 'M-1003', account: 'demo-member-c', displayName: '演示成员 C', adminId: '1', channels: '', calls: 0, pendingCalls: 0, settlementMethod: '月结', settlementRate: null, paid: 0, createdAt: '2026-07-01', updatedAt: '2026-07-01', status: '停用', lastMockPasswordResetAt: ''},
  ]
}
function load(): SupplierMember[] {
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw !== null) {
      const parsed: unknown = JSON.parse(raw)
      if (Array.isArray(parsed) && parsed.every(m => m && typeof m === 'object' && typeof (m as SupplierMember).id === 'string')) return (parsed as SupplierMember[]).map(m => ({...m, settlementRate: typeof m.settlementRate === 'number' ? m.settlementRate : null}))
      throw Error('invalid member store')
    }
  } catch { /* keep seeded fixtures */ }
  return seed()
}
export const supplierMembers = ref<SupplierMember[]>(load())
watch(supplierMembers, rows => { try { localStorage.setItem(storageKey, JSON.stringify(rows)) } catch { /* in memory */ } }, {deep: true, flush: 'sync'})

export function supplierAdminOptions() {
  return supplierStore.value.suppliers.map(s => ({id: s.id, name: s.adminDisplayName}))
}
export function adminName(id: string) {
  return supplierStore.value.suppliers.find(s => s.id === id)?.adminDisplayName ?? '—'
}
export function validateMemberInput(input: MemberInput, editingId?: string) {
  const account = input.account.trim()
  if (!account) throw Error('请填写成员账号')
  if (supplierMembers.value.some(m => m.id !== editingId && m.account === account)) throw Error('成员账号已存在')
  if (!input.displayName.trim()) throw Error('请填写显示名')
  if (!supplierAdminOptions().some(a => a.id === input.adminId)) throw Error('请选择有效的所属管理员')
  if (!['正常', '停用'].includes(input.status)) throw Error('无效状态')
  if (input.settlementMethod !== undefined && !['月结', '预付款'].includes(input.settlementMethod)) throw Error('请选择有效的结算方式')
  if (input.settlementRate !== undefined && input.settlementRate !== null && (!Number.isFinite(input.settlementRate) || input.settlementRate < 0)) throw Error('结算点位应为不小于 0 的数字')
  return {...input, account, displayName: input.displayName.trim(), channels: (input.channels ?? '').trim(), settlementMethod: input.settlementMethod ?? '月结', settlementRate: input.settlementRate ?? null}
}
export function saveMember(input: MemberInput, editingId?: string) {
  const next = validateMemberInput(input, editingId)
  if (editingId) {
    const row = supplierMembers.value.find(m => m.id === editingId)
    if (!row) throw Error('成员不存在')
    Object.assign(row, next, {updatedAt: '2026-07-02'})
    return row
  }
  const max = Math.max(1000, ...supplierMembers.value.map(m => Number.parseInt(m.id.replace(/\D/g, ''), 10)).filter(Number.isFinite))
  const row: SupplierMember = {
    ...next, id: `M-${max + 1}`, channels: next.channels ?? '', calls: 0, pendingCalls: 0, settlementMethod: next.settlementMethod ?? '月结', paid: 0,
    createdAt: '2026-07-02', updatedAt: '2026-07-02', lastMockPasswordResetAt: '',
  }
  supplierMembers.value.push(row)
  return row
}
export function setMemberStatus(id: string, status: '正常' | '停用') {
  const row = supplierMembers.value.find(m => m.id === id)
  if (!row) throw Error('成员不存在')
  row.status = status
  row.updatedAt = '2026-07-02'
}
export function recordMockMemberPasswordReset(id: string) {
  const row = supplierMembers.value.find(m => m.id === id)
  if (!row) throw Error('成员不存在')
  row.lastMockPasswordResetAt = '2026-07-02T10:00'
}
