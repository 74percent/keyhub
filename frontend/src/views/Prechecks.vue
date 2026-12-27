<script setup lang="ts">
import {computed, reactive, ref, watch} from 'vue'
import {useRoute, useRouter} from 'vue-router'
import {ElMessage} from 'element-plus'
import PageHeader from '../components/PageHeader.vue'
import ViewTabs from '../components/ViewTabs.vue'
import BaseDialog from '../components/BaseDialog.vue'
import {keyTypes} from '../services/inventory'
import {precheckSettings, precheckTasks, parseSampleFile, submitPrecheck, savePrecheckSettings, importPrecheckTask, batchImportPrecheck, deletePrecheckTasks, type PrecheckTask, type PrecheckSettings} from '../services/precheck'

const route = useRoute()
const router = useRouter()
const tabs = [
  {key: 'workbench', label: '预检工作台'},
  {key: 'tasks', label: '检测任务'},
  {key: 'config', label: '检测配置'},
]
const activeTab = computed(() => route.path === '/prechecks/settings' ? 'config' : route.query.tab === 'tasks' ? 'tasks' : 'workbench')
const pageTitle = computed(() => activeTab.value === 'config' ? '检测配置' : activeTab.value === 'tasks' ? '检测任务' : '预检工作台')
function selectTab(key: string) {
  if (key === 'config') router.push('/prechecks/settings')
  else if (key === 'tasks') router.push({path: '/prechecks', query: {tab: 'tasks'}})
  else router.push('/prechecks')
}

/* Workbench */
const sources = ['演示管理员', '演示运营']
const form = reactive({
  source: '演示管理员',
  keyType: 'VertexGemini',
  mode: 'single' as 'single' | 'all',
  models: [] as string[],
  proxy: '',
})
const submitError = ref('')
const fileInput = ref<HTMLInputElement>()
const fileName = ref('')
const samples = ref<string[]>([])

function configuredModels(type: string) {
  return (precheckSettings.value.configs.find(c => c.type === type)?.models ?? '')
    .split(/[,，\n]/).map(v => v.trim()).filter(Boolean)
}
function modelOptions(type: string) {
  const builtin = type === 'VertexGemini' ? ['gemini-4-carbon', 'gemini-4-lite'] : type === 'VertexClaude' ? ['mock-claude'] : [type === 'AiStudio' ? 'mock-aistudio' : 'mock-default']
  return [...new Set([...configuredModels(type), ...builtin])]
}
const modelChoices = computed(() => modelOptions(form.keyType))
const allModelCount = computed(() => {
  const configured = configuredModels(form.keyType).length
  return configured || modelChoices.value.length
})
watch(() => form.keyType, () => { form.models = [] })

async function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  submitError.value = ''
  try {
    const text = await file.text()
    samples.value = parseSampleFile(text, file.name)
    fileName.value = file.name
  } catch (error) {
    samples.value = []
    fileName.value = ''
    submitError.value = error instanceof Error ? error.message : '文件解析失败'
    input.value = ''
  }
}
function submitForm() {
  submitError.value = ''
  try {
    const chosenModels = form.models.length
      ? [...form.models]
      : form.mode === 'all' ? [...modelChoices.value] : modelChoices.value.slice(0, 1)
    const result = submitPrecheck({
      source: form.source,
      keyType: form.keyType,
      mode: form.mode,
      models: chosenModels,
      proxy: form.proxy,
      samples: samples.value,
    })
    ElMessage.success(`已提交 ${result.created} 条本地检测任务`)
    router.push({path: '/prechecks', query: {tab: 'tasks'}})
  } catch (error) { submitError.value = error instanceof Error ? error.message : '提交失败' }
}

/* Tasks */
const taskQuery = reactive({keyword: '', from: '', to: '', autoRefresh: false})
const appliedQuery = ref({keyword: '', from: '', to: ''})
const filtersOpen = ref(true)
const taskStatusFilter = ref('')
const taskError = ref('')
const selectedTaskIds = ref<string[]>([])
const taskTable = ref<{ clearSelection(): void }>()
const taskPage = ref(1)
const pageSize = 20
const taskStatuses = ['排队中', '检测中', '成功', '失败', '跳过'] as const

