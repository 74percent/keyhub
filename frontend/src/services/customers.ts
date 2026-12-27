import {ref, watch} from 'vue'
import {keyTypes} from './inventory'

export interface CustomerSubject { id: string; name: string; salesName: string }
export interface Salesperson { id: string; name: string }
export interface CustomerOrgHistory { from: string; subjectId: string }
export interface CustomerRecord {
  id: string
  name: string
  subjectId: string
  salesId: string
  keeper: string
  note: string
  priority: number
  nameRule: string
  method: 'API' | '人工'
  protocol: string
  site: string
  calls: number
  pendingCalls: number
  paid: number
  createdAt: string
  updatedAt: string
  status: '正常' | '停用'
  enabledTypes: Record<string, boolean>
  rates: Record<string, number | null>
  discounts: Record<string, number | null>
  defaultWeight?: number
  defaultProxy?: string
  enableRemark?: boolean
  remarkRule?: string
  sequence?: number
  advancedConfig?: string
  dockName?: string
  useKeyProxy?: boolean
  customsExchangeRate?: number
  channelIdChange?: string
  authSource?: string
  authHeader?: string
  channelNamePrefix?: string
  channelExpire?: string
  apiPath?: string
  asoPush?: boolean
  keyTransferFormat?: string
  multiKeySelection?: string
  copies: number
  models: string
  group: string
  channelPriority: number
  contact: string
  buyout: boolean
  groupName: string
  settlementInfo: string
  rebateInfo: string
  orgHistory: CustomerOrgHistory[]
}
export interface CustomerStore {
  subjects: CustomerSubject[]
  salespersons: Salesperson[]
  maintainers: string[]
  customers: CustomerRecord[]
}

const defaultTypes = () => Object.fromEntries(keyTypes.map(type => [type, false])) as Record<string, boolean>
const defaultRates = () => Object.fromEntries(keyTypes.map(type => [type, null])) as Record<string, number | null>

function seedCustomer(index: number, subjectId: string, overrides: Partial<CustomerRecord> = {}): CustomerRecord {
  const id = String(index)
  const enabledTypes = defaultTypes()
  const rates = defaultRates()
  enabledTypes.VertexGemini = true
  enabledTypes.ClaudeSmall = true
  rates.VertexGemini = 4
  rates.ClaudeSmall = 4
  return {
    id,
    name: `演示客户 ${String(index).padStart(2, '0')}`,
    subjectId,
    salesId: index % 3 === 0 ? 's-b' : 's-a',
    keeper: index % 2 ? '演示运营' : '演示客服',
    note: index % 4 === 0 ? '重点客户（Mock）' : '本地演示档案',
    priority: index % 3,
    nameRule: '默认',
    method: index % 4 === 0 ? '人工' : 'API',
    protocol: index % 2 ? 'NewAPI' : 'OneAPI',
    site: 'https://demo.invalid',
    calls: index * 10,
    pendingCalls: index % 3 === 0 ? 0 : index * 2,
    paid: index * 5,
    createdAt: '2026-07-01',
    updatedAt: '2026-07-01',
    status: index === 7 ? '停用' : '正常',
    enabledTypes,
    rates,
    discounts: defaultRates(),
    copies: 1,
    models: 'demo-chat',
    group: 'default',
    channelPriority: 0,
    contact: index % 2 ? 'demo@example.invalid' : '',
    buyout: false,
    groupName: '',
    settlementInfo: '',
    rebateInfo: '',
    orgHistory: [{from: '2026-07-01T00:00', subjectId}],
    ...overrides,
  }
}

function seed(): CustomerStore {
  const subjects: CustomerSubject[] = [
    {id: 'org-a', name: '演示主体甲', salesName: '演示销售 A'},
    {id: 'org-b', name: '演示主体乙', salesName: '演示销售 A'},
  ]
  const customers: CustomerRecord[] = [
    seedCustomer(1, 'org-a'),
    seedCustomer(2, 'org-a'),
    seedCustomer(3, 'org-a'),
    seedCustomer(4, 'org-b'),
    seedCustomer(5, 'org-b'),
    seedCustomer(6, 'org-a'),
    seedCustomer(7, 'org-b', {pendingCalls: 0, method: '人工'}),
    seedCustomer(8, 'org-a'),
  ]
  return {
    subjects,
    salespersons: [{id: 's-a', name: '演示销售 A'}, {id: 's-b', name: '演示销售 B'}],
    maintainers: ['演示运营', '演示客服'],
    customers,
  }
}

