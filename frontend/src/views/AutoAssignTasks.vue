<script setup lang="ts">
import {computed, reactive, ref} from 'vue'
import {ElMessage} from 'element-plus'
import PageHeader from '../components/PageHeader.vue'
import FormDialog from '../components/FormDialog.vue'
import BaseDialog from '../components/BaseDialog.vue'
import {keyTypes, suppliers} from '../services/inventory'
import {
  autoTaskStore, ruleCustomers, taskStatuses, cancelSelectedTasks, retrySelectedTasks, toggleTaskPaused, resolveTask, type AutoTask,
} from '../services/auto-assign'

const emptyQuery = () => ({keyword: '', from: '', to: '', status: '', keyType: '', customerId: '', supplier: ''})
const query = reactive(emptyQuery())
const applied = ref(emptyQuery())
const filterError = ref('')
const page = ref(1), pageSize = ref(20)
const selectedIds = ref<string[]>([])
const table = ref<{ clearSelection(): void }>()

const rows = computed(() => {
  const q = applied.value
  const term = q.keyword.trim().toLowerCase()
  return autoTaskStore.value.rows.filter(row => {
    if (term && ![row.preview, row.customerName, row.id].some(v => v.toLowerCase().includes(term))) return false
    const day = row.enqueuedAt.slice(0, 10)
    if (q.from && day < q.from) return false
    if (q.to && day > q.to) return false
    if (q.status && row.status !== q.status) return false
    if (q.keyType && row.keyType !== q.keyType) return false
    if (q.customerId && row.customerId !== q.customerId) return false
    if (q.supplier && row.supplier !== q.supplier) return false
    return true
  })
})
const pagedRows = computed(() => rows.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value))
const pageCount = computed(() => Math.max(1, Math.ceil(rows.value.length / pageSize.value)))

function clearSelection() { selectedIds.value = []; table.value?.clearSelection() }
function search() {
  if (query.from && query.to && query.from > query.to) { filterError.value = '开始时间不能晚于结束时间'; return }
  filterError.value = ''
  applied.value = {...query, keyword: query.keyword.trim()}
  page.value = 1
  clearSelection()
}
function reset() {
  Object.assign(query, emptyQuery())
  applied.value = emptyQuery()
  filterError.value = ''
  page.value = 1
  clearSelection()
}
function togglePause() {
  toggleTaskPaused()
  filterError.value = ''
  clearSelection()
  ElMessage.success(autoTaskStore.value.paused ? '已暂停处理（本地 Mock 队列）' : '已恢复处理（本地 Mock 队列）')
}
function cancelSelected() {
  filterError.value = ''
  try {
    const count = cancelSelectedTasks(selectedIds.value)
    ElMessage.success(`已取消 ${count} 条待交付任务（本地 Mock）`)
    clearSelection()
  } catch (error) { filterError.value = error instanceof Error ? error.message : '操作失败' }
}
function cancelRow(row: AutoTask) {
  filterError.value = ''
  try { cancelSelectedTasks([row.id]); ElMessage.success('任务已取消（本地 Mock）') }
  catch (error) { filterError.value = error instanceof Error ? error.message : '操作失败' }
}
function retryRow(row: AutoTask) {
  filterError.value = ''
  try { retrySelectedTasks([row.id]); ElMessage.success('任务已重新入队（本地 Mock）') }
  catch (error) { filterError.value = error instanceof Error ? error.message : '操作失败' }
}

const detailTask = ref<AutoTask | null>(null)
const detailOpen = computed({get: () => detailTask.value !== null, set: v => { if (!v) detailTask.value = null }})
function openDetail(row: AutoTask) { detailTask.value = row }

const resolveOpen = ref(false), resolveError = ref(''), resolveRow = ref<AutoTask | null>(null), resolveResponse = ref('成功')
const resolveOptions = computed(() => resolveRow.value?.status === '待核对' ? ['回查成功', '仍未知'] : ['成功', '失败', '超时'])
function openResolve(row: AutoTask) {
  resolveRow.value = row
  resolveResponse.value = row.status === '待核对' ? '回查成功' : '成功'
  resolveError.value = ''
  resolveOpen.value = true
}
function saveResolve() {
  if (!resolveRow.value) return
  resolveError.value = ''
  try {
    resolveTask(resolveRow.value.id, resolveResponse.value)
    resolveOpen.value = false
    ElMessage.success('任务处理结果已记录到本地 Mock')
  } catch (error) { resolveError.value = error instanceof Error ? error.message : '处理失败' }
}
</script>

