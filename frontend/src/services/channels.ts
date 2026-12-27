import {ref, watch} from 'vue'
import {assignments, customers, updateAssignmentStatus, type AssignmentStatus} from './key-allocation'
import {inventoryRows, type InventoryRow} from './inventory'

export type ChannelStatus = AssignmentStatus
export interface ChannelCall { id: string; at: string; usage: number }
export interface Channel {
  id: string
  source: 'seed' | 'allocation'
  keyId: string
  customerId: string
  name: string
  customerKeyId: string
  status: ChannelStatus
  enabled: boolean
  alive: string
  calls: number
  logs: ChannelCall[]
  weight: number
  priority: number
  syncStatus: string
  syncedAt: string
  nextSyncAt: string
  site: string
  models: string
  proxy: string
  createdAt: string
  protocol: string
  supplier: string
  uploader: string
  remoteId: string
  method: 'API' | '人工'
  auto: boolean
  delayReason: string
  message: string
  enqueuedAt: string
  finishedAt: string
  nextRunAt: string
  params: string
}

export const channelStatuses: ChannelStatus[] = ['待交付', '待核对', '已交付', '失败', '已取消', '本地删除', '远端删除']

function seed(): Channel[] {
  const base = {
    source: 'seed' as const, logs: [] as ChannelCall[], auto: false, delayReason: '—', message: '—', enqueuedAt: '—', finishedAt: '—', nextRunAt: '—', params: '默认 / 权重 1000',
  }
  return [
    {
      ...base, id: '401', keyId: '1', customerId: 'demo-a', name: '演示客渠 A', customerKeyId: 'CK-001',
      status: '已交付', enabled: true, alive: '正常', calls: 100,
      logs: [{id: 'CALL-401-1', at: '2026-07-01 12:00', usage: 100}],
      weight: 1000, priority: 0, syncStatus: '已同步', syncedAt: '2026-07-01 12:00', nextSyncAt: '2026-07-01 12:05',
      site: 'https://demo.invalid', models: 'demo-chat', proxy: '—', createdAt: '2026-07-01',
      protocol: 'NewAPI', supplier: '演示供应商甲', uploader: '演示运营', remoteId: '70001', method: 'API',
    },
    {
      ...base, id: '402', keyId: '2', customerId: 'demo-b', name: '演示客渠 B', customerKeyId: 'CK-002',
      status: '待核对', enabled: true, alive: '正常', calls: 0,
      weight: 1000, priority: 0, syncStatus: '未同步', syncedAt: '—', nextSyncAt: '—',
      site: 'https://demo.invalid', models: 'demo-chat', proxy: '—', createdAt: '2026-07-01',
      protocol: 'NewAPI', supplier: '演示供应商甲', uploader: '演示运营', remoteId: '—', method: '人工',
    },
  ]
}

const storageKey = 'keyhub.vue.channels.v1'
function load(): Channel[] {
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw !== null) {
      const parsed: unknown = JSON.parse(raw)
      if (Array.isArray(parsed) && parsed.every(row => row && typeof row === 'object' && typeof (row as Channel).id === 'string')) {
        return parsed as Channel[]
      }
      throw Error('invalid channel ledger')
    }
  } catch { /* keep the seeded fixtures */ }
  return seed()
}

export const channels = ref<Channel[]>(load())
watch(channels, rows => {
  try { localStorage.setItem(storageKey, JSON.stringify(rows)) } catch { /* keep in memory */ }
}, {deep: true, flush: 'sync'})

function fromInventory(row: InventoryRow | undefined, keyId: string) {
  return {
    supplier: row?.supplier ?? '演示供应商甲',
    alive: row?.['存活状态'] ?? '正常',
    models: row?.['模型列表'].join(',') ?? 'demo-chat',
    uploader: row?.['创建人'] ?? '演示运营',
    createdAt: row?.['创建时间'] ?? '2026-07-01',
    keyType: row?.['类型'] ?? 'Mock',
  }
}

/** Project inventory allocations into the customer-key list without a second ledger. */
function syncAllocations() {
  const existing = new Set(channels.value.filter(c => c.source === 'allocation').map(c => `${c.keyId}::${c.customerId}`))
  const additions: Channel[] = []
  for (const assignment of assignments.value) {
    const pair = `${assignment.keyId}::${assignment.customerId}`
    const existingChannel = channels.value.find(c => c.source === 'allocation' && c.keyId === assignment.keyId && c.customerId === assignment.customerId)
    if (existingChannel) {
      if (existingChannel.status !== assignment.status) existingChannel.status = assignment.status
      continue
    }
    if (existing.has(pair)) continue
    const customer = customers.find(c => c.id === assignment.customerId)
    const inv = inventoryRows.value.find(row => row.ID === assignment.keyId)
    const info = fromInventory(inv, assignment.keyId)
    additions.push({
      id: `A-${assignment.keyId}-${assignment.customerId}`,
      source: 'allocation',
      keyId: assignment.keyId,
      customerId: assignment.customerId,
      name: `分配客渠 ${assignment.keyId}`,
      customerKeyId: `CK-${assignment.keyId}`,
      status: assignment.status,
      enabled: true,
      alive: info.alive,
      calls: 0,
      logs: [],
      weight: 1000,
      priority: 0,
      syncStatus: inv?.['跑量同步状态'] ?? '未同步',
      syncedAt: '—',
      nextSyncAt: '—',
      site: '本地待交付',
      models: info.models,
      proxy: '—',
      createdAt: info.createdAt,
      protocol: 'NewAPI',
      supplier: info.supplier,
      uploader: info.uploader,
      remoteId: '—',
      method: customer?.id === 'demo-b' ? '人工' : 'API',
      auto: false,
      delayReason: '—',
      message: '等待本地交付处理',
      enqueuedAt: '—',
      finishedAt: '—',
      nextRunAt: '—',
      params: '默认 / 权重 1000',
    })
  }
  if (additions.length) channels.value.push(...additions)
}
watch(assignments, () => { try { syncAllocations() } catch { /* keep UI usable */ } }, {deep: true, immediate: true})

export function updateChannel(id: string, patch: Partial<Channel>) {
  const row = channels.value.find(c => c.id === id)
  if (!row) throw Error('客渠记录不存在')
  if (row.source === 'allocation' && patch.status && patch.status !== row.status) {
    updateAssignmentStatus(row.keyId, row.customerId, patch.status)
  }
  Object.assign(row, patch)
}

export function deleteChannelLocal(id: string) {
  updateChannel(id, { status: '本地删除', enabled: false, message: '仅本地删除，保留历史调用' })
}

export function channelKeyLabel(row: Channel) {
  const inv = inventoryRows.value.find(r => r.ID === row.keyId)
  return inv?.['密钥'] ?? `DEMO-••••-${row.keyId}`
}
