import {ref, watch} from 'vue'
import {keyTypes, suppliers} from './inventory'

export interface RuleCustomer { id: string; name: string }
export const ruleCustomers: RuleCustomer[] = [
  { id: 'rc-a', name: '演示客户 A' },
  { id: 'rc-b', name: '演示客户 B' },
  { id: 'rc-c', name: '演示客户 C' },
  { id: 'rc-d', name: '演示客户 D' },
]

export interface AutoAssignRule {
  id: string
  customerId: string
  customerName: string
  supplierScope: 'follow' | string
  rate: number | null
  limit: number | null
  enabled: boolean
  proxy: string
  preset: string
  dockInfo: string
  useProxy: boolean
  order: number
  copies: number
  group: string
  priority: number
  weight: number
  models: string[]
}

export interface AutoAssignSettings {
  on: boolean
  batch: number
  scanSeconds: number
  retentionDays: number
  batchInterval: number
}

export interface AutoAssignStore {
  rulesByType: Record<string, AutoAssignRule[]>
  defaultSupplierByType: Record<string, string>
  defaultSupplierModes: Record<string, string>
  policyByType: Record<string, {useGlobal: boolean; batch: number; interval: number}>
  settings: AutoAssignSettings
}

function defaultPreset(input: {dockInfo: string; copies: number; group: string; priority: number; weight: number; models: string[]}) {
  return '对接:' + (input.dockInfo || '—') + ' / 每K:' + input.copies + '份 / 分组:' + (input.group || '—') + ' / 优先级:' + input.priority + ' / 权重:' + input.weight + ' / 模型:' + (input.models.join(',') || '—')
}
function normalizeRule(type: string, customer: RuleCustomer, index: number, rule: Partial<AutoAssignRule> = {}): AutoAssignRule {
  const base = {
    id: rule.id ?? (type + '-' + customer.id), customerId: rule.customerId ?? customer.id, customerName: rule.customerName ?? customer.name,
    supplierScope: rule.supplierScope ?? 'follow', rate: rule.rate ?? 4, limit: rule.limit ?? null, enabled: rule.enabled ?? true,
    proxy: rule.proxy ?? '直连', dockInfo: rule.dockInfo ?? '演示对接', useProxy: rule.useProxy ?? false,
    order: rule.order ?? index + 1, copies: rule.copies ?? 1, group: rule.group ?? 'vt', priority: rule.priority ?? 1000,
    weight: rule.weight ?? 1000, models: Array.isArray(rule.models) && rule.models.length ? rule.models : ['demo-model'],
  }
  return {...base, preset: rule.preset || defaultPreset(base)}
}
function seedRules(type: string, count: number): AutoAssignRule[] {
  return ruleCustomers.slice(0, count).map((customer, index) => normalizeRule(type, customer, index))
}

function seed(): AutoAssignStore {
  const rulesByType: Record<string, AutoAssignRule[]> = {}
  for (const type of keyTypes) rulesByType[type] = []
  rulesByType.VertexGemini = seedRules('VertexGemini', 1)
  rulesByType.ASOAUTH = seedRules('ASOAUTH', 4)
  rulesByType.ClaudeSmall = seedRules('ClaudeSmall', 1)
  rulesByType.ClaudeBig = seedRules('ClaudeBig', 1)
  const defaultSupplierByType: Record<string, string> = {}
  for (const type of keyTypes) defaultSupplierByType[type] = suppliers[0]
  return {
    rulesByType,
    defaultSupplierByType,
    defaultSupplierModes: {},
    policyByType: {},
    settings: {on: true, batch: 12, scanSeconds: 30, retentionDays: 7, batchInterval: 10},
  }
}

