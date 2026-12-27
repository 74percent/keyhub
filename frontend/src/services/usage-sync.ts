import {ref, watch} from 'vue'

export const syncKeyTypes = ['VertexGemini','VertexClaude','AiStudio','ASOAUTH','AzureGPT','AzureClaude','awsb','OaiSmall','OaiBig','ClaudeSmall','ClaudeBig','OpenRouter','DigitalOcean','ClaudeEnterprise','Opencode','VercelClaude'] as const

export interface UsageSyncConfig {
  enabled: boolean
  baseInterval: number
  retryInterval: number
  stepMultiplier: number
  protectionMinutes: number
  maxNoChangeCount: number
  maxNoChangeHours: number
  autoCloseHours: number
}

export const keyTypeCodes: Record<string, string> = {
  VertexGemini: 'VTG', VertexClaude: 'VTC', AiStudio: 'AS', ASOAUTH: 'ASO', AzureGPT: 'AZG', AzureClaude: 'AZC',
  awsb: 'AWSB', OaiSmall: 'OAIX', OaiBig: 'OAID', ClaudeSmall: 'CLAX', ClaudeBig: 'CLAD', OpenRouter: 'OR',
  DigitalOcean: 'DO', ClaudeEnterprise: 'CLAE', Opencode: 'OC', VercelClaude: 'VERCEL_CLAUDE',
}

function defaults(): Record<string, UsageSyncConfig> {
  const result: Record<string, UsageSyncConfig> = {}
  for (const type of syncKeyTypes) {
    result[type] = {
      enabled: true,
      baseInterval: 60,
      retryInterval: 30,
      stepMultiplier: 1.5,
      protectionMinutes: 10,
      maxNoChangeCount: 5,
      maxNoChangeHours: 24,
      autoCloseHours: 72,
    }
  }
  return result
}

const storageKey = 'keyhub.vue.usage-sync.v1'
function load(): Record<string, UsageSyncConfig> {
  const base = defaults()
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw !== null) {
      const parsed: unknown = JSON.parse(raw)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        for (const type of syncKeyTypes) {
          const item = (parsed as Record<string, Partial<UsageSyncConfig>>)[type]
          if (item && typeof item === 'object') base[type] = {...base[type], ...item}
        }
        return base
      }
    }
  } catch { /* keep safe defaults */ }
  return base
}

export const usageSyncConfigs = ref<Record<string, UsageSyncConfig>>(load())
watch(usageSyncConfigs, configs => {
  try { localStorage.setItem(storageKey, JSON.stringify(configs)) } catch { /* keep in memory */ }
}, {deep: true, flush: 'sync'})

export function validateUsageSyncConfig(input: UsageSyncConfig) {
  const intPositive = (value: number) => Number.isSafeInteger(value) && value > 0
  if (!intPositive(input.baseInterval)) throw Error('基础同步间隔应为正整数秒')
  if (!intPositive(input.retryInterval)) throw Error('查询失败重试间隔应为正整数秒')
  if (!Number.isFinite(input.stepMultiplier) || input.stepMultiplier <= 0) throw Error('间隔步长倍数应为大于 0 的数字')
  if (!Number.isSafeInteger(input.protectionMinutes) || input.protectionMinutes < 0) throw Error('新上密钥保护期应为非负整数分钟')
  if (!intPositive(input.maxNoChangeCount)) throw Error('最大连续无变化次数应为正整数')
  if (!Number.isFinite(input.maxNoChangeHours) || input.maxNoChangeHours <= 0) throw Error('最大无变化持续小时数应为大于 0 的数字')
  if (!Number.isFinite(input.autoCloseHours) || input.autoCloseHours <= 0) throw Error('自动关闭小时数应为大于 0 的数字')
  return {
    enabled: !!input.enabled,
    baseInterval: input.baseInterval,
    retryInterval: input.retryInterval,
    stepMultiplier: input.stepMultiplier,
    protectionMinutes: input.protectionMinutes,
    maxNoChangeCount: input.maxNoChangeCount,
    maxNoChangeHours: input.maxNoChangeHours,
    autoCloseHours: input.autoCloseHours,
  }
}
export function saveUsageSyncConfig(type: string, input: UsageSyncConfig) {
  if (!syncKeyTypes.includes(type as typeof syncKeyTypes[number])) throw Error('密钥类型不存在')
  usageSyncConfigs.value[type] = validateUsageSyncConfig(input)
}