<template>
  <div class="work auto-tasks">
    <PageHeader title="自动分配任务" />
    <section class="panel">
      <form class="task-query" @submit.prevent="search">
        <el-input v-model="query.keyword" aria-label="密钥预览/客户关键字" placeholder="密钥预览/客户关键字" clearable />
        <el-input v-model="query.from" aria-label="开始时间" placeholder="开始时间" type="date" />
        <el-input v-model="query.to" aria-label="结束时间" placeholder="结束时间" type="date" />
        <el-select v-model="query.status" aria-label="状态" placeholder="状态" clearable>
          <el-option v-for="s in taskStatuses" :key="s" :label="s" :value="s" />
        </el-select>
        <el-select v-model="query.keyType" aria-label="密钥类型" placeholder="密钥类型" clearable>
          <el-option v-for="t in keyTypes" :key="t" :label="t" :value="t" />
        </el-select>
        <el-select v-model="query.customerId" aria-label="客户" placeholder="客户" clearable>
          <el-option v-for="c in ruleCustomers" :key="c.id" :label="c.name" :value="c.id" />
        </el-select>
        <el-select v-model="query.supplier" aria-label="供应商" placeholder="供应商" clearable>
          <el-option v-for="s in suppliers" :key="s" :label="s" :value="s" />
        </el-select>
      </form>
      <p v-if="filterError" role="alert">{{ filterError }}</p>
      <div class="task-actions">
        <el-button @click="togglePause">{{ autoTaskStore.paused ? '恢复处理' : '暂停处理' }}</el-button>
        <el-button type="primary" native-type="button" @click="search">搜索</el-button>
        <el-button @click="reset">重置</el-button>
        <el-button :disabled="!selectedIds.length" @click="cancelSelected">取消选中（{{ selectedIds.length }}）</el-button>
        <span class="task-count">共 {{ rows.length }} 条</span>
      </div>
      <el-table ref="table" :data="pagedRows" row-key="id" empty-text="暂无数据" @selection-change="(items: AutoTask[]) => selectedIds = items.map(item => item.id)">
        <el-table-column type="selection" width="48" />
        <el-table-column prop="status" label="状态" min-width="100" />
        <el-table-column prop="keyType" label="密钥类型" min-width="120" />
        <el-table-column prop="preview" label="密钥预览" min-width="130" />
        <el-table-column prop="customerName" label="客户" min-width="120" />
        <el-table-column prop="channelId" label="客渠 ID" min-width="130" />
        <el-table-column prop="params" label="本次分配参数" min-width="180" />
        <el-table-column prop="supplier" label="供应商" min-width="130" />
        <el-table-column prop="enqueuedAt" label="入队时间" min-width="150" />
        <el-table-column prop="finishedAt" label="完成时间" min-width="150" />
        <el-table-column prop="delayReason" label="延时原因" min-width="150" />
        <el-table-column prop="nextRunAt" label="下次执行" min-width="150" />
        <el-table-column prop="message" label="任务消息" min-width="180" />
        <el-table-column label="操作" min-width="230" fixed="right">
          <template #default="{row}">
            <el-button link type="primary" @click="openDetail(row)">详情</el-button>
            <el-button v-if="row.status === '待交付' || row.status === '失败'" link type="primary" @click="openResolve(row)">处理</el-button>
            <el-button v-if="row.status === '待核对'" link type="primary" @click="openResolve(row)">回查</el-button>
            <el-button v-if="row.status === '待交付'" link type="primary" @click="cancelRow(row)">取消</el-button>
            <el-button v-if="row.status === '失败' || row.status === '已取消'" link type="primary" @click="retryRow(row)">重试</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="task-pager">
        <el-select v-model.number="pageSize" aria-label="每页条数" style="width:84px" @change="page = 1">
          <el-option :value="10" label="10" /><el-option :value="20" label="20" /><el-option :value="50" label="50" />
        </el-select>
        <el-button :disabled="page <= 1" @click="page--">上一页</el-button>
        <span>第 {{ page }} / {{ pageCount }} 页</span>
        <el-button :disabled="page >= pageCount" @click="page++">下一页</el-button>
      </div>
    </section>

    <BaseDialog v-model="detailOpen" :title="detailTask ? `任务详情 · ${detailTask.id}` : '任务详情'">
      <dl v-if="detailTask" class="task-detail">
        <dt>状态</dt><dd>{{ detailTask.status }}</dd>
        <dt>密钥类型</dt><dd>{{ detailTask.keyType }}</dd>
        <dt>密钥预览</dt><dd>{{ detailTask.preview }}</dd>
        <dt>客户</dt><dd>{{ detailTask.customerName }}</dd>
        <dt>客渠 ID</dt><dd>{{ detailTask.channelId }}</dd>
        <dt>本次分配参数</dt><dd>{{ detailTask.params }}</dd>
        <dt>供应商</dt><dd>{{ detailTask.supplier }}</dd>
        <dt>入队时间</dt><dd>{{ detailTask.enqueuedAt }}</dd>
        <dt>完成时间</dt><dd>{{ detailTask.finishedAt }}</dd>
        <dt>延时原因</dt><dd>{{ detailTask.delayReason }}</dd>
        <dt>下次执行</dt><dd>{{ detailTask.nextRunAt }}</dd>
        <dt>任务消息</dt><dd>{{ detailTask.message }}</dd>
      </dl>
    </BaseDialog>

    <FormDialog v-model="resolveOpen" :title="resolveRow?.status === '待核对' ? `回查任务 · ${resolveRow?.id}` : `处理任务 · ${resolveRow?.id}`" :error="resolveError" submit-label="执行" @submit="saveResolve">
      <el-form-item label="模拟站点响应">
        <el-select v-model="resolveResponse" aria-label="模拟站点响应">
          <el-option v-for="item in resolveOptions" :key="item" :label="item" :value="item" />
        </el-select>
      </el-form-item>
      <p class="hint">仅更新本地 Mock 任务状态，不访问远端站点。</p>
    </FormDialog>
  </div>
</template>

<style scoped>
.task-query{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px 12px;margin-bottom:12px}
.task-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px}
.task-actions .el-button+.el-button{margin-left:0}
.task-count{margin-left:auto;color:var(--el-text-color-secondary);font-size:12px}
.task-pager{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:12px;color:var(--el-text-color-secondary)}
.hint{color:var(--el-text-color-secondary);font-size:12px;margin:4px 0 0}
.task-detail{display:grid;grid-template-columns:150px minmax(0,1fr);gap:6px 12px;margin:0}
.task-detail dt{color:var(--el-text-color-secondary)}.task-detail dd{margin:0;overflow-wrap:anywhere}
</style>