const storageKey = 'keyhub.vue.auto-assign.v1'
function isStore(value: unknown): value is AutoAssignStore {
  if (!value || typeof value !== 'object') return false
  const store = value as Partial<AutoAssignStore>
  return !!store.rulesByType && typeof store.rulesByType === 'object' &&
    !!store.defaultSupplierByType && typeof store.defaultSupplierByType === 'object' &&
    !!store.settings && typeof store.settings === 'object'
}
function load(): AutoAssignStore {
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw !== null) {
      const parsed: unknown = JSON.parse(raw)
      if (isStore(parsed)) {
        parsed.defaultSupplierModes = parsed.defaultSupplierModes ?? {}
        parsed.policyByType = parsed.policyByType ?? {}
        for (const [type, list] of Object.entries(parsed.rulesByType)) {
          parsed.rulesByType[type] = (list ?? []).map((rule, index) => normalizeRule(type, ruleCustomers.find(c => c.id === rule.customerId) ?? {id: rule.customerId, name: rule.customerName}, index, rule))
        }
        return parsed
      }
      throw Error('invalid auto assign store')
    }
  } catch { /* keep seeded fixtures; never overwrite an unreadable store */ }
  return seed()
}

export const autoAssignStore = ref<AutoAssignStore>(load())
watch(autoAssignStore, store => {
  try { localStorage.setItem(storageKey, JSON.stringify(store)) } catch { /* keep in memory */ }
}, {deep: true, flush: 'sync'})

function rulesOf(type: string): AutoAssignRule[] {
  if (!autoAssignStore.value.rulesByType[type]) autoAssignStore.value.rulesByType[type] = []
  return autoAssignStore.value.rulesByType[type]
}

export function saveAutoAssignSettings(next: AutoAssignSettings) {
  const { on, batch, scanSeconds, retentionDays, batchInterval } = next
  if (![scanSeconds, retentionDays, batch].every(v => Number.isSafeInteger(v) && v > 0)) {
    throw Error('请填写有效的间隔、保留天数和批量大小')
  }
  if (!Number.isSafeInteger(batchInterval) || batchInterval < 0) throw Error('请填写有效的批次推送间隔')
  autoAssignStore.value.settings = {on, batch, scanSeconds, retentionDays, batchInterval}
}

