import {ref, watch} from 'vue'
import {addInventoryKey, keyTypes, type InventoryRow} from './inventory'

export type PrecheckResult = '排队中' | '检测中' | '成功' | '失败' | '跳过'
export type PrecheckSync = '未同步' | '已同步'
export interface PrecheckTask {
  id: string
  sample: string
  preview: string
  keyType: string
  taskType: '单模型检测' | '全模型检测'
  result: PrecheckResult
  syncStatus: PrecheckSync
  summary: string
  successText: string
  info: string
  source: string
  submitter: string
  batch: string
  line: number
  submittedAt: string
  models: string[]
}
export interface PrecheckTypeConfig { type: string; models: string; proxy: string; minV: string }
export interface PrecheckSettings { batchSize: number; configs: PrecheckTypeConfig[] }

function defaultConfigs(): PrecheckTypeConfig[] {
  return keyTypes.map(type => ({type, models: '', proxy: '', minV: ''}))
}
function seedTasks(): PrecheckTask[] {
  return [
    {
      id: 'PRE-1001', sample: 'demo-01', preview: 'demo•••01', keyType: 'VertexGemini', taskType: '单模型检测',
      result: '成功', syncStatus: '未同步', summary: 'gemini-4-carbon: 通过', successText: '1 / 1', info: '—',
      source: '演示供应商甲', submitter: '演示管理员', batch: 'PB-001', line: 1, submittedAt: '2026-07-01 10:00',
      models: ['gemini-4-carbon'],
    },
    {
      id: 'PRE-1002', sample: 'demo-fail', preview: 'demo•••il', keyType: 'VertexClaude', taskType: '全模型检测',
      result: '失败', syncStatus: '未同步', summary: 'mock-claude: 失败', successText: '0 / 1', info: '模拟：厂商拒绝请求',
      source: '演示供应商乙', submitter: '演示管理员', batch: 'PB-001', line: 2, submittedAt: '2026-07-01 10:01',
      models: ['mock-claude'],
    },
  ]
}

const tasksKey = 'keyhub.vue.precheck.tasks.v1'
const settingsKey = 'keyhub.vue.precheck.settings.v1'

function isTask(value: unknown): value is PrecheckTask {
  if (!value || typeof value !== 'object') return false
  const task = value as Partial<PrecheckTask>
  return typeof task.id === 'string' && typeof task.sample === 'string' && typeof task.keyType === 'string' &&
    typeof task.result === 'string' && typeof task.syncStatus === 'string'
}
function loadTasks(): PrecheckTask[] {
  try {
    const raw = localStorage.getItem(tasksKey)
    if (raw !== null) {
      const parsed: unknown = JSON.parse(raw)
      if (Array.isArray(parsed) && parsed.every(isTask)) return parsed
      throw Error('invalid precheck tasks')
    }
  } catch { /* keep seeded fixtures */ }
  return seedTasks()
}
const defaultSettings = (): PrecheckSettings => ({batchSize: 20, configs: defaultConfigs()})
function loadSettings(): PrecheckSettings {
  try {
    const raw = localStorage.getItem(settingsKey)
    if (raw !== null) {
      const parsed: unknown = JSON.parse(raw)
      const settings = parsed as Partial<PrecheckSettings>
      if (settings && Number.isSafeInteger(settings.batchSize) && (settings.batchSize as number) > 0 && Array.isArray(settings.configs)) {
        const byType = new Map(settings.configs.filter(c => c && typeof c.type === 'string').map(c => [c.type, c]))
        return {
          batchSize: settings.batchSize as number,
          configs: keyTypes.map(type => {
            const found = byType.get(type)
            return {type, models: String(found?.models ?? ''), proxy: String(found?.proxy ?? ''), minV: String(found?.minV ?? '')}
          }),
        }
      }
      throw Error('invalid precheck settings')
    }
  } catch { /* keep defaults */ }
  return defaultSettings()
}

export const precheckTasks = ref<PrecheckTask[]>(loadTasks())
export const precheckSettings = ref<PrecheckSettings>(loadSettings())
watch(precheckTasks, tasks => { try { localStorage.setItem(tasksKey, JSON.stringify(tasks)) } catch { /* in memory */ } }, {deep: true, flush: 'sync'})
watch(precheckSettings, settings => { try { localStorage.setItem(settingsKey, JSON.stringify(settings)) } catch { /* in memory */ } }, {deep: true, flush: 'sync'})

export function validateSamples(input: string[]): string[] {
  const samples = input.map(s => s.trim()).filter(Boolean)
  if (!samples.length || samples.length > 100) throw Error('请使用 demo- 开头的测试样本名（1–100 个）')
  if (samples.some(s => !/^demo-[a-z0-9_-]{1,24}$/i.test(s))) throw Error('请使用 demo- 开头的测试样本名（1–100 个）')
  return samples
}

