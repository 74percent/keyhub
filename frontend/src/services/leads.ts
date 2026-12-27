import {ref, watch} from 'vue'
import {keyTypes} from './inventory'

export type LeadType = '销售' | '供给'
export type LeadMethod = '跑付' | '买断'
export type LeadStatus = '生效' | '作废'
export interface Lead {
  id: string
  type: LeadType
  keyTypes: string[]
  method: LeadMethod
  party: string
  owner: string
  contact: string
  rpm: number | null
  tpm: number | null
  requirement: string
  quote: string
  note: string
  createdAt: string
  status: LeadStatus
}
export interface LeadInput {
  type: LeadType
  keyTypes: string[]
  method: LeadMethod
  party: string
  owner: string
  contact: string
  rpm: number | null
  tpm: number | null
  requirement: string
  quote: string
  note: string
}

function dayString(offset: number) {
  const date = new Date()
  date.setDate(date.getDate() + offset)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}
export function leadDay(offset: number) { return dayString(offset) }

function seed(): Lead[] {
  return [
    {
      id: 'L-1001', type: '销售', keyTypes: ['VertexGemini'], method: '跑付', party: '演示客户 01', owner: '演示销售 A',
      contact: 'demo@example.invalid', rpm: 100, tpm: 1000, requirement: '演示要求（今日）', quote: '4', note: '今日线索',
      createdAt: dayString(0), status: '生效',
    },
    {
      id: 'L-1002', type: '供给', keyTypes: ['ClaudeSmall'], method: '买断', party: '演示供应商甲', owner: '演示运营',
      contact: 'supply@example.invalid', rpm: 0, tpm: 0, requirement: '演示供给要求（昨日）', quote: '2', note: '昨日线索',
      createdAt: dayString(-1), status: '生效',
    },
    {
      id: 'L-1003', type: '销售', keyTypes: ['ClaudeSmall', 'VertexGemini'], method: '买断', party: '演示客户 04', owner: '演示销售 B',
      contact: '', rpm: null, tpm: null, requirement: '演示历史要求', quote: '3', note: '较早线索',
      createdAt: dayString(-10), status: '生效',
    },
    {
      id: 'L-1004', type: '供给', keyTypes: ['AiStudio'], method: '跑付', party: '演示供应商乙', owner: '演示运营',
      contact: '', rpm: 50, tpm: 500, requirement: '演示历史供给', quote: '1', note: '已作废样本',
      createdAt: dayString(-40), status: '作废',
    },
  ]
}

const storageKey = 'keyhub.vue.leads.v1'
function isLead(value: unknown): value is Lead {
  if (!value || typeof value !== 'object') return false
  const lead = value as Partial<Lead>
  return typeof lead.id === 'string' && (lead.type === '销售' || lead.type === '供给') &&
    (lead.method === '跑付' || lead.method === '买断') && (lead.status === '生效' || lead.status === '作废')
}
function load(): Lead[] {
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw !== null) {
      const parsed: unknown = JSON.parse(raw)
      if (Array.isArray(parsed) && parsed.every(isLead)) return parsed
      throw Error('invalid leads store')
    }
  } catch { /* keep seeded fixtures */ }
  return seed()
}
export const leads = ref<Lead[]>(load())
watch(leads, rows => { try { localStorage.setItem(storageKey, JSON.stringify(rows)) } catch { /* in memory */ } }, {deep: true, flush: 'sync'})

export function validateLeadInput(input: LeadInput) {
  if (!['销售', '供给'].includes(input.type)) throw Error('请选择线索类型')
  if (!['跑付', '买断'].includes(input.method)) throw Error('请选择方式')
  if (!input.party.trim()) throw Error('请填写客户/供应商')
  if (input.keyTypes.some(type => typeof type !== 'string' || !type.trim())) throw Error('密钥类型无效')
  if (input.rpm !== null && (!Number.isFinite(input.rpm) || input.rpm < 0)) throw Error('RPM 应为不小于 0 的数字')
  if (input.tpm !== null && (!Number.isFinite(input.tpm) || input.tpm < 0)) throw Error('TPM 应为不小于 0 的数字')
  if (input.quote.trim() && (!Number.isFinite(Number(input.quote)) || Number(input.quote) < 0)) throw Error('报价应为不小于 0 的数字')
  return {
    ...input,
    party: input.party.trim(),
    owner: input.owner.trim(),
    contact: input.contact.trim(),
    requirement: input.requirement.trim(),
    quote: input.quote.trim(),
    note: input.note.trim(),
    keyTypes: [...new Set(input.keyTypes.map(v => v.trim()).filter(Boolean))],
  }
}
export function createLead(input: LeadInput) {
  const next = validateLeadInput(input)
  const max = Math.max(1000, ...leads.value.map(lead => Number.parseInt(lead.id.replace(/\D/g, ''), 10)).filter(Number.isFinite))
  const lead: Lead = {...next, id: `L-${max + 1}`, createdAt: dayString(0), status: '生效'}
  leads.value.unshift(lead)
  return lead
}
export function setLeadStatus(id: string, status: LeadStatus) {
  if (!['生效', '作废'].includes(status)) throw Error('无效状态')
  const lead = leads.value.find(row => row.id === id)
  if (!lead) throw Error('线索不存在')
  lead.status = status
}
export function suggestedKeyTypes() { return [...keyTypes] }