const filteredTasks = computed(() => {
  const q = appliedQuery.value
  const term = q.keyword.trim().toLowerCase()
  return precheckTasks.value.filter(task => {
    if (taskStatusFilter.value && task.result !== taskStatusFilter.value) return false
    if (term && ![task.preview, task.batch, task.keyType].some(v => v.toLowerCase().includes(term))) return false
    const day = task.submittedAt.slice(0, 10)
    if (q.from && day < q.from) return false
    if (q.to && day > q.to) return false
    return true
  })
})
const pagedTasks = computed(() => filteredTasks.value.slice((taskPage.value - 1) * pageSize, taskPage.value * pageSize))
const taskPageCount = computed(() => Math.max(1, Math.ceil(filteredTasks.value.length / pageSize)))
function statusCount(status: string) { return precheckTasks.value.filter(t => t.result === status).length }
function chipFilter(status: string) {
  taskStatusFilter.value = taskStatusFilter.value === status ? '' : status
  taskPage.value = 1
  clearTaskSelection()
}
function queryTasks() {
  const from = taskQuery.from, to = taskQuery.to
  if (from && to && from > to) { taskError.value = '开始时间不能晚于结束时间'; return }
  taskError.value = ''
  appliedQuery.value = {keyword: taskQuery.keyword.trim(), from, to}
  taskPage.value = 1
  clearTaskSelection()
}
function resetTasks() {
  Object.assign(taskQuery, {keyword: '', from: '', to: '', autoRefresh: false})
  taskStatusFilter.value = ''
  appliedQuery.value = {keyword: '', from: '', to: ''}
  taskError.value = ''
  taskPage.value = 1
  clearTaskSelection()
}
function clearTaskSelection() {
  selectedTaskIds.value = []
  taskTable.value?.clearSelection()
}
function syncTasks(ids = selectedTaskIds.value) {
  taskError.value = ''
  try {
    const count = batchImportPrecheck(ids)
    ElMessage.success(`已同步 ${count} 条到密钥库存（本地 Mock）`)
    clearTaskSelection()
    syncDetailFromStore()
  } catch (error) { taskError.value = error instanceof Error ? error.message : '同步失败' }
}
function deleteTasks(ids = selectedTaskIds.value) {
  taskError.value = ''
  try {
    const count = deletePrecheckTasks(ids)
    ElMessage.success(`已删除 ${count} 条本地检测任务`)
    clearTaskSelection()
    syncDetailFromStore()
  } catch (error) { taskError.value = error instanceof Error ? error.message : '删除失败' }
}
async function copyTasks(ids = selectedTaskIds.value) {
  if (!ids.length) return
  try {
    await navigator.clipboard.writeText(ids.join('\n'))
    ElMessage.success(`已复制 ${ids.length} 个任务 ID`)
  } catch { ElMessage.warning('浏览器未允许复制，未更改所选记录') }
}
function downloadTasks(ids = selectedTaskIds.value) {
  if (!ids.length) return
  const blob = new Blob([ids.map(id => `DEMO-${id}`).join('\n') + '\n'], {type: 'text/plain;charset=utf-8'})
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url; anchor.download = 'precheck-demo-vt.txt'; anchor.click()
  URL.revokeObjectURL(url)
  ElMessage.success('已生成本地 Mock VT 文本（仅演示 ID，不含真实凭据）')
}

/* Task detail */
const detailTask = ref<PrecheckTask | null>(null)
const detailError = ref('')
const detailOpen = computed({get: () => detailTask.value !== null, set: value => { if (!value) detailTask.value = null }})
function syncDetailFromStore() {
  if (detailTask.value) detailTask.value = precheckTasks.value.find(t => t.id === detailTask.value?.id) ?? null
}
function openTask(task: PrecheckTask) {
  detailTask.value = task
  detailError.value = ''
}
function importFromDetail() {
  if (!detailTask.value) return
  detailError.value = ''
  try {
    importPrecheckTask(detailTask.value.id)
    ElMessage.success('已同步到密钥库存（本地 Mock）')
    syncDetailFromStore()
  } catch (error) { detailError.value = error instanceof Error ? error.message : '同步失败' }
}

