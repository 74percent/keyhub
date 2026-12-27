import {ref, watch} from 'vue'
import {usageLogs, type UsageLog} from './usage-logs'
import {customerStore, salesName} from './customers'
import {supplierStore, purchaserName} from './suppliers'

export type SettlementDimension = 'customer' | 'supplier' | 'member'
export type SettlementStatus = '草稿' | '待结算' | '已结算' | '已关账' | '已冲正'
export interface SettlementPayment { at: string; amount: number; note: string }
export interface SettlementAllocation { logId: string; quantity: number }
export interface SettlementRecord {
  id: string
  dimension: SettlementDimension
  partyName: string
  method: string
  details: string
  deltaUsage: number
  amount: number
  paid: number
  payments: SettlementPayment[]
  currency: 'RMB' | 'USD'
  status: SettlementStatus
  note: string
  ownerName: string
  operator: string
  settledAt: string
  period: string
  closedAt?: string
  allocations?: SettlementAllocation[]
  originalBillId?: string
  originalPeriod?: string
  adjustmentType?: '补记' | '冲减'
}
interface SettlementStore { customer: SettlementRecord[]; supplier: SettlementRecord[]; member: SettlementRecord[] }

function seed(): SettlementStore {
  return {
    customer: [
      {id: 'SET-C-1001', dimension: 'customer', partyName: '演示客户 01', method: '月结', details: 'VertexGemini 调用明细', deltaUsage: 100, amount: 400, paid: 0, payments: [], currency: 'RMB', status: '待结算', note: '演示待结算', ownerName: '演示销售 A', operator: '—', settledAt: '—', period: '2026-07', allocations: []},
      {id: 'SET-C-1002', dimension: 'customer', partyName: '演示客户 02', method: '预付款', details: 'ClaudeSmall 调用明细', deltaUsage: 50, amount: 200, paid: 100, payments: [{at: '2026-07-01 15:00', amount: 100, note: '演示部分收款'}], currency: 'RMB', status: '已结算', note: '演示已结算（部分核销）', ownerName: '演示销售 B', operator: '演示财务', settledAt: '2026-07-01 10:00', period: '2026-07', allocations: []},
      {id: 'SET-C-1003', dimension: 'customer', partyName: '演示客户 03', method: '月结', details: 'AiStudio 调用明细', deltaUsage: 20, amount: 35, paid: 35, payments: [{at: '2026-06-30 09:30', amount: 35, note: '演示原收款'}], currency: 'USD', status: '已冲正', note: '演示冲正记录', ownerName: '演示销售 A', operator: '演示财务', settledAt: '2026-06-30 09:00', period: '2026-06', allocations: []},
    ],
    supplier: [
      {id: 'SET-S-1001', dimension: 'supplier', partyName: '演示供应商甲', method: '月结', details: 'VertexGemini 采购明细', deltaUsage: 80, amount: 320, paid: 0, payments: [], currency: 'RMB', status: '待结算', note: '演示应付', ownerName: '演示采购 A', operator: '—', settledAt: '—', period: '2026-07', allocations: []},
      {id: 'SET-S-1002', dimension: 'supplier', partyName: '演示供应商乙', method: '预付款', details: 'AiStudio 采购明细', deltaUsage: 10, amount: 50, paid: 20, payments: [{at: '2026-07-01 16:00', amount: 20, note: '演示部分付款'}], currency: 'USD', status: '已结算', note: '演示已付（部分核销）', ownerName: '演示采购 B', operator: '演示财务', settledAt: '2026-07-01 12:00', period: '2026-07', allocations: []},
    ],
    member: [],
  }
}
const storageKey = 'keyhub.vue.settlements.v1'
function normalizeRecord(row: SettlementRecord): SettlementRecord {
  row.paid = typeof row.paid === 'number' ? row.paid : 0
  row.payments = Array.isArray(row.payments) ? row.payments : []
  row.period = row.period || (row.settledAt && row.settledAt !== '—' ? row.settledAt.slice(0, 7) : '2026-07')
  row.allocations = Array.isArray(row.allocations) ? row.allocations : []
  return row
}
function load(): SettlementStore {
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw !== null) {
      const parsed: unknown = JSON.parse(raw)
      const store = parsed as Partial<SettlementStore>
      if (store && Array.isArray(store.customer) && Array.isArray(store.supplier) && Array.isArray(store.member)) {
        store.customer.forEach(normalizeRecord)
        store.supplier.forEach(normalizeRecord)
        store.member.forEach(normalizeRecord)
        return store as SettlementStore
      }
      throw Error('invalid settlement store')
    }
  } catch { /* keep seed */ }
  return seed()
}
export const settlementStore = ref<SettlementStore>(load())
watch(settlementStore, store => { try { localStorage.setItem(storageKey, JSON.stringify(store)) } catch { /* in memory */ } }, {deep: true, flush: 'sync'})

