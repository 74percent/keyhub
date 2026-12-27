import {ref, watch} from 'vue'

export type InventoryHealth = '正常' | '危险' | '死亡'

export interface InventoryRow {
  ID: string
  initialCustomerId: string | null
  supplier: string
  ['客户']: string
  ['类型']: string
  ['等级']: string
  ['模型列表']: string[]
  ['密钥']: string
  ['跑量']: number
  ['面额 / 额度']: number
  ['账号等级']: string
  ['Azure 区域']: string
  ['存活状态']: InventoryHealth
  ['失败原因']: string
  ['跑量同步状态']: string
  ['AS邮箱']: string
  ['子 K']: string
  ['密钥内容']: string
  ['代理']: string
  ['过期时间']: string
  ['创建时间']: string
  ['创建人']: string
  ['修改时间']: string
  ['修改人']: string
  ['供应商管理员']: string
  ['结算条款']: string
  ['操作']: string
}

export const suppliers = ['演示供应商甲', '演示供应商乙'] as const
export const keyTypes = ['VertexGemini', 'VertexClaude', 'AiStudio', 'ASOAUTH', 'AzureGPT', 'AzureClaude', 'awsb', 'OaiSmall', 'OaiBig', 'ClaudeSmall', 'ClaudeBig', 'OpenRouter', 'DigitalOcean', 'ClaudeEnterprise', 'Opencode', 'VercelClaude'] as const
export const healthOptions: InventoryHealth[] = ['正常', '危险', '死亡']

function seed(): InventoryRow[] {
  return [1, 2, 3].map((id) => ({
    ID: String(id),
    initialCustomerId: id === 1 ? 'demo-a' : null,
    supplier: id === 3 ? '演示供应商乙' : '演示供应商甲',
    '客户': '—',
    '类型': id === 3 ? 'Mock-B' : 'Mock-A',
    '等级': '—',
    '模型列表': id === 1 ? ['demo-chat', 'demo-vision'] : id === 2 ? ['demo-chat'] : ['demo-vision'],
    '密钥': `DEMO-••••-${id}`,
    '跑量': id === 1 ? 10 : 0,
    '面额 / 额度': id * 100,
    '账号等级': '—',
    'Azure 区域': '—',
    '存活状态': healthOptions[id - 1],
    '失败原因': '—',
    '跑量同步状态': id === 2 ? '已结算' : '同步中',
    'AS邮箱': id === 3 ? '' : `demo-${id}@example.invalid`,
    '子 K': '—',
    '密钥内容': `演示样本 ${id}`,
    '代理': '—',
    '过期时间': id === 1 ? '2026-07-02T00:00:00Z' : id === 2 ? '2099-07-02T00:00:00Z' : '',
    '创建时间': '2026-07-01',
    '创建人': '演示运营',
    '修改时间': '—',
    '修改人': '—',
    '供应商管理员': '—',
    '结算条款': '样例点位',
    '操作': '—',
  }))
}

const storageKey = 'keyhub.vue.inventory.rows.v1'
function isRow(value: unknown): value is InventoryRow {
  if (!value || typeof value !== 'object') return false
  const row = value as Partial<InventoryRow>
  return typeof row.ID === 'string' && typeof row['类型'] === 'string' && Array.isArray(row['模型列表']) &&
    typeof row['存活状态'] === 'string' && healthOptions.includes(row['存活状态'] as InventoryHealth)
}
function load(): InventoryRow[] {
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw !== null) {
      const parsed: unknown = JSON.parse(raw)
      if (Array.isArray(parsed) && parsed.every(isRow)) return parsed
      throw Error('invalid inventory ledger')
    }
  } catch { /* keep the seeded fixtures; do not overwrite an unreadable ledger */ }
  return seed()
}

export const inventoryRows = ref<InventoryRow[]>(load())
watch(inventoryRows, rows => {
  try { localStorage.setItem(storageKey, JSON.stringify(rows)) } catch { /* local demo remains in memory */ }
}, {deep: true, flush: 'sync'})

/** Local precheck import: adds one mock inventory row without touching any remote site. */
export function addInventoryKey(type: string, supplier: string, models: string[] = ['demo-chat']): InventoryRow | null {
  if (!type || !supplier) return null
  const maxId = Math.max(0, ...inventoryRows.value.map(row => Number.parseInt(row.ID, 10)).filter(Number.isFinite))
  const id = String(maxId + 1)
  const row: InventoryRow = {
    ID: id,
    initialCustomerId: null,
    supplier,
    '客户': '—',
    '类型': type,
    '等级': '—',
    '模型列表': [...models],
    '密钥': `DEMO-••••-${id}`,
    '跑量': 0,
    '面额 / 额度': 0,
    '账号等级': '—',
    'Azure 区域': '—',
    '存活状态': '正常',
    '失败原因': '—',
    '跑量同步状态': '同步中',
    'AS邮箱': '',
    '子 K': '—',
    '密钥内容': `预检样本 ${id}`,
    '代理': '—',
    '过期时间': '',
    '创建时间': '2026-07-01',
    '创建人': '预检导入',
    '修改时间': '—',
    '修改人': '—',
    '供应商管理员': '—',
    '结算条款': '样例点位',
    '操作': '—',
  }
  inventoryRows.value.push(row)
  return row
}

/** Local upload mock: never receives or stores a real credential. */
export function uploadInventoryKey(type: string, supplier: string, models: string[] = ['demo-chat']): InventoryRow {
  if (!type.trim() || !supplier.trim()) throw Error('请选择有效的供应商和类型')
  const maxId = Math.max(0, ...inventoryRows.value.map(row => Number.parseInt(row.ID, 10)).filter(Number.isFinite))
  const id = String(maxId + 1)
  const row: InventoryRow = {
    ID: id, initialCustomerId: null, supplier: supplier.trim(), '客户': '—', '类型': type.trim(), '等级': '—',
    '模型列表': [...models], '密钥': 'DEMO-••••-' + id, '跑量': 0, '面额 / 额度': 0, '账号等级': '—', 'Azure 区域': '—',
    '存活状态': '正常', '失败原因': '—', '跑量同步状态': '同步中', 'AS邮箱': '', '子 K': '—', '密钥内容': '上传样本 ' + id,
    '代理': '—', '过期时间': '', '创建时间': '2026-07-02', '创建人': '上传导入', '修改时间': '—', '修改人': '—',
    '供应商管理员': '—', '结算条款': '样例点位', '操作': '—',
  }
  inventoryRows.value.push(row)
  return row
}
export function removeInventoryKeys(ids: string[]) {
  if (!ids.length) return 0
  const set = new Set(ids)
  const before = inventoryRows.value.length
  inventoryRows.value = inventoryRows.value.filter(row => !set.has(row.ID))
  return before - inventoryRows.value.length
}