/* Config */
const settingsDraft = reactive<PrecheckSettings>({
  batchSize: precheckSettings.value.batchSize,
  configs: precheckSettings.value.configs.map(c => ({...c})),
})
const settingsError = ref('')
const settingsOverview = [
  {item: '取任务顺序', value: '按上传批次入队时间，批内按原始行号'},
  {item: '队列扫描间隔', value: '3 秒'},
  {item: '完成后保留时间', value: '24 小时'},
]
const precheckTypeCodes: Record<string, string> = {
  VertexGemini: 'vtg', VertexClaude: 'vtc', AiStudio: 'as', ASOAUTH: 'aso', AzureGPT: 'azg', AzureClaude: 'azc',
  awsb: 'awsb', OaiSmall: 'oaix', OaiBig: 'oaid', ClaudeSmall: 'clax', ClaudeBig: 'clad', OpenRouter: 'or',
  DigitalOcean: 'do', ClaudeEnterprise: 'clae', Opencode: 'oc', VercelClaude: 'vercel_claude',
}
function precheckTypeLabel(type: string) { return `${type} (${precheckTypeCodes[type] ?? type.toLowerCase()})` }
function saveSettings() {
  settingsError.value = ''
  try {
    savePrecheckSettings({batchSize: Number(settingsDraft.batchSize), configs: settingsDraft.configs.map(c => ({...c}))})
    ElMessage.success('检测配置已保存到本地')
  } catch (error) { settingsError.value = error instanceof Error ? error.message : '保存失败' }
}
</script>