function round2(value: number) { return Math.round((value + Number.EPSILON) * 100) / 100 }
function customerRate(log: UsageLog) {
  const customer = customerStore.value.customers.find(c => c.id === log.customerId)
  const rate = customer?.rates?.[log.keyType ?? '']
  return typeof rate === 'number' && Number.isFinite(rate) && rate >= 0 ? rate : 4
}
function supplierRate(log: UsageLog) {
  const supplier = supplierStore.value.suppliers.find(s => s.name === log.supplierName)
  return typeof supplier?.settlementRate === 'number' && Number.isFinite(supplier.settlementRate) && supplier.settlementRate >= 0
    ? supplier.settlementRate : 2
}
function rateFor(dimension: SettlementDimension, log: UsageLog) {
  return dimension === 'customer' ? customerRate(log) : supplierRate(log)
}
function remainingOf(log: UsageLog, side: 'customer' | 'supplier') {
  if (side === 'customer') {
    const billed = typeof log.customerBilledUsage === 'number' ? log.customerBilledUsage : (log.customerBilled ? log.usage : 0)
    return Math.max(0, log.usage - billed)
  }
  const billed = typeof log.supplierBilledUsage === 'number' ? log.supplierBilledUsage : (log.supplierBilled ? log.usage : 0)
  return Math.max(0, log.usage - billed)
}
function applyBilledUsage(log: UsageLog, side: 'customer' | 'supplier', quantity: number) {
  const next = Math.max(0, Math.min(log.usage, (side === 'customer' ? (log.customerBilledUsage ?? 0) : (log.supplierBilledUsage ?? 0)) + quantity))
  if (side === 'customer') {
    log.customerBilledUsage = next
    log.customerBilled = next >= log.usage
  } else {
    log.supplierBilledUsage = next
    log.supplierBilled = next >= log.usage
  }
}
function eligibleCalls(side: 'customer' | 'supplier') {
  return usageLogs.value.filter(log => log.chain && log.result === '成功' && log.usage > 0 && remainingOf(log, side) > 0)
}
function partyNameOf(log: UsageLog, side: 'customer' | 'supplier') {
  return side === 'customer' ? log.customerName : log.supplierName || ''
}
function nextGeneratedId(dimension: SettlementDimension, prefix: string) {
  const count = settlementStore.value[dimension].filter(row => row.id.startsWith(prefix)).length + 1
  return prefix + count
}
function ownerFor(dimension: SettlementDimension, partyName: string) {
  if (dimension === 'customer') {
    const customer = customerStore.value.customers.find(c => c.name === partyName)
    return customer ? salesName(customer.salesId) : '—'
  }
  const supplier = supplierStore.value.suppliers.find(s => s.name === partyName)
  return supplier ? purchaserName(supplier.purchaserId) : '—'
}

/** Remaining unbilled chain-call count for the toolbar badge. */
export function unbilledCountFor(dimension: SettlementDimension) {
  if (dimension === 'member') return 0
  return eligibleCalls(dimension).length
}
export function unbilledPartyOptions(dimension: SettlementDimension) {
  if (dimension === 'member') return []
  return [...new Set(eligibleCalls(dimension).map(log => partyNameOf(log, dimension)))]
}

/**
 * Local bridge from the canonical usage-log store into confirmed pending bills.
 * Customer receivable and supplier payable are generated independently; member
 * attribution is intentionally not invented.
 */
export function generatePendingSettlements(sides: Array<'customer' | 'supplier'> = ['customer', 'supplier']) {
  let customerCount = 0, supplierCount = 0, customerUsage = 0, supplierUsage = 0
  for (const side of sides) {
    if (side !== 'customer' && side !== 'supplier') continue
    const groups = new Map<string, UsageLog[]>()
    for (const call of eligibleCalls(side)) {
      const party = partyNameOf(call, side)
      if (!party) continue
      const group = groups.get(party) ?? []
      group.push(call)
      groups.set(party, group)
    }
    for (const [partyName, group] of groups) {
      const quantities = new Map<string, number>()
      for (const call of group) quantities.set(call.id, remainingOf(call, side))
      const deltaUsage = [...quantities.values()].reduce((sum, qty) => sum + qty, 0)
      const amount = round2(group.reduce((sum, call) => sum + (quantities.get(call.id) ?? 0) * rateFor(side, call), 0))
      const types = [...new Set(group.map(log => log.keyType || '—'))]
      const prefix = side === 'customer' ? 'SET-C-GEN-' : 'SET-S-GEN-'
      const id = nextGeneratedId(side, prefix)
      const allocations: SettlementAllocation[] = group.map(call => ({logId: call.id, quantity: quantities.get(call.id) ?? 0}))
      const record: SettlementRecord = {
        id, dimension: side, partyName, method: '月结',
        details: (side === 'customer' ? '本地 Mock 调用 ' : '本地 Mock 采购调用 ') + group.length + ' 笔：' + types.join('、'),
        deltaUsage, amount, paid: 0, payments: [], currency: 'RMB', status: '待结算',
        note: '由跑量日志生成（本地 Mock）', ownerName: ownerFor(side, partyName), operator: '—', settledAt: '—',
        period: '2026-07', allocations,
      }
      settlementStore.value[side].push(record)
      for (const call of group) applyBilledUsage(call, side, quantities.get(call.id) ?? 0)
      if (side === 'customer') { customerCount++; customerUsage += deltaUsage }
      else { supplierCount++; supplierUsage += deltaUsage }
    }
  }
  return {customerCount, supplierCount, customerUsage, supplierUsage}
}

