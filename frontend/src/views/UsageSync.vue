<script setup lang="ts">
import {computed, reactive, ref, watch} from 'vue'
import {ElMessage} from 'element-plus'
import PageHeader from '../components/PageHeader.vue'
import {keyTypeCodes, saveUsageSyncConfig, syncKeyTypes, usageSyncConfigs, validateUsageSyncConfig} from '../services/usage-sync'

const search = ref('')
const activeType = ref('VertexGemini')
const filteredTypes = computed(() => {
  const q = search.value.trim().toLowerCase()
  return syncKeyTypes.filter(type => !q || `${keyTypeCodes[type] ?? ''}${type}`.toLowerCase().includes(q))
})
function loadDraft(type: string) {
  return {
    enabled: usageSyncConfigs.value[type].enabled,
    baseInterval: usageSyncConfigs.value[type].baseInterval as number | string,
    retryInterval: usageSyncConfigs.value[type].retryInterval as number | string,
    stepMultiplier: usageSyncConfigs.value[type].stepMultiplier as number | string,
    protectionMinutes: usageSyncConfigs.value[type].protectionMinutes as number | string,
    maxNoChangeCount: usageSyncConfigs.value[type].maxNoChangeCount as number | string,
    maxNoChangeHours: usageSyncConfigs.value[type].maxNoChangeHours as number | string,
    autoCloseHours: usageSyncConfigs.value[type].autoCloseHours as number | string,
  }
}
const draft = reactive(loadDraft(activeType.value))
const error = ref('')
watch(activeType, type => { Object.assign(draft, loadDraft(type)); error.value = '' })
function save() {
  error.value = ''
  try {
    const next = validateUsageSyncConfig({
      enabled: !!draft.enabled,
      baseInterval: Number(draft.baseInterval),
      retryInterval: Number(draft.retryInterval),
      stepMultiplier: Number(draft.stepMultiplier),
      protectionMinutes: Number(draft.protectionMinutes),
      maxNoChangeCount: Number(draft.maxNoChangeCount),
      maxNoChangeHours: Number(draft.maxNoChangeHours),
      autoCloseHours: Number(draft.autoCloseHours),
    })
    saveUsageSyncConfig(activeType.value, next)
    Object.assign(draft, loadDraft(activeType.value))
    ElMessage.success('跑量同步配置已保存到本地')
  } catch (err) { error.value = err instanceof Error ? err.message : '保存失败' }
}
</script>

<template>
  <div class="work usage-sync">
    <PageHeader title="跑量同步配置" />
    <div class="sync-layout">
      <section class="panel sync-types">
        <el-input v-model="search" aria-label="搜索" placeholder="搜索" clearable />
        <div class="sync-type-list">
          <button
            v-for="type in filteredTypes"
            :key="type"
            type="button"
            :aria-pressed="activeType === type"
            @click="activeType = type"
          >{{ keyTypeCodes[type] }}{{ type }}{{ usageSyncConfigs[type].enabled ? '启用' : '停用' }}</button>
        </div>
        <p v-if="!filteredTypes.length" class="sync-empty">无匹配密钥类型</p>
      </section>

      <section class="panel sync-config">
        <div class="sync-heading">
          <h2>{{ activeType }}</h2>
          <el-switch v-model="draft.enabled" aria-label="启用本类型" active-text="启用" inactive-text="停用" />
        </div>
        <h3>同步调度</h3>
        <el-form label-position="top" class="sync-form">
          <div class="sync-grid">
            <el-form-item label="基础同步间隔（秒）"><el-input v-model="draft.baseInterval" type="number" aria-label="基础同步间隔（秒）" /></el-form-item>
            <el-form-item label="查询失败重试间隔（秒）"><el-input v-model="draft.retryInterval" type="number" aria-label="查询失败重试间隔（秒）" /></el-form-item>
            <el-form-item label="间隔步长倍数"><el-input v-model="draft.stepMultiplier" type="number" aria-label="间隔步长倍数" /></el-form-item>
            <el-form-item label="新上密钥保护期（分钟）"><el-input v-model="draft.protectionMinutes" type="number" aria-label="新上密钥保护期（分钟）" /></el-form-item>
          </div>
          <h3>退避与自动停止</h3>
          <div class="sync-grid">
            <el-form-item label="最大连续无变化次数"><el-input v-model="draft.maxNoChangeCount" type="number" aria-label="最大连续无变化次数" /></el-form-item>
            <el-form-item label="最大无变化持续小时数"><el-input v-model="draft.maxNoChangeHours" type="number" aria-label="最大无变化持续小时数" /></el-form-item>
            <el-form-item label="密钥总跑量无变化自动关闭（小时）"><el-input v-model="draft.autoCloseHours" type="number" aria-label="密钥总跑量无变化自动关闭（小时）" /></el-form-item>
          </div>
        </el-form>
        <p v-if="error" role="alert">{{ error }}</p>
        <el-button type="primary" @click="save">保存</el-button>
        <p class="hint">仅保存本地调度参数，不触发真实跑量同步或后台任务。</p>
      </section>
    </div>
  </div>
</template>

<style scoped>
.sync-layout{display:grid;grid-template-columns:260px minmax(0,1fr);gap:12px;align-items:start}
.sync-types{padding:12px}
.sync-type-list{display:grid;gap:4px;margin-top:10px;max-height:620px;overflow:auto}
.sync-type-list button{border:1px solid transparent;background:transparent;text-align:left;padding:8px 10px;border-radius:4px;cursor:pointer;font:inherit;color:var(--el-text-color-regular)}
.sync-type-list button:hover{background:var(--el-fill-color-light)}
.sync-type-list button[aria-pressed=true]{background:var(--el-color-primary-light-9);color:var(--el-color-primary);border-color:var(--el-color-primary-light-5)}
.sync-empty{color:var(--el-text-color-secondary);font-size:12px;margin:10px 0 0}
.sync-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:6px}
.sync-heading h2{margin:0}
.sync-config h3{font-size:15px;margin:16px 0 10px}
.sync-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:0 16px}
.sync-config .hint{color:var(--el-text-color-secondary);font-size:12px;margin:10px 0 0}
@media(max-width:700px){.sync-layout{grid-template-columns:minmax(0,1fr)}.sync-type-list{max-height:220px}}
</style>
