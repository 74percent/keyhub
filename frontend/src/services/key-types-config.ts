import {ref, watch} from 'vue'

export interface KeyTypeRow {
  code: string
  name: string
  protocol: string
  credentialFormat: string
  allowBearer: boolean
  uploadMethod: string
  contentFormat: string
  defaultModel: string
  uploadPrecheck: boolean
  grade: string
  settlementMethod: string
  models: string
  apiBase: string
  deathKeywords: string
  deathCodes: string
  allowBuyout: boolean
  proxyDefault: string
  sort: number
  enabled: boolean
}
const typePairs: [string, string][] = [
  ['VertexGemini', 'vtg'], ['VertexClaude', 'vtc'], ['AiStudio', 'as'], ['ASOAUTH', 'aso'], ['AzureGPT', 'azg'],
  ['AzureClaude', 'azc'], ['awsb', 'awsb'], ['OaiSmall', 'oaix'], ['OaiBig', 'oaid'], ['ClaudeSmall', 'clax'],
  ['ClaudeBig', 'clad'], ['OpenRouter', 'or'], ['DigitalOcean', 'do'], ['ClaudeEnterprise', 'clae'], ['Opencode', 'oc'], ['VercelClaude', 'vercel_claude'],
]
function seed(): KeyTypeRow[] {
  return typePairs.map(([name, code], index) => ({
    code, name, protocol: 'NewAPI', credentialFormat: 'Bearer API Key', allowBearer: true,
    uploadMethod: ['文件', '逐行文本', '字段表单'][index % 3], contentFormat: '原生 JSON',
    defaultModel: name === 'VertexGemini' ? 'gemini-4-carbon' : 'mock-default',
    uploadPrecheck: index % 2 === 0, grade: '—', settlementMethod: '月结',
    models: name === 'VertexGemini' ? 'gemini-4-carbon,gemini-4-lite' : 'mock-default',
    apiBase: 'https://demo.invalid', deathKeywords: 'disabled,invalid', deathCodes: '401,403',
    allowBuyout: false, proxyDefault: '', sort: index + 1, enabled: true,
  }))
}
const storageKey = 'keyhub.vue.key-types-config.v1'
function load(): KeyTypeRow[] {
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw !== null) {
      const parsed: unknown = JSON.parse(raw)
      if (Array.isArray(parsed) && parsed.every(row => row && typeof row === 'object' && typeof (row as KeyTypeRow).code === 'string')) return (parsed as KeyTypeRow[]).map(row => ({...row, allowBearer: typeof row.allowBearer === 'boolean' ? row.allowBearer : true}))
      throw Error('invalid key type store')
    }
  } catch { /* keep seed */ }
  return seed()
}
export const keyTypeRows = ref<KeyTypeRow[]>(load())
watch(keyTypeRows, rows => { try { localStorage.setItem(storageKey, JSON.stringify(rows)) } catch { /* in memory */ } }, {deep: true, flush: 'sync'})

export function validateKeyType(input: KeyTypeRow, editingCode?: string) {
  const code = input.code.trim(), name = input.name.trim()
  if (!code || !/^[a-z0-9_-]{2,32}$/i.test(code)) throw Error('类型编码应为 2–32 位字母、数字、下划线或连字符')
  if (keyTypeRows.value.some(row => row.code !== editingCode && row.code === code)) throw Error('类型编码已存在')
  if (!name) throw Error('请填写类型名称')
  if (!Number.isSafeInteger(Number(input.sort)) || Number(input.sort) < 0) throw Error('排序应为非负整数')
  if (input.apiBase.trim()) {
    let url: URL
    try { url = new URL(input.apiBase.trim()) } catch { throw Error('API 根地址格式无效') }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw Error('API 根地址应不带凭据的 http(s) 地址')
  }
  return {...input, allowBearer: !!input.allowBearer, code, name, sort: Number(input.sort), apiBase: input.apiBase.trim(), models: input.models.trim(), defaultModel: input.defaultModel.trim()}
}
export function saveKeyType(input: KeyTypeRow, editingCode?: string) {
  const next = validateKeyType(input, editingCode)
  if (editingCode) {
    const row = keyTypeRows.value.find(r => r.code === editingCode)
    if (!row) throw Error('密钥类型不存在')
    Object.assign(row, next)
    return row
  }
  keyTypeRows.value.push(next)
  return next
}
export function deleteKeyType(code: string) {
  keyTypeRows.value = keyTypeRows.value.filter(row => row.code !== code)
}
