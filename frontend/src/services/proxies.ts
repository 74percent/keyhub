import {ref, watch} from 'vue'

export interface ProxyRow {
  id: string
  name: string
  group: string
  address: string
  note: string
  useState: string
  status: '启用' | '停用'
  createdAt: string
  detectResult: string
  speedResult: string
}
export interface ProxyInput { name: string; address: string; group: string; note: string; status: '启用' | '停用' }

function seed(): ProxyRow[] {
  return [
    {id: '1', name: '演示代理 A', group: '默认分组', address: 'http://proxy-a.example.invalid:8080', note: '本地演示代理', useState: '使用中', status: '启用', createdAt: '2026-07-01', detectResult: '未检测', speedResult: '—'},
    {id: '2', name: '演示代理 B', group: '默认分组', address: 'socks5://proxy-b.example.invalid:1080', note: '本地演示代理', useState: '未使用', status: '启用', createdAt: '2026-07-01', detectResult: '未检测', speedResult: '—'},
    {id: '3', name: '演示代理 C', group: '备用分组', address: 'https://proxy-c.example.invalid:8443', note: '', useState: '未使用', status: '启用', createdAt: '2026-07-01', detectResult: '未检测', speedResult: '—'},
    {id: '4', name: '演示代理 D', group: '备用分组', address: 'http://proxy-d.example.invalid:8080', note: '停用样本', useState: '未使用', status: '停用', createdAt: '2026-07-01', detectResult: '未检测', speedResult: '—'},
  ]
}
const storageKey = 'keyhub.vue.proxies.v1'
function load(): ProxyRow[] {
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw !== null) {
      const parsed: unknown = JSON.parse(raw)
      if (Array.isArray(parsed) && parsed.every(row => row && typeof row === 'object' && typeof (row as ProxyRow).id === 'string')) return parsed as ProxyRow[]
      throw Error('invalid proxy store')
    }
  } catch { /* keep seed */ }
  return seed()
}
export const proxyRows = ref<ProxyRow[]>(load())
watch(proxyRows, rows => { try { localStorage.setItem(storageKey, JSON.stringify(rows)) } catch { /* in memory */ } }, {deep: true, flush: 'sync'})

export function validateProxyInput(input: ProxyInput, editingId?: string) {
  const name = input.name.trim()
  if (!name) throw Error('请填写代理名称')
  if (proxyRows.value.some(row => row.id !== editingId && row.name === name)) throw Error('代理名称已存在')
  const address = input.address.trim()
  if (!address) throw Error('请填写代理地址')
  let url: URL
  try { url = new URL(address) } catch { throw Error('代理地址格式无效') }
  if (!['http:', 'https:', 'socks5:'].includes(url.protocol)) throw Error('仅支持 http、https 或 socks5 代理地址')
  if (url.username || url.password) throw Error('代理地址不能包含账号或密码')
  if (!['启用', '停用'].includes(input.status)) throw Error('状态无效')
  return {...input, name, address, group: input.group.trim() || '默认分组', note: input.note.trim()}
}
export function saveProxy(input: ProxyInput, editingId?: string) {
  const next = validateProxyInput(input, editingId)
  if (editingId) {
    const row = proxyRows.value.find(r => r.id === editingId)
    if (!row) throw Error('代理不存在')
    Object.assign(row, next)
    return row
  }
  const max = Math.max(0, ...proxyRows.value.map(r => Number.parseInt(r.id, 10)).filter(Number.isFinite))
  const row: ProxyRow = {...next, id: String(max + 1), useState: '未使用', createdAt: '2026-07-02', detectResult: '未检测', speedResult: '—'}
  proxyRows.value.push(row)
  return row
}
export function deleteProxies(ids: string[]) {
  if (!ids.length) throw Error('请先选择代理')
  proxyRows.value = proxyRows.value.filter(row => !ids.includes(row.id))
}
export function setProxiesStatus(ids: string[], status: '启用' | '停用') {
  if (!ids.length) throw Error('请先选择代理')
  proxyRows.value.forEach(row => { if (ids.includes(row.id)) row.status = status })
}
export function setProxiesGroup(ids: string[], group: string) {
  if (!ids.length) throw Error('请先选择代理')
  if (!group.trim()) throw Error('请填写代理分组')
  proxyRows.value.forEach(row => { if (ids.includes(row.id)) row.group = group.trim() })
}
export function detectProxy(row: ProxyRow) {
  row.detectResult = '可用（本地 Mock）'
  return row
}
export function speedProxy(row: ProxyRow) {
  row.speedResult = `${120 + (Number(row.id) || 1) * 10} ms（本地 Mock）`
  return row
}
export function detectAllEnabledProxies() {
  let count = 0
  proxyRows.value.forEach(row => { if (row.status === '启用') { row.detectResult = '可用（本地 Mock）'; count++ } })
  return count
}


