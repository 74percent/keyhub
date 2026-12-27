import {ref, watch} from 'vue'
import {supplierStore} from './suppliers'
import {keyTypes} from './inventory'

export interface BatchDetail { type: string; target: number; collected: number }
export interface PurchaseBatch {
  id: string
  supplierId: string
  details: BatchDetail[]
  status: '开启中' | '已关闭'
  createdAt: string
  deadline: string
  creator: string
  note: string
}
export interface BatchInput { supplierId: string; deadline: string; details: BatchDetail[]; note: string; creator: string }

function today() {
  const d = new Date(); const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
function seed(): PurchaseBatch[] {
  return [
    {id: 'B-2026-001', supplierId: '1', details: [{type: 'VertexGemini', target: 10, collected: 3}, {type: 'ClaudeSmall', target: 5, collected: 0}], status: '开启中', createdAt: '2026-07-01', deadline: '2026-07-15', creator: '演示采购 A', note: '演示采购批次'},
    {id: 'B-2026-002', supplierId: '2', details: [{type: 'AiStudio', target: 8, collected: 8}], status: '已关闭', createdAt: '2026-06-20', deadline: '2026-06-30', creator: '演示采购 B', note: '已关闭样本'},
  ]
}
const storageKey = 'keyhub.vue.purchase-batches.v1'
function load(): PurchaseBatch[] {
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw !== null) {
      const parsed: unknown = JSON.parse(raw)
      if (Array.isArray(parsed) && parsed.every(b => b && typeof b === 'object' && typeof (b as PurchaseBatch).id === 'string')) return parsed as PurchaseBatch[]
      throw Error('invalid batch store')
    }
  } catch { /* keep seed */ }
  return seed()
}
export const purchaseBatches = ref<PurchaseBatch[]>(load())
watch(purchaseBatches, rows => { try { localStorage.setItem(storageKey, JSON.stringify(rows)) } catch { /* in memory */ } }, {deep: true, flush: 'sync'})

export function supplierOptionList() { return supplierStore.value.suppliers.map(s => ({id: s.id, name: s.name})) }
export function batchSupplierName(id: string) { return supplierStore.value.suppliers.find(s => s.id === id)?.name ?? '—' }
export function detailSummary(details: BatchDetail[]) {
  return details.length ? details.map(d => `${d.type} ${d.collected} / ${d.target}`).join('；') : '—'
}
export function createPurchaseBatch(input: BatchInput) {
  if (!supplierOptionList().some(s => s.id === input.supplierId)) throw Error('请选择有效的供应商')
  if (!input.deadline.trim()) throw Error('请填写截止时间')
  if (!input.details.length) throw Error('请至少添加一条采购明细')
  const seen = new Set<string>()
  const details = input.details.map((d, index) => {
    const type = String(d.type || '').trim()
    if (!type) throw Error(`第 ${index + 1} 行密钥类型不能为空`)
    if (seen.has(type)) throw Error('采购明细中的密钥类型不能重复')
    seen.add(type)
    if (!Number.isSafeInteger(Number(d.target)) || Number(d.target) < 0) throw Error('采购目标数量应为非负整数')
    return {type, target: Number(d.target), collected: 0}
  })
  const year = new Date().getFullYear()
  const max = Math.max(0, ...purchaseBatches.value.map(b => Number.parseInt(b.id.split('-').pop() || '0', 10)).filter(Number.isFinite))
  const batch: PurchaseBatch = {
    id: `B-${year}-${String(max + 1).padStart(3, '0')}`, supplierId: input.supplierId, details,
    status: '开启中', createdAt: today(), deadline: input.deadline.trim(), creator: input.creator.trim() || '演示采购', note: input.note.trim(),
  }
  purchaseBatches.value.unshift(batch)
  return batch
}
export function closePurchaseBatch(id: string) {
  const batch = purchaseBatches.value.find(b => b.id === id)
  if (!batch) throw Error('批次不存在')
  if (batch.status !== '开启中') throw Error('该批次已关闭')
  batch.status = '已关闭'
}
export function keyTypeOptions() { return [...keyTypes] }