export interface DraftInput { partyName: string; quantity: number; period: string; currency: 'RMB' | 'USD'; note: string }
/** Create a draft bill from part of the unbilled local usage (FIFO across that party's calls). */
export function createDraftBill(dimension: 'customer' | 'supplier', input: DraftInput) {
  const party = input.partyName.trim()
  if (!party) throw Error('请选择' + (dimension === 'customer' ? '客户' : '供应商'))
  const quantity = Number(input.quantity)
  if (!Number.isSafeInteger(quantity) || quantity <= 0) throw Error('本次结算跑量应为正整数')
  const period = input.period.trim()
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) throw Error('账期格式应为 YYYY-MM')
  if (!['RMB', 'USD'].includes(input.currency)) throw Error('请选择有效币种')
  const calls = eligibleCalls(dimension).filter(log => partyNameOf(log, dimension) === party)
  const available = calls.reduce((sum, log) => sum + remainingOf(log, dimension), 0)
  if (!available) throw Error('该主体没有未出账跑量')
  if (quantity > available) throw Error('本次结算跑量不能超过未出账跑量（剩余 ' + available + '）')
  let left = quantity
  let amount = 0
  const allocations: SettlementAllocation[] = []
  for (const call of calls) {
    if (left <= 0) break
    const take = Math.min(remainingOf(call, dimension), left)
    applyBilledUsage(call, dimension, take)
    allocations.push({logId: call.id, quantity: take})
    amount += take * rateFor(dimension, call)
    left -= take
  }
  const types = [...new Set(allocations.map(a => {
    const log = usageLogs.value.find(l => l.id === a.logId)
    return log?.keyType || '—'
  }))]
  const prefix = dimension === 'customer' ? 'SET-C-DRAFT-' : 'SET-S-DRAFT-'
  const id = nextGeneratedId(dimension, prefix)
  const record: SettlementRecord = {
    id, dimension, partyName: party, method: '月结', details: '草稿：本次 ' + quantity + ' 跑量（' + types.join('、') + '）',
    deltaUsage: quantity, amount: round2(amount), paid: 0, payments: [], currency: input.currency, status: '草稿',
    note: input.note.trim() || '本地 Mock 草稿', ownerName: ownerFor(dimension, party), operator: '—', settledAt: '—',
    period, allocations,
  }
  settlementStore.value[dimension].push(record)
  return record
}
export function updateDraftBill(dimension: 'customer' | 'supplier', id: string, amount: number, note: string) {
  const row = settlementStore.value[dimension].find(r => r.id === id)
  if (!row) throw Error('账单不存在')
  if (row.status !== '草稿') throw Error('仅草稿账单可编辑')
  if (!Number.isFinite(amount) || amount < 0) throw Error('本次金额应为不小于 0 的数字')
  row.amount = round2(amount)
  row.note = note.trim()
  return row
}
export function confirmDraftBill(dimension: 'customer' | 'supplier', id: string) {
  const row = settlementStore.value[dimension].find(r => r.id === id)
  if (!row) throw Error('账单不存在')
  if (row.status !== '草稿') throw Error('仅草稿账单可确认')
  row.status = '待结算'
  row.operator = '演示财务'
  return row
}
export function deleteDraftBill(dimension: 'customer' | 'supplier', id: string) {
  const row = settlementStore.value[dimension].find(r => r.id === id)
  if (!row) throw Error('账单不存在')
  if (row.status !== '草稿') throw Error('仅草稿账单可删除')
  const side = dimension
  for (const alloc of row.allocations ?? []) {
    const log = usageLogs.value.find(l => l.id === alloc.logId)
    if (!log) continue
    const current = side === 'customer' ? (log.customerBilledUsage ?? 0) : (log.supplierBilledUsage ?? 0)
    applyBilledUsage(log, side, -Math.min(current, alloc.quantity))
  }
  settlementStore.value[dimension] = settlementStore.value[dimension].filter(r => r.id !== id)
}

