import {customerStore} from './customers'
import {supplierStore} from './suppliers'
import {supplierMembers} from './supplier-members'
import {keyTypes} from './inventory'
import {usageLogs, resolveKeyType} from './usage-logs'

export type StatDimension = 'customer' | 'supplier' | 'member'
export interface UsageStatRow {
  id: string
  name: string
  values: Record<string, number>
  total: number
}
interface BaseRecord { entityId: string; date: string; amounts: Record<string, number> }
const dates = ['2026-06-20', '2026-07-01', '2026-07-02']

function buildBaselineRecords(dimension: StatDimension): BaseRecord[] {
  const entities = dimension === 'customer'
    ? customerStore.value.customers.map(c => c.id)
    : dimension === 'supplier'
      ? supplierStore.value.suppliers.map(s => s.id)
      : supplierMembers.value.map(m => m.id)
  return entities.map((entityId, index) => {
    const amounts: Record<string, number> = {}
    keyTypes.forEach((type, typeIndex) => {
      const factor = dimension === 'customer' ? 10 : dimension === 'supplier' ? 5 : 2
      amounts[type] = (index + 1) * (typeIndex + 2) * factor
    })
    return {entityId, date: dates[index % dates.length], amounts}
  })
}
function entitiesOf(dimension: StatDimension) {
  if (dimension === 'customer') return customerStore.value.customers.map(c => ({id: c.id, name: c.name}))
  if (dimension === 'supplier') return supplierStore.value.suppliers.map(s => ({id: s.id, name: s.name}))
  return supplierMembers.value.map(m => ({id: m.id, name: m.displayName}))
}

/**
 * Baseline fixtures keep the demo pages populated; delivered-channel calls are
 * added on top so the customer-key -> usage-log -> stats chain is observable.
 * Member stats intentionally keep no channel attribution (do not allocate totals).
 */
export function usageStats(dimension: StatDimension, from = '', to = ''): UsageStatRow[] {
  const baseline = buildBaselineRecords(dimension).filter(record => (!from || record.date >= from) && (!to || record.date <= to))
  const totals = new Map<string, Record<string, number>>()
  const ensure = (id: string) => {
    if (!totals.has(id)) totals.set(id, Object.fromEntries(keyTypes.map(type => [type, 0])) as Record<string, number>)
    return totals.get(id)!
  }
  for (const record of baseline) {
    const values = ensure(record.entityId)
    for (const type of keyTypes) values[type] += record.amounts[type] ?? 0
  }
  if (dimension !== 'member') {
    for (const log of usageLogs.value) {
      if (!log.chain || log.result !== '成功' || log.usage <= 0) continue
      const day = log.syncedAt.slice(0, 10)
      if (from && day < from) continue
      if (to && day > to) continue
      const entityId = dimension === 'customer'
        ? log.customerId
        : (log.supplierId || supplierStore.value.suppliers.find(s => s.name === log.supplierName)?.id || '')
      if (!entityId) continue
      const values = ensure(entityId)
      const type = resolveKeyType(log.keyType ?? 'VertexGemini')
      values[type] += log.usage
    }
  }
  return entitiesOf(dimension).flatMap(entity => {
    const values = totals.get(entity.id)
    if (!values) return []
    const total = keyTypes.reduce((sum, type) => sum + (values[type] ?? 0), 0)
    return [{id: entity.id, name: entity.name, values, total}]
  })
}
export function statTypeOptions() { return [...keyTypes] }
