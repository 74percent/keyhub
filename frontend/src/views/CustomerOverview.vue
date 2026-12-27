<script setup lang="ts">
import {computed, reactive, ref} from 'vue'
import PageHeader from '../components/PageHeader.vue'
import BaseDialog from '../components/BaseDialog.vue'
import ViewTabs from '../components/ViewTabs.vue'
import {customerStore, type CustomerRecord} from '../services/customers'
import {channels} from '../services/channels'

const page = ref(1), pageSize = ref(20)
const rows = computed(() => customerStore.value.customers)
const pageCount = computed(() => Math.max(1, Math.ceil(rows.value.length / pageSize.value)))
const paged = computed(() => rows.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value))

const dataRow = ref<CustomerRecord | null>(null)
const dataOpen = computed({get: () => dataRow.value !== null, set: value => { if (!value) dataRow.value = null }})
const dataTabs = [{key: 'usage', label: '使用日志'}, {key: 'channels', label: '渠道'}]
const dataTab = ref('usage')
const logSearch = ref('')
const appliedSearch = ref('')
const logPage = ref(1)
const channelSearch = ref(''), channelModel = ref(''), channelGroup = ref('')
const channelApplied = reactive({keyword: '', model: '', group: ''})
const channelSortDesc = ref(false)
const channelPage = ref(1)

function openData(row: CustomerRecord) {
  dataRow.value = row
  dataTab.value = 'usage'
  logSearch.value = ''
  appliedSearch.value = ''
  logPage.value = 1
}
const customerMapping: Record<string, string> = {'1': 'demo-a', '2': 'demo-b'}
const usageRows = computed(() => {
  if (!dataRow.value) return []
  const term = appliedSearch.value.trim().toLowerCase()
  const all = [
    {time: '2026-07-01 10:00', channel: dataRow.value.name + ' 演示渠道', user: 'demo-user', token: 'DEMO-••••-' + dataRow.value.id, model: 'demo-chat', stream: '否', tokens: 100, cost: '4.00', duration: '120ms', detail: '—'},
    {time: '2026-07-02 09:00', channel: '演示渠道 B', user: 'demo-user', token: 'DEMO-••••-B', model: 'demo-vision', stream: '是', tokens: 50, cost: '2.00', duration: '80ms', detail: '—'},
  ]
  return all.filter(row => !term || [row.channel, row.user, row.token, row.model].some(value => value.toLowerCase().includes(term)))
})
const channelRows = computed(() => {
  if (!dataRow.value) return []
  const mapped = customerMapping[dataRow.value.id]
  if (!mapped) return []
  const term = channelApplied.keyword.trim().toLowerCase()
  const list = channels.value.filter(row => row.customerId === mapped).filter(row => {
    if (term && !String(row.id).toLowerCase().includes(term) && !row.name.toLowerCase().includes(term)) return false
    if (channelApplied.model.trim() && !row.models.toLowerCase().includes(channelApplied.model.trim().toLowerCase())) return false
    if (channelApplied.group.trim() && !'默认分组'.includes(channelApplied.group.trim())) return false
    return true
  }).map(row => ({id: row.id, name: row.name, type: 'NewAPI', status: row.status, disabledReason: row.enabled ? '—' : '演示停用', group: '默认分组', priority: row.priority, weight: row.weight, used: row.calls + ' / —', successRate: '—', createdAt: row.createdAt, response: '—', lastTest: row.syncedAt}))
  return [...list].sort((a, b) => channelSortDesc.value ? String(b.id).localeCompare(String(a.id)) : String(a.id).localeCompare(String(b.id)))
})
function searchChannels() { Object.assign(channelApplied, {keyword: channelSearch.value, model: channelModel.value, group: channelGroup.value}); channelPage.value = 1 }
function resetChannels() { channelSearch.value = ''; channelModel.value = ''; channelGroup.value = ''; Object.assign(channelApplied, {keyword: '', model: '', group: ''}); channelPage.value = 1 }
function searchLogs() { appliedSearch.value = logSearch.value; logPage.value = 1 }
function resetLogs() { logSearch.value = ''; appliedSearch.value = ''; logPage.value = 1 }
</script>

