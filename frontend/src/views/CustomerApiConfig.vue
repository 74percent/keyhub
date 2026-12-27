<script setup lang="ts">
import {computed, reactive, ref} from 'vue'
import {ElMessage} from 'element-plus'
import PageHeader from '../components/PageHeader.vue'
import BaseDialog from '../components/BaseDialog.vue'
import {customerApiTemplates, customerApiTypes, saveTemplate, type ChannelField} from '../services/customer-api-templates'

const activeType = ref('NewAPI')
const mode = ref<'visual' | 'raw'>('visual')
const error = ref('')
const draft = reactive({models: '', fields: [] as ChannelField[], requestExt: ''})
const rawFields = ref('')
function loadDraft() {
  const source = customerApiTemplates.value[activeType.value]
  draft.models = source.models
  draft.fields = source.fields.map(field => ({...field}))
  draft.requestExt = source.requestExt
  rawFields.value = JSON.stringify(source.fields, null, 2)
  error.value = ''
}
loadDraft()
function selectType(type: string) { activeType.value = type; loadDraft() }
function addField() {
  if (mode.value === 'raw') {
    try {
      const parsed: unknown = JSON.parse(rawFields.value || '[]')
      if (!Array.isArray(parsed)) throw Error('bad')
      draft.fields = parsed.map(item => ({name: String((item as ChannelField)?.name ?? ''), type: String((item as ChannelField)?.type ?? '文本'), value: String((item as ChannelField)?.value ?? '')}))
    } catch { error.value = '渠道字段 JSON 应为数组'; return }
  }
  draft.fields.push({name: '', type: '文本', value: ''})
  rawFields.value = JSON.stringify(draft.fields, null, 2)
  mode.value = 'visual'
}
function removeField(index: number) { draft.fields.splice(index, 1); rawFields.value = JSON.stringify(draft.fields, null, 2) }
function switchMode(next: 'visual' | 'raw') {
  if (next === mode.value) return
  error.value = ''
  if (next === 'raw') rawFields.value = JSON.stringify(draft.fields, null, 2)
  else {
    try {
      const parsed: unknown = JSON.parse(rawFields.value || '[]')
      if (!Array.isArray(parsed)) throw Error('bad')
      draft.fields = parsed.map(item => ({name: String((item as ChannelField)?.name ?? ''), type: String((item as ChannelField)?.type ?? '文本'), value: String((item as ChannelField)?.value ?? '')}))
    } catch { error.value = '渠道字段 JSON 应为数组'; return }
  }
  mode.value = next
}
function save() {
  error.value = ''
  try {
    if (mode.value === 'raw') {
      const parsed: unknown = JSON.parse(rawFields.value || '[]')
      if (!Array.isArray(parsed)) throw Error('bad')
      draft.fields = parsed.map(item => ({name: String((item as ChannelField)?.name ?? ''), type: String((item as ChannelField)?.type ?? '文本'), value: String((item as ChannelField)?.value ?? '')}))
    }
    saveTemplate(activeType.value, {models: draft.models, fields: draft.fields, requestExt: draft.requestExt})
    loadDraft()
    ElMessage.success('客户 API 模板已保存到本地')
  } catch (err) { error.value = err instanceof Error ? err.message : '保存失败' }
}
function undo() { loadDraft(); ElMessage.success('已撤销未保存修改') }
function clearDraft() { draft.models = ''; draft.fields = []; draft.requestExt = '{}'; rawFields.value = '[]'; error.value = '' }
async function copyDraft() {
  try { await navigator.clipboard.writeText(JSON.stringify({type: activeType.value, models: draft.models, fields: draft.fields, requestExt: draft.requestExt}, null, 2)); ElMessage.success('已复制当前模板（本地 Mock）') }
  catch { ElMessage.warning('浏览器未允许复制，未更改模板') }
}
const explainOpen = ref(false)
const allOpen = ref(false)
const allRows = computed(() => customerApiTypes.map(type => ({type, models: customerApiTemplates.value[type].models, fieldCount: customerApiTemplates.value[type].fields.length})))
</script>

