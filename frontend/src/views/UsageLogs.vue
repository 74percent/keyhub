<script setup lang="ts">
import {computed, reactive, ref} from 'vue'
import PageHeader from '../components/PageHeader.vue'
import BaseDialog from '../components/BaseDialog.vue'
import {usageLogs, logCustomerOptions, type UsageLog} from '../services/usage-logs'

const customers = computed(() => logCustomerOptions())
const emptyQuery = () => ({keyword: '', from: '', to: '', customerName: '', result: ''})
const query = reactive(emptyQuery())
const applied = ref(emptyQuery())
const error = ref('')
const page = ref(1), pageSize = ref(20)
const selectedIds = ref<string[]>([])
const table = ref<{ clearSelection(): void }>()

const rows = computed(() => {
  const q = applied.value
  const term = q.keyword.trim().toLowerCase()
  return usageLogs.value.filter(log => {
    if (term && ![log.keyPreview, log.customerName, log.customerNote].some(v => v.toLowerCase().includes(term))) return false
    if (q.customerName && log.customerName !== q.customerName) return false
    if (q.result && log.result !== q.result) return false
    const day = log.syncedAt.slice(0, 10)
    if (q.from && day < q.from) return false
    if (q.to && day > q.to) return false
    return true
  })
})
const pageCount = computed(() => Math.max(1, Math.ceil(rows.value.length / pageSize.value)))
const paged = computed(() => rows.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value))
function clearSelection() { selectedIds.value = []; table.value?.clearSelection() }
function search() {
  if (query.from && query.to && query.from > query.to) { error.value = '开始时间不能晚于结束时间'; return }
  error.value = ''
  applied.value = {...query, keyword: query.keyword.trim()}
  page.value = 1
  clearSelection()
}
function resetFilters() {
  Object.assign(query, emptyQuery())
  applied.value = emptyQuery()
  error.value = ''
  page.value = 1
  clearSelection()
}

const rawRow = ref<UsageLog | null>(null)
const rawOpen = computed({get: () => rawRow.value !== null, set: value => { if (!value) rawRow.value = null }})
function openRaw(row: UsageLog) { rawRow.value = row }
function openSelectedRaw() {
  if (selectedIds.value.length !== 1) return
  const row = usageLogs.value.find(log => log.id === selectedIds.value[0])
  if (row) rawRow.value = row
}
</script>

<template>
  <div class="work usage-logs">
    <PageHeader title="跑量日志" />
    <section class="panel">
      <form class="log-filters" @submit.prevent="search">
        <el-input v-model="query.keyword" aria-label="密钥/客户名" placeholder="密钥/客户名" clearable />
        <el-input v-model="query.from" aria-label="开始时间" placeholder="开始时间" type="date" />
        <el-input v-model="query.to" aria-label="结束时间" placeholder="结束时间" type="date" />
        <el-select v-model="query.customerName" aria-label="客户" placeholder="客户" clearable>
          <el-option v-for="name in customers" :key="name" :label="name" :value="name" />
        </el-select>
        <el-select v-model="query.result" aria-label="结果" placeholder="全部结果" clearable>
          <el-option label="成功" value="成功" /><el-option label="失败" value="失败" />
        </el-select>
        <div class="filter-actions"><el-button type="primary" native-type="submit">搜索</el-button><el-button @click="resetFilters">重置</el-button></div>
      </form>
      <p v-if="error" role="alert">{{ error }}</p>
      <div class="log-toolbar">
        <el-button :disabled="selectedIds.length !== 1" @click="openSelectedRaw">查看原始响应</el-button>
        <span class="hint">共 {{ rows.length }} 条 · 已选 {{ selectedIds.length }} 条</span>
        <el-select v-model.number="pageSize" aria-label="每页条数" style="width:90px;margin-left:auto" @change="page = 1">
          <el-option :value="10" label="10" /><el-option :value="20" label="20" /><el-option :value="50" label="50" />
        </el-select>
      </div>
      <el-table ref="table" :data="paged" row-key="id" empty-text="暂无数据" @selection-change="(items: UsageLog[]) => selectedIds = items.map(item => item.id)">
        <el-table-column type="selection" width="48" />
        <el-table-column prop="syncedAt" label="同步时间" min-width="150" />
        <el-table-column prop="customerName" label="客户" min-width="120" />
        <el-table-column prop="customerNote" label="客户说明" min-width="150" />
        <el-table-column prop="keyPreview" label="密钥" min-width="130" />
        <el-table-column prop="remoteChannel" label="远端渠道" min-width="130" />
        <el-table-column prop="result" label="结果" min-width="80" />
        <el-table-column prop="usage" label="跑量" min-width="80" />
        <el-table-column prop="http" label="HTTP" min-width="80" />
        <el-table-column prop="reason" label="失败原因" min-width="160" />
        <el-table-column label="操作" min-width="130">
          <template #default="{row}"><el-button link type="primary" @click="openRaw(row)">原始响应</el-button></template>
        </el-table-column>
      </el-table>
      <div class="log-pager">
        <el-button :disabled="page <= 1" @click="page--">上一页</el-button><span>第 {{ page }} / {{ pageCount }} 页</span><el-button :disabled="page >= pageCount" @click="page++">下一页</el-button>
      </div>
    </section>

    <BaseDialog v-model="rawOpen" :title="rawRow ? `原始响应 · ${rawRow.id}` : '原始响应'">
      <pre v-if="rawRow" class="raw-json">{{ rawRow.rawResponse }}</pre>
      <p class="hint">本地 Mock 响应文本，仅演示字段，不包含真实密钥或上游响应。</p>
    </BaseDialog>
  </div>
</template>

<style scoped>
.log-filters{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px 12px;margin-bottom:10px}
.log-filters>*{min-width:0}
.filter-actions{display:flex;gap:8px;align-items:center}
.log-toolbar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px}
.log-pager{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:12px;color:var(--el-text-color-secondary)}
.hint{color:var(--el-text-color-secondary);font-size:12px;margin:4px 0 0}
.raw-json{margin:0 0 10px;white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;background:var(--el-fill-color-light);padding:12px;border-radius:4px}
@media(max-width:700px){.log-filters{grid-template-columns:minmax(0,1fr)}}
</style>