<template>
  <div class="work prechecks">
    <PageHeader :title="pageTitle" />
    <ViewTabs :tabs="tabs" :model-value="activeTab" @update:model-value="selectTab" />

    <template v-if="activeTab === 'workbench'">
      <section class="panel">
        <h2>新密钥 · 后台在线检测</h2>
        <p class="hint">提交检测后可关闭页面。在「检测任务」查看结果，人工同步通过项到密钥库存。</p>
        <div class="precheck-form">
          <label>上传来源
            <el-select v-model="form.source" aria-label="上传来源">
              <el-option v-for="s in sources" :key="s" :label="s" :value="s" />
            </el-select>
          </label>
          <label>密钥类型
            <el-select v-model="form.keyType" aria-label="密钥类型">
              <el-option v-for="t in keyTypes" :key="t" :label="t" :value="t" />
            </el-select>
          </label>
          <span>检测模式</span>
          <el-radio-group v-model="form.mode" aria-label="检测模式" class="mode-options">
            <el-radio value="single">单模型检测</el-radio>
            <el-radio value="all">全模型检测（{{ allModelCount }}）</el-radio>
          </el-radio-group>
          <label>模型
            <el-select v-model="form.models" multiple aria-label="模型" placeholder="留空使用该类型的默认模型">
              <el-option v-for="m in modelChoices" :key="m" :label="m" :value="m" />
            </el-select>
          </label>
          <label>代理
            <el-select v-model="form.proxy" aria-label="代理" clearable filterable allow-create default-first-option placeholder="留空直连，或选择/输入代理地址">
              <el-option label="不使用代理" value="" />
              <el-option label="mock-proxy://demo.invalid" value="mock-proxy://demo.invalid" />
            </el-select>
          </label>
          <span>测试样本</span>
          <div class="sample-picker">
            <input ref="fileInput" class="file-input" type="file" accept=".txt,.json" aria-label="测试样本文件" @change="onFileChange" />
            <el-button @click="fileInput?.click()">选择 JSON / TXT 文件</el-button>
            <span class="file-name">{{ fileName || '未选择文件' }}</span>
            <p v-if="samples.length" class="hint">已读取 {{ samples.length }} 个本地演示样本（名称以 demo- 开头）</p>
          </div>
        </div>
        <p v-if="submitError" role="alert">{{ submitError }}</p>
        <div class="ops-actions">
          <el-button type="primary" @click="submitForm">提交后台在线检测</el-button>
        </div>
      </section>
      <section class="panel">
        <h2>已入库密钥 · 后台复检</h2>
        <p class="hint">如需复检已有库存，请先到密钥管理选择库存密钥。</p>
        <el-button @click="router.push('/keys')">前往密钥管理选择库存</el-button>
      </section>
    </template>

    <template v-else-if="activeTab === 'tasks'">
      <section class="panel">
        <div class="task-tools-head">
          <el-button @click="filtersOpen = !filtersOpen">{{ filtersOpen ? '收起筛选' : '展开筛选' }}</el-button>
          <span class="hint">共 {{ filteredTasks.length }} 条</span>
        </div>
        <form v-show="filtersOpen" class="task-filters" @submit.prevent="queryTasks">
          <el-input v-model="taskQuery.keyword" aria-label="搜索密钥预览 / 批次号 / 类型" placeholder="搜索密钥预览 / 批次号 / 类型" clearable />
          <el-input v-model="taskQuery.from" aria-label="开始时间" placeholder="开始时间" type="date" />
          <el-input v-model="taskQuery.to" aria-label="结束时间" placeholder="结束时间" type="date" />
          <el-checkbox v-model="taskQuery.autoRefresh">自动刷新</el-checkbox>
          <el-button type="primary" native-type="submit">查询</el-button>
          <el-button @click="resetTasks">重置</el-button>
        </form>
        <p v-if="taskError" role="alert">{{ taskError }}</p>
        <div class="task-toolbar">
          <el-button :disabled="!selectedTaskIds.length" @click="syncTasks()">批量同步到密钥（{{ selectedTaskIds.length }}）</el-button>
          <el-button :disabled="!selectedTaskIds.length" @click="deleteTasks()">批量删除（{{ selectedTaskIds.length }}）</el-button>
          <el-button :disabled="!selectedTaskIds.length" @click="copyTasks()">批量复制（{{ selectedTaskIds.length }}）</el-button>
          <el-button :disabled="!selectedTaskIds.length" @click="downloadTasks()">批量下载 VT（{{ selectedTaskIds.length }}）</el-button>
        </div>
        <div class="status-chips" aria-label="结果筛选">
          <button v-for="s in taskStatuses" :key="s" type="button" :aria-pressed="taskStatusFilter === s" @click="chipFilter(s)">{{ s }}{{ statusCount(s) }}</button>
        </div>
        <el-table ref="taskTable" :data="pagedTasks" row-key="id" empty-text="暂无数据" @selection-change="(items: PrecheckTask[]) => selectedTaskIds = items.map(t => t.id)">
          <el-table-column type="selection" width="48" />
          <el-table-column prop="id" label="ID" min-width="120" sortable />
          <el-table-column prop="keyType" label="密钥类型" min-width="130" sortable />
          <el-table-column prop="preview" label="密钥预览" min-width="120" />
          <el-table-column prop="taskType" label="任务类型" min-width="120" />
          <el-table-column prop="result" label="结果" min-width="90" sortable />
          <el-table-column prop="syncStatus" label="同步状态" min-width="100" />
          <el-table-column prop="summary" label="通过模型 / 结果摘要" min-width="220" />
          <el-table-column prop="successText" label="成功 / 请求数" min-width="120" />
          <el-table-column prop="info" label="信息 / 失败原因" min-width="180" />
          <el-table-column prop="source" label="上传来源" min-width="120" />
          <el-table-column prop="submitter" label="提交人" min-width="110" />
          <el-table-column prop="batch" label="批次" min-width="100" />
          <el-table-column prop="line" label="行号" min-width="80" sortable />
          <el-table-column prop="submittedAt" label="提交时间" min-width="150" sortable />
          <el-table-column label="操作" min-width="180" fixed="right">
            <template #default="{row}">
              <el-button link type="primary" @click="openTask(row)">明细</el-button>
              <el-button v-if="row.result === '成功' && row.syncStatus === '未同步'" link type="primary" @click="syncTasks([row.id])">同步到库存</el-button>
            </template>
          </el-table-column>
        </el-table>
        <div class="task-pager">
          <el-button :disabled="taskPage <= 1" @click="taskPage--">上一页</el-button><span>第 {{ taskPage }} / {{ taskPageCount }} 页</span><el-button :disabled="taskPage >= taskPageCount" @click="taskPage++">下一页</el-button>
        </div>
      </section>
    </template>

    <template v-else>
      <section class="panel">
        <el-table :data="settingsOverview" row-key="item" class="overview-table">
          <el-table-column prop="item" label="设置项" min-width="160" />
          <el-table-column prop="value" label="当前值" min-width="280" />
        </el-table>
        <el-form label-position="top" class="config-form">
          <el-form-item label="预检批量大小（把）">
            <el-input v-model="settingsDraft.batchSize" aria-label="预检批量大小（把）" type="number" />
          </el-form-item>
        </el-form>
        <el-table :data="settingsDraft.configs" row-key="type">
          <el-table-column label="密钥类型" min-width="200"><template #default="{row}">{{ precheckTypeLabel(row.type) }}</template></el-table-column>
          <el-table-column label="模型" min-width="220"><template #default="{row}"><el-input v-model="row.models" :aria-label="`${row.type} 模型`" placeholder="多个模型以逗号分隔" /></template></el-table-column>
          <el-table-column label="代理默认值" min-width="220"><template #default="{row}"><el-input v-model="row.proxy" :aria-label="`${row.type} 代理默认值`" placeholder="留空直连" /></template></el-table-column>
          <el-table-column label="最低 V 等级" min-width="150"><template #default="{row}"><el-input v-model="row.minV" :aria-label="`${row.type} 最低 V 等级`" placeholder="例如 V1" /></template></el-table-column>
        </el-table>
        <p v-if="settingsError" role="alert">{{ settingsError }}</p>
        <div class="ops-actions"><el-button type="primary" @click="saveSettings">保存配置</el-button></div>
      </section>
    </template>

    <BaseDialog v-model="detailOpen" :title="detailTask ? `检测任务 · ${detailTask.id}` : '检测任务'">
      <template v-if="detailTask">
        <dl class="precheck-detail">
          <dt>密钥类型</dt><dd>{{ detailTask.keyType }}</dd>
          <dt>密钥预览</dt><dd>{{ detailTask.preview }}</dd>
          <dt>任务类型</dt><dd>{{ detailTask.taskType }}</dd>
          <dt>模型</dt><dd>{{ detailTask.models.join('、') || '默认' }}</dd>
          <dt>结果</dt><dd>{{ detailTask.result }}</dd>
          <dt>同步状态</dt><dd>{{ detailTask.syncStatus }}</dd>
          <dt>通过模型 / 结果摘要</dt><dd>{{ detailTask.summary }}</dd>
          <dt>成功 / 请求数</dt><dd>{{ detailTask.successText }}</dd>
          <dt>信息 / 失败原因</dt><dd>{{ detailTask.info }}</dd>
          <dt>上传来源</dt><dd>{{ detailTask.source }}</dd>
          <dt>提交人</dt><dd>{{ detailTask.submitter }}</dd>
          <dt>批次 / 行号</dt><dd>{{ detailTask.batch }} / {{ detailTask.line }}</dd>
          <dt>提交时间</dt><dd>{{ detailTask.submittedAt }}</dd>
        </dl>
        <p v-if="detailError" role="alert">{{ detailError }}</p>
      </template>
      <template #footer>
        <button v-if="detailTask?.result === '成功' && detailTask?.syncStatus === '未同步'" type="button" class="btn primary" @click="importFromDetail">同步到库存</button>
        <button type="button" class="btn" @click="detailOpen = false">关闭</button>
      </template>
    </BaseDialog>
  </div>