<template>
  <div class="work customer-overview">
    <PageHeader title="客户查看" />
    <section class="panel">
      <p class="count">共 {{ rows.length }} 条</p>
      <el-table :data="paged" row-key="id" empty-text="暂无数据">
        <el-table-column prop="name" label="客户" min-width="160" />
        <el-table-column label="操作" min-width="100">
          <template #default="{row}"><el-button link type="primary" @click="openData(row)">数据</el-button></template>
        </el-table-column>
      </el-table>
      <div class="overview-pager">
        <el-button :disabled="page <= 1" @click="page--">上一页</el-button><span>第 {{ page }} / {{ pageCount }} 页</span><el-button :disabled="page >= pageCount" @click="page++">下一页</el-button>
        <el-select v-model.number="pageSize" aria-label="每页条数" style="width:90px" @change="page = 1"><el-option :value="10" label="10" /><el-option :value="20" label="20" /><el-option :value="50" label="50" /></el-select>
      </div>
    </section>

    <BaseDialog v-model="dataOpen" :title="dataRow ? '数据 - 客户#' + dataRow.id : '数据'">
      <template v-if="dataOpen">
      <ViewTabs :tabs="dataTabs" :model-value="dataTab" @update:model-value="dataTab = $event" />
      <template v-if="dataTab === 'usage'">
        <div class="usage-tools">
          <el-input v-model="logSearch" aria-label="搜索" placeholder="搜索" clearable />
          <el-button @click="searchLogs">搜索</el-button>
          <el-button @click="resetLogs">重置</el-button>
        </div>
        <el-table :data="usageRows" row-key="token" empty-text="暂无数据">
          <el-table-column prop="time" label="时间" min-width="140" />
          <el-table-column prop="channel" label="渠道" min-width="140" />
          <el-table-column prop="user" label="用户" min-width="100" />
          <el-table-column prop="token" label="令牌" min-width="120" />
          <el-table-column prop="model" label="模型" min-width="100" />
          <el-table-column prop="stream" label="流" min-width="60" />
          <el-table-column prop="tokens" label="Tokens" min-width="80" />
          <el-table-column prop="cost" label="费用" min-width="80" />
          <el-table-column prop="duration" label="耗时" min-width="80" />
          <el-table-column prop="detail" label="详情" min-width="80" />
        </el-table>
        <div class="usage-pager">
          <el-button :disabled="logPage <= 1" @click="logPage--">上一页</el-button><span>第 1 / 1 页</span><el-button disabled>下一页</el-button>
        </div>
        <p class="hint">本地 Mock 使用日志，仅演示字段，不含真实客户或令牌数据。</p>
      </template>
      <template v-else>
        <div class="channel-tools">
          <el-input v-model="channelSearch" aria-label="按名称、ID 或密钥筛选" placeholder="按名称、ID 或密钥筛选" clearable />
          <el-input v-model="channelModel" aria-label="按模型筛选" placeholder="按模型筛选" clearable />
          <el-input v-model="channelGroup" aria-label="分组" placeholder="分组" clearable />
          <el-button @click="searchChannels">搜索</el-button>
          <el-button @click="resetChannels">重置</el-button>
          <el-button @click="channelSortDesc = !channelSortDesc">按 ID 排序</el-button>
        </div>
        <el-table :data="channelRows" row-key="id" empty-text="暂无渠道">
          <el-table-column prop="id" label="ID" min-width="90" />
          <el-table-column prop="name" label="名称" min-width="140" />
          <el-table-column prop="type" label="类型" min-width="90" />
          <el-table-column prop="status" label="状态" min-width="90" />
          <el-table-column prop="disabledReason" label="禁用原因" min-width="110" />
          <el-table-column prop="group" label="分组" min-width="90" />
          <el-table-column prop="priority" label="优先级" min-width="80" />
          <el-table-column prop="weight" label="权重" min-width="80" />
          <el-table-column prop="used" label="已使用 / 剩余" min-width="120" />
          <el-table-column prop="successRate" label="成功率" min-width="80" />
          <el-table-column prop="createdAt" label="创建时间" min-width="110" />
          <el-table-column prop="response" label="响应" min-width="90" />
          <el-table-column prop="lastTest" label="上次测试" min-width="140" />
        </el-table>
        <div class="usage-pager">
          <el-button disabled>上一页</el-button><span>第 1 / 1 页</span><el-button disabled>下一页</el-button>
        </div>
        <p class="hint">本地 Mock 渠道预览；真实渠道行内容未复制。</p>
      </template>
      </template>
    </BaseDialog>
  </div>
</template>

<style scoped>
.count{color:var(--el-text-color-secondary);font-size:12px;margin:0 0 10px}
.overview-pager,.usage-pager{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:12px;color:var(--el-text-color-secondary)}
.usage-tools{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:8px;margin-bottom:10px}
.channel-tools{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-bottom:10px}
.hint{color:var(--el-text-color-secondary);font-size:12px;margin:10px 0 0}
@media(max-width:600px){.usage-tools{grid-template-columns:minmax(0,1fr)}}
</style>