const storageKey = 'keyhub.vue.customers.v1'
function load(): CustomerStore {
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw !== null) {
      const parsed: unknown = JSON.parse(raw)
      const store = parsed as Partial<CustomerStore>
      if (store && Array.isArray(store.subjects) && Array.isArray(store.salespersons) &&
        Array.isArray(store.maintainers) && Array.isArray(store.customers)) {
        // Normalize older local records against the current key-type set.
        for (const customer of store.customers) {
          customer.enabledTypes = {...defaultTypes(), ...(customer.enabledTypes ?? {})}
          customer.rates = {...defaultRates(), ...(customer.rates ?? {})}
          customer.discounts = {...defaultRates(), ...(customer.discounts ?? {})}
          customer.orgHistory = customer.orgHistory?.length ? customer.orgHistory : [{from: customer.createdAt || '2026-07-01T00:00', subjectId: customer.subjectId}]
        }
        return store as CustomerStore
      }
      throw Error('invalid customer store')
    }
  } catch { /* keep seeded fixtures */ }
  return seed()
}

export const customerStore = ref<CustomerStore>(load())
watch(customerStore, store => {
  try { localStorage.setItem(storageKey, JSON.stringify(store)) } catch { /* keep in memory */ }
}, {deep: true, flush: 'sync'})

export function subjectName(id: string) {
  return customerStore.value.subjects.find(s => s.id === id)?.name ?? '—'
}
export function salesName(id: string) {
  return customerStore.value.salespersons.find(s => s.id === id)?.name ?? '—'
}
export function ratesSummary(customer: CustomerRecord) {
  const parts = keyTypes
    .filter(type => customer.enabledTypes[type] && customer.rates[type] !== null && customer.rates[type] !== undefined)
    .map(type => `${type} ${customer.rates[type]}`)
  return parts.join(' / ') || '未配置'
}
export function addSubject(name: string) {
  const value = name.trim()
  if (!value) throw Error('请填写主体名称')
  if (customerStore.value.subjects.some(s => s.name === value)) throw Error('主体名称已存在')
  const max = Math.max(0, ...customerStore.value.subjects.map(s => Number.parseInt(s.id.replace(/\D/g, ''), 10)).filter(Number.isFinite))
  const subject = {id: `org-${max + 1}`, name: value, salesName: '演示销售 A'}
  customerStore.value.subjects.push(subject)
  return subject
}
export function nextCustomerId() {
  const max = Math.max(0, ...customerStore.value.customers.map(c => Number.parseInt(c.id, 10)).filter(Number.isFinite))
  return String(max + 1)
}
export function validateCustomer(customer: CustomerRecord) {
  if (!customer.name.trim()) throw Error('请填写客户名称')
  if (!customerStore.value.subjects.some(s => s.id === customer.subjectId)) throw Error('请选择有效的结算主体')
  if (!customerStore.value.salespersons.some(s => s.id === customer.salesId)) throw Error('请选择有效的所属销售员')
  if (!Number.isSafeInteger(customer.priority) || customer.priority < 0) throw Error('客户优先级应为非负整数')
  if (!Number.isSafeInteger(customer.copies) || customer.copies < 1 || customer.copies > 20) throw Error('默认份数应为 1–20 的整数')
  if (!Number.isSafeInteger(customer.channelPriority)) throw Error('优先级应为整数')
  if (customer.site.trim()) {
    try {
      const url = new URL(customer.site.trim())
      if (!['http:', 'https:'].includes(url.protocol)) throw Error('bad protocol')
    } catch { throw Error('站点地址无效') }
  }
  for (const type of keyTypes) {
    const rate = customer.rates[type]
    if (rate !== null && (!Number.isFinite(rate) || rate < 0)) throw Error(`${type} 的点位应为不小于 0 的数字`)
    const discount = customer.discounts[type]
    if (discount !== null && (!Number.isFinite(discount) || discount < 0)) throw Error(`${type} 的折扣应为不小于 0 的数字`)
  }
  return {
    ...customer,
    name: customer.name.trim(),
    note: customer.note.trim(),
    site: customer.site.trim(),
    updatedAt: '2026-07-02',
  }
}
export function saveCustomer(customer: CustomerRecord, isNew: boolean) {
  const next = validateCustomer(customer)
  const index = customerStore.value.customers.findIndex(c => c.id === next.id)
  if (isNew || index < 0) {
    if (customerStore.value.customers.some(c => c.id === next.id)) throw Error('客户已存在')
    next.createdAt = '2026-07-02'
    next.orgHistory = [{from: '2026-07-02T00:00', subjectId: next.subjectId}]
    customerStore.value.customers.push(next)
  } else {
    customerStore.value.customers[index] = next
  }
  return next
}
