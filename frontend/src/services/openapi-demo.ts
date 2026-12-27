import {ref, watch} from 'vue'

export interface DemoApiEntry {
  id: string
  name: string
  prefix: string
  status: '启用' | '停用'
  lastUsed: string
  createdAt: string
}
const storageKey = 'keyhub.vue.openapi-demo.v1'
function load(): DemoApiEntry[] {
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw !== null) {
      const parsed: unknown = JSON.parse(raw)
      if (Array.isArray(parsed) && parsed.every(row => row && typeof row === 'object' && typeof (row as DemoApiEntry).id === 'string')) return parsed as DemoApiEntry[]
      throw Error('invalid openapi store')
    }
  } catch { /* keep empty fixtures */ }
  return []
}
export const demoApiEntries = ref<DemoApiEntry[]>(load())
watch(demoApiEntries, rows => { try { localStorage.setItem(storageKey, JSON.stringify(rows)) } catch { /* in memory */ } }, {deep: true, flush: 'sync'})

export function createDemoApiEntry(name: string) {
  const value = name.trim()
  if (!value) throw Error('请填写名称')
  if (value.length > 80) throw Error('名称不能超过 80 字')
  const max = Math.max(1000, ...demoApiEntries.value.map(entry => Number.parseInt(entry.id.replace(/\D/g, ''), 10)).filter(Number.isFinite))
  const id = String(max + 1)
  const entry: DemoApiEntry = {
    id, name: value, prefix: `demo_${id}_••••`, status: '启用', lastUsed: '—', createdAt: '2026-07-02',
  }
  demoApiEntries.value.unshift(entry)
  return entry
}
export function setDemoApiStatus(id: string, status: '启用' | '停用') {
  const entry = demoApiEntries.value.find(row => row.id === id)
  if (!entry) throw Error('演示条目不存在')
  entry.status = status
}
export function deleteDemoApiEntry(id: string) {
  const entry = demoApiEntries.value.find(row => row.id === id)
  if (!entry) throw Error('演示条目不存在')
  demoApiEntries.value = demoApiEntries.value.filter(row => row.id !== id)
}