export interface RuleInput {
  customerId: string
  dockInfo: string
  enabled: boolean
  useProxy: boolean
  order: number
  copies: number
  group: string
  priority: number
  weight: number
  models: string[]
  supplierScope?: 'follow' | string
  rate?: number | null
  limit?: number | null
  proxy?: string
  preset?: string
}
export function validateRuleInput(type: string, input: RuleInput, editingId?: string) {
  if (!ruleCustomers.some(c => c.id === input.customerId)) throw Error('请选择有效的客户')
  if (!Number.isSafeInteger(Number(input.order)) || Number(input.order) < 0) throw Error('分配顺序应为非负整数')
  if (!Number.isSafeInteger(Number(input.copies)) || Number(input.copies) < 1 || Number(input.copies) > 20) throw Error('每个 K 创建份数应为 1–20 的整数')
  if (!Number.isSafeInteger(Number(input.priority))) throw Error('优先级应为整数')
  if (!Number.isSafeInteger(Number(input.weight)) || Number(input.weight) < 0) throw Error('权重应为非负整数')
  if (!input.group.trim()) throw Error('请填写分组')
  if (!Array.isArray(input.models) || !input.models.some(model => model.trim())) throw Error('请填写模型列表')
  if (rulesOf(type).some(rule => rule.customerId === input.customerId && rule.id !== editingId)) throw Error('该客户已配置规则')
  const supplierScope = input.supplierScope ?? 'follow'
  if (supplierScope !== 'follow' && !suppliers.includes(supplierScope as typeof suppliers[number])) throw Error('供应商配置无效')
  if (input.rate !== undefined && input.rate !== null && (!Number.isFinite(input.rate) || input.rate < 0)) throw Error('点位/折扣应为不小于 0 的数字')
  if (input.limit !== undefined && input.limit !== null && (!Number.isSafeInteger(input.limit) || input.limit < 0)) throw Error('持有上限应为非负整数')
  const models = input.models.map(model => model.trim()).filter(Boolean)
  const normalized = {
    ...input, dockInfo: input.dockInfo.trim(), group: input.group.trim(), models,
    order: Number(input.order), copies: Number(input.copies), priority: Number(input.priority), weight: Number(input.weight),
    supplierScope, rate: input.rate ?? 4, limit: input.limit ?? null, proxy: input.proxy ?? (input.useProxy ? '演示代理 A' : '直连'),
  }
  return {...normalized, preset: input.preset || defaultPreset(normalized)}
}
export function addRule(type: string, input: RuleInput) {
  const next = validateRuleInput(type, input)
  const customer = ruleCustomers.find(c => c.id === input.customerId)!
  const rule: AutoAssignRule = {...next, id: type + '-' + input.customerId, customerId: input.customerId, customerName: customer.name}
  rulesOf(type).push(rule)
  return rule
}
export function updateRule(type: string, id: string, input: RuleInput) {
  const list = rulesOf(type)
  const rule = list.find(r => r.id === id)
  if (!rule) throw Error('规则不存在')
  const current: RuleInput = {customerId: rule.customerId, dockInfo: rule.dockInfo, enabled: rule.enabled, useProxy: rule.useProxy, order: rule.order, copies: rule.copies, group: rule.group, priority: rule.priority, weight: rule.weight, models: [...rule.models], supplierScope: rule.supplierScope, rate: rule.rate, limit: rule.limit, proxy: rule.proxy}
  const next = validateRuleInput(type, {...current, ...input}, id)
  Object.assign(rule, next)
}
export function deleteRule(type: string, id: string) {
  autoAssignStore.value.rulesByType[type] = rulesOf(type).filter(r => r.id !== id)
}
export function moveRule(type: string, index: number, direction: -1 | 1) {
  const list = rulesOf(type)
  const target = index + direction
  if (target < 0 || target >= list.length) return
  ;[list[index], list[target]] = [list[target], list[index]]
}
export function setTypeDefaultSupplier(type: string, supplier: string, mode = 'include') {
  if (!suppliers.includes(supplier as typeof suppliers[number])) throw Error('请选择有效的供应商')
  if (!['include', 'exclude'].includes(mode)) throw Error('供应商范围模式无效')
  autoAssignStore.value.defaultSupplierByType[type] = supplier
  autoAssignStore.value.defaultSupplierModes[type] = mode
}
export function saveTypePolicy(type: string, input: {useGlobal: boolean; batch: number; interval: number}) {
  if (input.useGlobal) {
    delete autoAssignStore.value.policyByType[type]
    return
  }
  if (!Number.isSafeInteger(input.batch) || input.batch < 1) throw Error('每批推送任务数应为正整数')
  if (!Number.isSafeInteger(input.interval) || input.interval < 0) throw Error('批次推送间隔应为非负整数')
  autoAssignStore.value.policyByType[type] = {useGlobal: false, batch: input.batch, interval: input.interval}
}

/* Automatic assignment tasks: local queue mock only. */
export type TaskStatus = '待交付' | '待核对' | '已交付' | '失败' | '已取消'
export interface AutoTask {
  id: string
  status: TaskStatus
  keyType: string
  preview: string
  customerId: string
  customerName: string
  channelId: string
  params: string
  supplier: string
  enqueuedAt: string
  finishedAt: string
  delayReason: string
  nextRunAt: string
  message: string
}
export const taskStatuses: TaskStatus[] = ['待交付', '待核对', '已交付', '失败', '已取消']

