import {ref, watch} from 'vue'

export interface Purchaser { id: string; name: string }
export interface Supplier {
  id: string
  name: string
  purchaserId: string
  members: number
  channels: string
  batchesText: string
  calls: number
  pendingCalls: number
  settlementMethod: string
  settlementRate: number | null
  paid: number
  createdAt: string
  updatedAt: string
  status: '正常' | '停用'
  adminAccount: string
  adminDisplayName: string
  uploadCheck: boolean
  lastMockPasswordResetAt: string
}
export interface SupplierStore { purchasers: Purchaser[]; suppliers: Supplier[] }
export interface SupplierInput {
  name: string
  purchaserId: string
  adminAccount: string
  adminDisplayName: string
  uploadCheck: boolean
}

function seed(): SupplierStore {
  const purchasers: Purchaser[] = [{id: 'p-a', name: '演示采购 A'}, {id: 'p-b', name: '演示采购 B'}]
  const suppliers: Supplier[] = [
    {id: '1', name: '演示供应商甲', purchaserId: 'p-a', members: 2, channels: 'VertexGemini、ClaudeSmall', batchesText: 'B-001', calls: 1200, pendingCalls: 200, settlementMethod: '月结', settlementRate: 4, paid: 300, createdAt: '2026-07-01', updatedAt: '2026-07-01', status: '正常', adminAccount: 'demo-supplier-a', adminDisplayName: '演示管理员 A', uploadCheck: true, lastMockPasswordResetAt: ''},
    {id: '2', name: '演示供应商乙', purchaserId: 'p-b', members: 1, channels: 'AiStudio', batchesText: 'B-002', calls: 800, pendingCalls: 100, settlementMethod: '预付款', settlementRate: 3, paid: 120, createdAt: '2026-07-01', updatedAt: '2026-07-01', status: '正常', adminAccount: 'demo-supplier-b', adminDisplayName: '演示管理员 B', uploadCheck: false, lastMockPasswordResetAt: ''},
    {id: '3', name: '演示供应商丙', purchaserId: 'p-a', members: 1, channels: 'OpenRouter', batchesText: '', calls: 400, pendingCalls: 50, settlementMethod: '月结', settlementRate: 5, paid: 80, createdAt: '2026-07-01', updatedAt: '2026-07-01', status: '正常', adminAccount: 'demo-supplier-c', adminDisplayName: '演示管理员 C', uploadCheck: true, lastMockPasswordResetAt: ''},
    {id: '4', name: '演示供应商丁', purchaserId: 'p-b', members: 0, channels: 'DigitalOcean', batchesText: '', calls: 250, pendingCalls: 0, settlementMethod: '月结', settlementRate: null, paid: 0, createdAt: '2026-07-01', updatedAt: '2026-07-01', status: '正常', adminAccount: 'demo-supplier-d', adminDisplayName: '演示管理员 D', uploadCheck: false, lastMockPasswordResetAt: ''},
    {id: '5', name: '演示供应商戊', purchaserId: 'p-a', members: 0, channels: '', batchesText: '', calls: 0, pendingCalls: 0, settlementMethod: '预付款', settlementRate: null, paid: 0, createdAt: '2026-07-01', updatedAt: '2026-07-01', status: '正常', adminAccount: 'demo-supplier-e', adminDisplayName: '演示管理员 E', uploadCheck: true, lastMockPasswordResetAt: ''},
    {id: '6', name: '演示供应商己', purchaserId: 'p-b', members: 0, channels: '', batchesText: '', calls: 0, pendingCalls: 0, settlementMethod: '月结', settlementRate: null, paid: 0, createdAt: '2026-07-01', updatedAt: '2026-07-01', status: '停用', adminAccount: 'demo-supplier-f', adminDisplayName: '演示管理员 F', uploadCheck: false, lastMockPasswordResetAt: ''},
  ]
  return {purchasers, suppliers}
}

const storageKey = 'keyhub.vue.suppliers.v1'
function load(): SupplierStore {
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw !== null) {
      const parsed: unknown = JSON.parse(raw)
      const store = parsed as Partial<SupplierStore>
      if (store && Array.isArray(store.purchasers) && Array.isArray(store.suppliers)) return store as SupplierStore
      throw Error('invalid suppliers store')
    }
  } catch { /* keep seeded fixtures */ }
  return seed()
}
export const supplierStore = ref<SupplierStore>(load())
watch(supplierStore, store => { try { localStorage.setItem(storageKey, JSON.stringify(store)) } catch { /* in memory */ } }, {deep: true, flush: 'sync'})

export function purchaserName(id: string) {
  return supplierStore.value.purchasers.find(p => p.id === id)?.name ?? '—'
}
export function validateSupplierInput(input: SupplierInput, editingId?: string) {
  const name = input.name.trim()
  if (!name) throw Error('请填写供应商名称')
  if (supplierStore.value.suppliers.some(s => s.id !== editingId && s.name === name)) throw Error('供应商名称已存在')
  if (!supplierStore.value.purchasers.some(p => p.id === input.purchaserId)) throw Error('请选择有效的所属采购员')
  if (!input.adminAccount.trim()) throw Error('请填写管理员账号')
  if (!input.adminDisplayName.trim()) throw Error('请填写显示名')
  if (supplierStore.value.suppliers.some(s => s.id !== editingId && s.adminAccount === input.adminAccount.trim())) throw Error('管理员账号已存在')
  return {...input, name, adminAccount: input.adminAccount.trim(), adminDisplayName: input.adminDisplayName.trim()}
}
export function saveSupplier(input: SupplierInput, editingId?: string) {
  const next = validateSupplierInput(input, editingId)
  if (editingId) {
    const row = supplierStore.value.suppliers.find(s => s.id === editingId)
    if (!row) throw Error('供应商不存在')
    Object.assign(row, next, {updatedAt: '2026-07-02'})
    return row
  }
  const max = Math.max(0, ...supplierStore.value.suppliers.map(s => Number.parseInt(s.id, 10)).filter(Number.isFinite))
  const row: Supplier = {
    ...next, id: String(max + 1), members: 0, channels: '', batchesText: '', calls: 0, pendingCalls: 0,
    settlementMethod: '月结', settlementRate: null, paid: 0, createdAt: '2026-07-02', updatedAt: '2026-07-02',
    status: '正常', lastMockPasswordResetAt: '',
  }
  supplierStore.value.suppliers.push(row)
  return row
}
export function deleteSupplier(id: string) {
  const row = supplierStore.value.suppliers.find(s => s.id === id)
  if (!row) throw Error('供应商不存在')
  supplierStore.value.suppliers = supplierStore.value.suppliers.filter(s => s.id !== id)
}
export function recordMockSupplierPasswordReset(id: string) {
  const row = supplierStore.value.suppliers.find(s => s.id === id)
  if (!row) throw Error('供应商不存在')
  row.lastMockPasswordResetAt = '2026-07-02T10:00'
}
export function updateSupplierSettlement(id: string, method: string, rate: number | null) {
  const row = supplierStore.value.suppliers.find(s => s.id === id)
  if (!row) throw Error('供应商不存在')
  if (!['预付款', '月结'].includes(method)) throw Error('请选择有效的结算方式')
  if (rate !== null && (!Number.isFinite(rate) || rate < 0)) throw Error('采购点位应为不小于 0 的数字')
  row.settlementMethod = method
  row.settlementRate = rate
  row.updatedAt = '2026-07-02'
}