/** Existing single-step settlement flow: confirmation + full write-off in the local demo. */
export function settleRecord(dimension: SettlementDimension, id: string, amount: number, note: string) {
  const row = settlementStore.value[dimension].find(r => r.id === id)
  if (!row) throw Error('结算记录不存在')
  if (row.status !== '待结算') throw Error('仅待结算记录可执行结算')
  if (!Number.isFinite(amount) || amount < 0) throw Error('本次金额应为不小于 0 的数字')
  row.amount = round2(amount)
  row.note = note.trim()
  row.status = '已结算'
  row.operator = '演示财务'
  row.settledAt = '2026-07-02 10:00'
  row.paid = row.amount
  row.payments = row.amount > 0 ? [{at: '2026-07-02 10:00', amount: row.amount, note: note.trim() || '本地 Mock 结算'}] : []
  return row
}

/** Register a payment and write it off against an existing bill without changing the bill amount. */
export function recordPayment(dimension: 'customer' | 'supplier', id: string, amount: number, note: string) {
  const row = settlementStore.value[dimension].find(r => r.id === id)
  if (!row) throw Error('账单不存在')
  if (!['已结算', '已关账'].includes(row.status)) throw Error('仅已结算或已关账账单可登记收付款')
  const remaining = round2(row.amount - (row.paid ?? 0))
  if (remaining <= 0) throw Error('该账单已核销完成，无未核销余额')
  if (!Number.isFinite(amount) || amount <= 0) throw Error('本次核销金额应为大于 0 的数字')
  if (round2(amount) > remaining + 1e-9) throw Error('本次核销金额不能超过未核销余额 ' + remaining.toFixed(2))
  row.paid = round2((row.paid ?? 0) + round2(amount))
  row.payments = [...(row.payments ?? []), {at: '2026-07-02 10:00', amount: round2(amount), note: note.trim() || '本地 Mock 核销'}]
  return row
}

/** Close a period for one side: only settled bills become locked, drafts/pending are untouched. */
export function closePeriod(dimension: 'customer' | 'supplier', period: string) {
  const value = period.trim()
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) throw Error('账期格式应为 YYYY-MM')
  const rows = settlementStore.value[dimension].filter(r => r.status === '已结算' && r.period === value)
  if (!rows.length) throw Error('该账期没有可关账的已结算账单')
  for (const row of rows) {
    row.status = '已关账'
    row.closedAt = '2026-07-02 10:00'
  }
  return rows.length
}

export interface AdjustmentInput { originalBillId: string; type: '补记' | '冲减'; amount: number; period: string; note: string }
/** Create a next-period positive/negative adjustment referencing a closed bill. */
export function createAdjustment(dimension: 'customer' | 'supplier', input: AdjustmentInput) {
  const original = settlementStore.value[dimension].find(r => r.id === input.originalBillId)
  if (!original) throw Error('请选择有效的原账单')
  if (original.status !== '已关账') throw Error('仅已关账账单可新增下期调整')
  if (!['补记', '冲减'].includes(input.type)) throw Error('请选择调整类型')
  if (!Number.isFinite(input.amount) || input.amount <= 0) throw Error('调整金额应为大于 0 的数字')
  const period = input.period.trim()
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) throw Error('入账账期格式应为 YYYY-MM')
  if (period === original.period) throw Error('调整账期应与原账期不同（下期调整）')
  const prefix = dimension === 'customer' ? 'SET-C-ADJ-' : 'SET-S-ADJ-'
  const id = nextGeneratedId(dimension, prefix)
  const signed = input.type === '冲减' ? -Math.abs(input.amount) : Math.abs(input.amount)
  const record: SettlementRecord = {
    id, dimension, partyName: original.partyName, method: original.method,
    details: '下期调整（' + input.type + '）· 引用原账单 ' + original.id + ' / 原账期 ' + original.period,
    deltaUsage: 0, amount: round2(signed), paid: 0, payments: [], currency: original.currency, status: '待结算',
    note: input.note.trim() || '下期调整', ownerName: original.ownerName, operator: '演示财务', settledAt: '—',
    period, allocations: [], originalBillId: original.id, originalPeriod: original.period, adjustmentType: input.type,
  }
  settlementStore.value[dimension].push(record)
  return record
}

export function reverseRecord(dimension: SettlementDimension, id: string, note: string) {
  const row = settlementStore.value[dimension].find(r => r.id === id)
  if (!row) throw Error('结算记录不存在')
  if (row.status === '已关账') throw Error('已关账账单不可冲正，请在下一期新增下期调整')
  if (row.status !== '已结算') throw Error('仅已结算记录可冲正')
  row.status = '已冲正'
  if (note.trim()) row.note = note.trim()
  return row
}