/** Local bulk import from JSON array or CSV-like lines. Never contacts the network. */
export function importProxyText(text: string, defaultGroup = '') {
  const value = text.trim()
  if (!value) throw Error('请粘贴待导入的本地代理演示内容')
  const inputs: ProxyInput[] = []
  let parsed: unknown
  let isJson = false
  try { parsed = JSON.parse(value); isJson = true } catch { /* treat as lines */ }
  if (isJson) {
    if (!Array.isArray(parsed)) throw Error('JSON 导入内容应为数组')
    for (const item of parsed) {
      const row = item as Partial<ProxyInput>
      if (!row || typeof row !== 'object') throw Error('导入项格式无效')
      inputs.push({name: String(row.name ?? ''), address: String(row.address ?? ''), group: String(row.group || defaultGroup), note: String(row.note ?? ''), status: row.status === '停用' ? '停用' : '启用'})
    }
  } else {
    for (const [index, line] of value.split(/\r?\n/).map(v => v.trim()).filter(Boolean).entries()) {
      const parts = line.split(/[,，\t]/).map(v => v.trim())
      if (parts.length < 2) throw Error('第 ' + (index + 1) + ' 行至少需要名称和地址，可用逗号分隔：名称,地址,分组,备注')
      inputs.push({name: parts[0], address: parts[1], group: parts[2] || defaultGroup, note: parts[3] ?? '', status: '启用'})
    }
  }
  if (!inputs.length) throw Error('没有可导入的代理条目')
  const names = new Set<string>()
  const normalized: ProxyInput[] = []
  for (const [index, input] of inputs.entries()) {
    const row = validateProxyInput(input)
    if (names.has(row.name) || proxyRows.value.some(existing => existing.name === row.name)) throw Error('代理名称重复：' + row.name)
    names.add(row.name)
    normalized.push(row)
  }
  let maxId = Math.max(0, ...proxyRows.value.map(r => Number.parseInt(r.id, 10)).filter(Number.isFinite))
  const added: ProxyRow[] = normalized.map(row => ({...row, id: String(++maxId), useState: '未使用', createdAt: '2026-07-02', detectResult: '未检测', speedResult: '—'}))
  proxyRows.value.push(...added)
  return added.length
}
export function proxyExportCsv() {
  const lines = ['ID,代理名称,代理分组,代理地址,备注,使用状态,状态,创建时间,检测结果,速度结果']
  proxyRows.value.forEach(row => lines.push([row.id, row.name, row.group, row.address, row.note, row.useState, row.status, row.createdAt, row.detectResult, row.speedResult].map(v => '"' + String(v).replace(/"/g, '""') + '"').join(',')))
  return '\ufeff' + lines.join('\n') + '\n'
}


export interface ProxyPolicy { defaultRule: string; rules: {type: string; rule: string}[] }
const policyKey = 'keyhub.vue.proxy-policy.v1'
function loadPolicy(): ProxyPolicy {
  try {
    const raw = localStorage.getItem(policyKey)
    if (raw !== null) {
      const parsed = JSON.parse(raw) as Partial<ProxyPolicy>
      if (parsed && typeof parsed === 'object' && typeof parsed.defaultRule === 'string' && Array.isArray(parsed.rules)) {
        return {defaultRule: parsed.defaultRule, rules: parsed.rules.filter(r => r && typeof r.type === 'string').map(r => ({type: r.type, rule: String(r.rule ?? '')}))}
      }
    }
  } catch { /* defaults */ }
  return {defaultRule: '等待可用代理', rules: []}
}
export const proxyPolicy = ref<ProxyPolicy>(loadPolicy())
watch(proxyPolicy, value => { try { localStorage.setItem(policyKey, JSON.stringify(value)) } catch { /* in memory */ } }, {deep: true, flush: 'sync'})