</template>

<style scoped>
.hint{color:var(--el-text-color-secondary);font-size:12px;margin:4px 0 0}
.precheck-form{display:grid;grid-template-columns:130px minmax(0,1fr);gap:10px 12px;align-items:center;margin:14px 0;max-width:820px}
.precheck-form>label{display:grid;gap:4px;color:var(--el-text-color-secondary);font-size:13px}
.precheck-form>span{color:var(--el-text-color-secondary);font-size:13px}
.precheck-form :deep(.el-select),.precheck-form :deep(.el-textarea){width:100%}
.mode-options{display:flex;flex-wrap:wrap;gap:8px}
.sample-picker{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.file-input{max-width:100%}
.file-name{color:var(--el-text-color-secondary);font-size:12px;overflow-wrap:anywhere}
.ops-actions{margin-top:14px}
.task-tools-head{display:flex;align-items:center;gap:10px;justify-content:space-between}
.task-filters{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px 12px;align-items:center;margin:12px 0}
.task-filters :deep(.el-checkbox){margin-right:0}
.task-toolbar{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}
.task-toolbar .el-button+.el-button{margin-left:0}
.status-chips{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0 12px}
.status-chips button{border:1px solid var(--el-border-color);background:var(--el-fill-color-blank);color:var(--el-text-color-regular);border-radius:4px;padding:4px 10px;cursor:pointer;font:inherit;font-size:12px}
.status-chips button[aria-pressed=true]{border-color:var(--el-color-primary);color:var(--el-color-primary);background:var(--el-color-primary-light-9)}
.task-pager{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:12px;color:var(--el-text-color-secondary)}
.config-form{max-width:360px}
.precheck-detail{display:grid;grid-template-columns:160px minmax(0,1fr);gap:6px 12px;margin:0}
.precheck-detail dt{color:var(--el-text-color-secondary)}.precheck-detail dd{margin:0;overflow-wrap:anywhere}
@media(max-width:700px){.precheck-form{grid-template-columns:minmax(0,1fr)}.precheck-detail{grid-template-columns:minmax(0,1fr)}}
</style>