export function parseSampleFile(text: string, filename: string): string[] {
  if (!/\.(txt|json)$/i.test(filename)) throw Error('仅支持选择本地 TXT 或 JSON 样本文件')
  let values: unknown
  if (/\.json$/i.test(filename)) {
    try { values = JSON.parse(text) } catch { throw Error('JSON 文件格式无效') }
    if (!Array.isArray(values)) values = (values as {samples?: unknown})?.samples
    if (!Array.isArray(values)) throw Error('JSON 文件需为样本数组，或包含 samples 数组')
  } else {
    values = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
  }
  const list: unknown[] = Array.isArray(values) ? values : []
  return validateSamples(list.map(value => typeof value === 'string' ? value : ''))
}

export interface PrecheckSubmitInput {
  source: string
  keyType: string
  mode: 'single' | 'all'
  models: string[]
  proxy: string
  samples: string[]
}
export function submitPrecheck(input: PrecheckSubmitInput) {
  const samples = validateSamples(input.samples)
  if (!input.source.trim()) throw Error('请选择上传来源')
  if (!keyTypes.includes(input.keyType as typeof keyTypes[number])) throw Error('请选择密钥类型')
  const config = precheckSettings.value.configs.find(c => c.type === input.keyType)
  const configured = (config?.models ?? '').split(/[,，\n]/).map(v => v.trim()).filter(Boolean)
  const selected = input.models.map(v => v.trim()).filter(Boolean)
  const models = input.mode === 'all'
    ? (selected.length ? selected : configured.length ? configured : ['mock-default'])
    : [selected[0] || configured[0] || 'mock-default']
  if (!models.length) throw Error('请选择检测模型')
  const nextNumber = Math.max(1000, ...precheckTasks.value.map(t => Number.parseInt(t.id.replace(/\D/g, ''), 10)).filter(Number.isFinite)) + 1
  const batch = `PB-${String(nextNumber).padStart(3, '0')}`
  const now = new Date().toISOString().slice(0, 16).replace('T', ' ')
  let created = 0
  samples.forEach((sample, index) => {
    const duplicate = precheckTasks.value.some(t => t.sample === sample && t.keyType === input.keyType && (t.result === '成功' || t.syncStatus === '已同步'))
    const fail = /-fail$/i.test(sample)
    const result: PrecheckResult = duplicate ? '跳过' : fail ? '失败' : '成功'
    const masked = sample.length > 10 ? `${sample.slice(0, 4)}•••${sample.slice(-2)}` : sample
    precheckTasks.value.unshift({
      id: `PRE-${nextNumber + index}`,
      sample,
      preview: masked,
      keyType: input.keyType,
      taskType: input.mode === 'all' ? '全模型检测' : '单模型检测',
      result,
      syncStatus: '未同步',
      summary: duplicate ? '—' : result === '成功' ? models.map(model => `${model}: 通过`).join('；') : models.map(model => `${model}: 失败`).join('；'),
      successText: result === '成功' ? `${models.length} / ${models.length}` : `0 / ${models.length}`,
      info: duplicate ? '重复样本：未重复检测' : result === '失败' ? '模拟：厂商拒绝请求' : '—',
      source: input.source.trim(),
      submitter: '演示管理员',
      batch,
      line: index + 1,
      submittedAt: now,
      models,
    })
    created++
  })
  return {created, batch}
}

export function savePrecheckSettings(next: PrecheckSettings) {
  const batchSize = Number(next.batchSize)
  if (!Number.isSafeInteger(batchSize) || batchSize < 1 || batchSize > 500) throw Error('预检批量大小应为 1–500 之间的整数')
  const configs = keyTypes.map(type => {
    const found = next.configs.find(c => c.type === type)
    const models = String(found?.models ?? '').trim()
    const proxy = String(found?.proxy ?? '').trim()
    const minV = String(found?.minV ?? '').trim()
    if (proxy && !/^(https?:\/\/|socks5:\/\/|[\w.-]+:\d+$)/i.test(proxy)) throw Error(`${type} 的代理默认值格式无效`)
    if (minV && !/^V\d{1,3}$/i.test(minV)) throw Error(`${type} 的最低 V 等级应形如 V1`)
    return {type, models, proxy, minV}
  })
  precheckSettings.value = {batchSize, configs}
}

export function importPrecheckTask(id: string): InventoryRow {
  const task = precheckTasks.value.find(t => t.id === id)
  if (!task || task.result !== '成功') throw Error('该项不可入库')
  if (task.syncStatus === '已同步') throw Error('该项已同步到库存，请勿重复入库')
  const row = addInventoryKey(task.keyType, task.source, task.models.length ? task.models : ['demo-chat'])
  if (!row) throw Error('该类型暂不能入库')
  task.syncStatus = '已同步'
  return row
}

export function batchImportPrecheck(ids: string[]) {
  if (!ids.length) throw Error('请先选择检测任务')
  const eligible = precheckTasks.value.filter(t => ids.includes(t.id) && t.result === '成功' && t.syncStatus === '未同步')
  if (!eligible.length) throw Error('没有可同步的成功任务')
  for (const task of eligible) importPrecheckTask(task.id)
  return eligible.length
}

export function deletePrecheckTasks(ids: string[]) {
  if (!ids.length) throw Error('请先选择检测任务')
  const before = precheckTasks.value.length
  precheckTasks.value = precheckTasks.value.filter(t => !ids.includes(t.id))
  return before - precheckTasks.value.length
}