function seedTasks(): AutoTask[] {
  return [
    {
      id: 'T-1001', status: '已交付', keyType: 'VertexGemini', preview: 'DEMO-••••-1', customerId: 'rc-a', customerName: '演示客户 A',
      channelId: 'A-1-demo-a', params: '默认分组 / 权重 1000', supplier: '演示供应商甲', enqueuedAt: '2026-07-01 10:00',
      finishedAt: '2026-07-01 10:00', delayReason: '—', nextRunAt: '—', message: '成功',
    },
    {
      id: 'T-1002', status: '待交付', keyType: 'Mock-A', preview: 'DEMO-••••-2', customerId: 'rc-b', customerName: '演示客户 B',
      channelId: 'A-2-demo-b', params: '默认分组 / 权重 1000', supplier: '演示供应商甲', enqueuedAt: '2026-07-01 10:05',
      finishedAt: '—', delayReason: '等待队列处理', nextRunAt: '2026-07-01 10:10', message: '等待交付',
    },
    {
      id: 'T-1003', status: '失败', keyType: 'Mock-B', preview: 'DEMO-••••-3', customerId: 'rc-c', customerName: '演示客户 C',
      channelId: 'A-3-demo-c', params: '默认分组 / 权重 1000', supplier: '演示供应商乙', enqueuedAt: '2026-07-01 10:08',
      finishedAt: '2026-07-01 10:09', delayReason: '—', nextRunAt: '—', message: '模拟：站点响应超时',
    },
  ]
}
const tasksKey = 'keyhub.vue.auto-tasks.v1'
interface TaskStore { paused: boolean; rows: AutoTask[] }
function loadTasks(): TaskStore {
  try {
    const raw = localStorage.getItem(tasksKey)
    if (raw !== null) {
      const parsed: unknown = JSON.parse(raw)
      if (parsed && typeof parsed === 'object' && typeof (parsed as TaskStore).paused === 'boolean' &&
        Array.isArray((parsed as TaskStore).rows) && (parsed as TaskStore).rows.every(r => r && typeof r.id === 'string')) {
        return parsed as TaskStore
      }
      throw Error('invalid task store')
    }
  } catch { /* keep seed */ }
  return {paused: false, rows: seedTasks()}
}
export const autoTaskStore = ref<TaskStore>(loadTasks())
watch(autoTaskStore, store => {
  try { localStorage.setItem(tasksKey, JSON.stringify(store)) } catch { /* keep in memory */ }
}, {deep: true, flush: 'sync'})

export function toggleTaskPaused() {
  autoTaskStore.value.paused = !autoTaskStore.value.paused
}
export function cancelSelectedTasks(ids: string[]) {
  if (!ids.length) throw Error('请先选择任务')
  const rows = autoTaskStore.value.rows.filter(row => ids.includes(row.id))
  if (rows.some(row => row.status !== '待交付')) throw Error('所选任务中包含不能取消的状态')
  for (const row of rows) { row.status = '已取消'; row.message = '已取消（本地 Mock）'; row.nextRunAt = '—' }
  return rows.length
}
export function retrySelectedTasks(ids: string[]) {
  if (!ids.length) throw Error('请先选择任务')
  if (autoTaskStore.value.paused) throw Error('队列已暂停，请先恢复处理')
  const rows = autoTaskStore.value.rows.filter(row => ids.includes(row.id))
  if (!rows.length || rows.some(row => !['失败', '已取消'].includes(row.status))) throw Error('所选任务中包含不能重试的状态')
  for (const row of rows) { row.status = '待交付'; row.message = '等待交付'; row.finishedAt = '—'; row.nextRunAt = '2026-07-01 10:10' }
  return rows.length
}
export function resolveTask(id: string, response: string) {
  if (autoTaskStore.value.paused) throw Error('队列已暂停，请先恢复处理')
  const row = autoTaskStore.value.rows.find(item => item.id === id)
  if (!row || row.status === '已交付' || row.status === '已取消') throw Error('任务不存在或当前状态不可处理')
  if (response === '成功' || response === '回查成功') { row.status = '已交付'; row.message = response; row.finishedAt = '2026-07-01 10:10'; row.nextRunAt = '—' }
  else if (response === '失败') { row.status = '失败'; row.message = '模拟：失败'; row.finishedAt = '2026-07-01 10:10'; row.nextRunAt = '—' }
  else { row.status = '待核对'; row.message = response === '仍未知' ? '回查仍未知' : '等待确认远端结果'; row.nextRunAt = '2026-07-01 10:20' }
}