<template>
  <div class="work customer-api-config">
    <PageHeader title="客户API配置" />
    <div class="api-layout">
      <section class="panel api-types">
        <div class="api-type-list">
          <button v-for="type in customerApiTypes" :key="type" type="button" :aria-pressed="activeType === type" @click="selectType(type)">{{ type }}</button>
        </div>
      </section>
      <section class="panel api-editor">
        <h2>{{ activeType }}</h2>
        <p class="hint">按客户协议和密钥类型维护远端渠道模板；账号、密码和 API 凭据仍在各客户处单独填写。</p>
        <div class="api-actions">
          <el-button @click="explainOpen = true">模板说明</el-button>
          <el-button type="primary" @click="save">保存</el-button>
          <el-button @click="undo">撤销修改</el-button>
          <el-button @click="allOpen = true">全部</el-button>
          <el-button @click="clearDraft">清空</el-button>
          <el-button @click="copyDraft">复制</el-button>
        </div>
        <p v-if="error" role="alert">{{ error }}</p>
        <h3>默认模型</h3>
        <el-input v-model="draft.models" type="textarea" :rows="3" aria-label="默认模型" placeholder="每行输入一个模型，也支持使用逗号分隔" />
        <h3>渠道字段</h3>
        <div class="field-mode">
          <el-radio-group :model-value="mode" aria-label="编辑模式" @update:model-value="switchMode($event as 'visual' | 'raw')">
            <el-radio value="visual">可视化</el-radio><el-radio value="raw">原始 JSON</el-radio>
          </el-radio-group>
        </div>
        <template v-if="mode === 'visual'">
          <div v-for="(field, index) in draft.fields" :key="index" class="field-row">
            <el-input v-model="field.name" :aria-label="`渠道字段 ${index + 1} 字段名`" placeholder="字段名" />
            <el-select v-model="field.type" :aria-label="`渠道字段 ${index + 1} 类型`"><el-option label="文本" value="文本" /><el-option label="数字" value="数字" /><el-option label="布尔" value="布尔" /></el-select>
            <el-input v-model="field.value" :aria-label="`渠道字段 ${index + 1} 值`" placeholder="字段值" />
            <el-button @click="removeField(index)">移除</el-button>
          </div>
          <el-button @click="addField">添加字段</el-button>
        </template>
        <el-input v-else v-model="rawFields" type="textarea" :rows="6" aria-label="渠道字段 JSON" placeholder="数组 JSON，例如 [{&quot;name&quot;:&quot;field&quot;,&quot;type&quot;:&quot;文本&quot;,&quot;value&quot;:&quot;&quot;}]" />
        <h3>请求扩展字段</h3>
        <el-input v-model="draft.requestExt" type="textarea" :rows="4" aria-label="请求扩展字段" placeholder="原生 JSON 对象（仅演示）" />
        <p class="hint">仅保存本地 Mock 模板，不请求远端渠道，不接收真实账号密码或 API 凭据。</p>
      </section>
    </div>

    <BaseDialog v-model="explainOpen" title="模板说明">
      <p>按客户协议和密钥类型维护远端渠道模板；账号、密码和 API 凭据仍在各客户处单独填写。</p>
      <p>默认模型可每行一个或逗号分隔；渠道字段支持可视化逐项编辑或原始 JSON；请求扩展字段须为 JSON 对象。</p>
      <p class="hint">本地 Mock 只保存演示模板，不向任何站点发起请求。</p>
    </BaseDialog>
    <BaseDialog v-model="allOpen" title="全部客户 API 模板">
      <el-table :data="allRows" row-key="type">
        <el-table-column prop="type" label="密钥类型" min-width="140" />
        <el-table-column prop="models" label="默认模型" min-width="200" />
        <el-table-column prop="fieldCount" label="渠道字段数" min-width="100" />
      </el-table>
    </BaseDialog>
  </div>
</template>

<style scoped>
.api-layout{display:grid;grid-template-columns:240px minmax(0,1fr);gap:12px;align-items:start}
.api-types{padding:12px}
.api-type-list{display:grid;gap:4px;max-height:620px;overflow:auto}
.api-type-list button{border:1px solid transparent;background:transparent;text-align:left;padding:8px 10px;border-radius:4px;cursor:pointer;font:inherit;color:var(--el-text-color-regular)}
.api-type-list button[aria-pressed=true]{background:var(--el-color-primary-light-9);color:var(--el-color-primary);border-color:var(--el-color-primary-light-5)}
.api-editor h2{margin:0 0 4px}.api-editor h3{font-size:15px;margin:18px 0 8px}
.api-actions{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}
.api-actions .el-button+.el-button{margin-left:0}
.field-mode{margin-bottom:8px}
.field-row{display:grid;grid-template-columns:minmax(120px,1fr) 110px minmax(120px,1fr) auto;gap:8px;align-items:center;margin-bottom:8px}
.hint{color:var(--el-text-color-secondary);font-size:12px;margin:4px 0 0}
@media(max-width:760px){.api-layout{grid-template-columns:minmax(0,1fr)}.api-type-list{grid-template-columns:repeat(auto-fit,minmax(140px,1fr))}.field-row{grid-template-columns:minmax(0,1fr)}}
</style>
