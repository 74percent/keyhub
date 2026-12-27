import {ref, watch} from 'vue'

export interface ChannelField { name: string; type: string; value: string }
export interface CustomerApiTemplate { models: string; fields: ChannelField[]; requestExt: string }
export const customerApiTypes = ['YY-Key', 'NewAPI', 'relay', 'dongwan', 'appintheloop', 'newapi_web', 'tcgateway', 'BCAI', 'ai_money', 'hb_hub', 'hb_claude', 'Deepnix', 'GongAI', 'GYS', 'noctis', 'TalentAPI', 'juhecode', 'xfusion', 'tokenbnb', 'TokenShovel']
function defaults(): Record<string, CustomerApiTemplate> {
  return Object.fromEntries(customerApiTypes.map(type => [type, {models: `${type.toLowerCase()}-demo`, fields: [], requestExt: '{}'}]))
}
const storageKey = 'keyhub.vue.customer-api-templates.v1'
function load(): Record<string, CustomerApiTemplate> {
  const base = defaults()
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw !== null) {
      const parsed: unknown = JSON.parse(raw)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        for (const type of customerApiTypes) {
          const item = (parsed as Record<string, Partial<CustomerApiTemplate>>)[type]
          if (item && typeof item === 'object') base[type] = {...base[type], ...item, fields: Array.isArray(item.fields) ? item.fields : []}
        }
        return base
      }
    }
  } catch { /* keep defaults */ }
  return base
}
export const customerApiTemplates = ref<Record<string, CustomerApiTemplate>>(load())
watch(customerApiTemplates, value => { try { localStorage.setItem(storageKey, JSON.stringify(value)) } catch { /* in memory */ } }, {deep: true, flush: 'sync'})

export function validateTemplate(template: CustomerApiTemplate) {
  const models = template.models.trim()
  const nonEmptyFields = template.fields.filter(field => field.name.trim() || field.value.trim())
  if (nonEmptyFields.some(field => !field.name.trim())) throw Error('请填写渠道字段名称')
  const names = nonEmptyFields.map(field => field.name.trim())
  if (new Set(names).size !== names.length) throw Error('渠道字段名称不能重复')
  let requestExt = template.requestExt.trim()
  if (requestExt) {
    try {
      const parsed: unknown = JSON.parse(requestExt)
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw Error('invalid json')
    } catch { throw Error('请求扩展字段应为 JSON 对象（不含真实凭据）') }
  } else requestExt = '{}'
  return {models, fields: nonEmptyFields.map(field => ({name: field.name.trim(), type: field.type, value: field.value.trim()})), requestExt}
}
export function saveTemplate(type: string, template: CustomerApiTemplate) {
  if (!customerApiTypes.includes(type)) throw Error('客户协议不存在')
  customerApiTemplates.value[type] = validateTemplate(template)
}
