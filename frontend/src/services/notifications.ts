import {ref, watch} from 'vue'

export interface NotificationHeader { name: string; value: string }
export interface NotificationConfig {
  enabled: boolean
  url: string
  method: string
  headers: NotificationHeader[]
  body: string
}
const storageKey = 'keyhub.vue.notifications.v1'
function defaults(): NotificationConfig {
  return {
    enabled: false,
    url: '',
    method: 'POST',
    headers: [],
    body: '{\n  "event": "new_key",\n  "key_id": "{{key_id}}",\n  "created_at": "{{created_at}}"\n}',
  }
}
function load(): NotificationConfig {
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw !== null) {
      const parsed = JSON.parse(raw) as Partial<NotificationConfig>
      if (parsed && typeof parsed === 'object' && typeof parsed.enabled === 'boolean' && Array.isArray(parsed.headers)) {
        return {...defaults(), ...parsed, headers: parsed.headers.map(h => ({name: String(h?.name ?? ''), value: String(h?.value ?? '')}))}
      }
      throw Error('invalid notification store')
    }
  } catch { /* keep defaults */ }
  return defaults()
}
export const notificationConfig = ref<NotificationConfig>(load())
watch(notificationConfig, config => { try { localStorage.setItem(storageKey, JSON.stringify(config)) } catch { /* in memory */ } }, {deep: true, flush: 'sync'})

export function validateNotificationConfig(input: NotificationConfig) {
  const url = input.url.trim()
  if ((input.enabled || url) && !url) throw Error('开启通知时必须填写请求地址')
  if (url) {
    let parsed: URL
    try { parsed = new URL(url) } catch { throw Error('请求地址格式无效') }
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) {
      throw Error('请求地址应为不带凭据的 http(s) 地址')
    }
    if (parsed.hostname.endsWith('.invalid')) throw Error('请求地址不得为示例保留域名；本地 Mock 不会实际发送')
  }
  const method = input.method.trim().toUpperCase()
  if (!['POST', 'GET', 'PUT'].includes(method)) throw Error('请求方式无效')
  const headers = input.headers.filter(h => h.name.trim() || h.value.trim()).map(h => ({name: h.name.trim(), value: h.value.trim()}))
  if (headers.some(h => !h.name || !h.value)) throw Error('Header 名称和值均不能为空')
  if (new Set(headers.map(h => h.name.toLowerCase())).size !== headers.length) throw Error('Header 名称不能重复')
  const body = input.body.trim() || '{}'
  try {
    const parsed: unknown = JSON.parse(body.replace(/\{\{[^}]+\}\}/g, 'demo-value'))
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw Error('not object')
  } catch { throw Error('Body 模板应为合法的 JSON 对象模板') }
  return {enabled: !!input.enabled, url, method, headers, body}
}
export function saveNotificationConfig(input: NotificationConfig) {
  notificationConfig.value = validateNotificationConfig(input)
  return notificationConfig.value
}
