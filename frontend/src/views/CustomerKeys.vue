<script setup lang="ts">
import {computed, reactive, ref} from 'vue'
import {ElMessage} from 'element-plus'
import PageHeader from '../components/PageHeader.vue'
import FormDialog from '../components/FormDialog.vue'
import BaseDialog from '../components/BaseDialog.vue'
import {customers} from '../services/key-allocation'
import {channelKeyLabel, channelStatuses, channels, deleteChannelLocal, updateChannel, type Channel, type ChannelStatus} from '../services/channels'
import {healthOptions, inventoryRows, suppliers} from '../services/inventory'
import {recordChannelUsage} from '../services/usage-logs'

const emptyQuery = () => ({
  customerKeyId: '', keyId: '', keyword: '', channelId: '', name: '', site: '', models: '', from: '', to: '',
  type: '', customerId: '', protocol: '', supplier: '', uploader: '', proxy: '', status: '', enabled: '', alive: '',
})
const query = reactive(emptyQuery())
const applied = ref(emptyQuery())
const filterError = ref('')
const page = ref(1), pageSize = ref(20)
const selectedIds = ref<string[]>([])
const table = ref<{ clearSelection(): void }>()

const typeOptions = computed(() => [...new Set(inventoryRows.value.map(row => row['类型']))])
const uploaderOptions = computed(() => [...new Set(channels.value.map(c => c.uploader).filter(Boolean))])
const proxyOptions = computed(() => [...new Set(channels.value.map(c => c.proxy).filter(Boolean))])
const rows = computed(() => {
  const q = applied.value
  const term = q.keyword.trim().toLowerCase()
  return channels.value.filter(row => {
    const inv = inventoryRows.value.find(r => r.ID === row.keyId)
    const visibleDeleted = ['本地删除', '远端删除'].includes(row.status)
    if (!q.status && visibleDeleted) return false
    if (q.customerKeyId && !row.customerKeyId.toLowerCase().includes(q.customerKeyId.toLowerCase())) return false
    if (q.keyId && !row.keyId.includes(q.keyId)) return false
    if (term && ![channelKeyLabel(row), row.name, row.site].some(v => String(v).toLowerCase().includes(term))) return false
    if (q.channelId && !row.id.toLowerCase().includes(q.channelId.toLowerCase())) return false
    if (q.name && !row.name.toLowerCase().includes(q.name.toLowerCase())) return false
    if (q.site && !row.site.toLowerCase().includes(q.site.toLowerCase())) return false
    if (q.models && !row.models.toLowerCase().includes(q.models.toLowerCase())) return false
    const day = row.createdAt.slice(0, 10)
    if (q.from && day < q.from) return false
    if (q.to && day > q.to) return false
    if (q.type && inv?.['类型'] !== q.type) return false
    if (q.customerId && row.customerId !== q.customerId) return false
    if (q.protocol && row.protocol !== q.protocol) return false
    if (q.supplier && row.supplier !== q.supplier) return false
    if (q.uploader && row.uploader !== q.uploader) return false
    if (q.proxy && row.proxy !== q.proxy) return false
    if (q.status && row.status !== q.status) return false
    if (q.enabled && (q.enabled === '启用') !== row.enabled) return false
    if (q.alive && row.alive !== q.alive) return false
    return true
  })
})
const pagedRows = computed(() => rows.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value))
const selectedRows = computed(() => channels.value.filter(c => selectedIds.value.includes(c.id)))
const pageCount = computed(() => Math.max(1, Math.ceil(rows.value.length / pageSize.value)))

function search() {
  const from = query.from, to = query.to
  if (from && to && from > to) {
    filterError.value = '开始时间不能晚于结束时间'
    return
  }
  filterError.value = ''
  applied.value = { ...query, keyword: query.keyword.trim() }
  page.value = 1
  clearSelection()
}
function reset() {
  Object.assign(query, emptyQuery())
  filterError.value = ''
  applied.value = emptyQuery()
  page.value = 1
  clearSelection()
}
function clearSelection() {
  selectedIds.value = []
  table.value?.clearSelection()
}
function customerName(id: string) {
  return customers.find(c => c.id === id)?.name ?? '—'
}

async function copyIds(kind: 'key' | 'channel') {
  const ids = selectedRows.value.map(row => kind === 'key' ? row.keyId : row.id)
  if (!ids.length) return
  try {
    await navigator.clipboard.writeText(ids.join('\n'))
    ElMessage.success(`已复制 ${ids.length} 个${kind === 'key' ? '密钥' : '客渠'} ID`)
  } catch { ElMessage.warning('浏览器未允许复制，未更改所选记录') }
}

const detailRow = ref<Channel | null>(null)
const detailOpen = computed({
  get: () => detailRow.value !== null,
  set: value => { if (!value) detailRow.value = null },
})
function openDetail(row: Channel) { detailRow.value = channels.value.find(c => c.id === row.id) ?? null }
async function copyDetail() {
  const row = detailRow.value
  if (!row) return
  const lines = [
    `密钥：${channelKeyLabel(row)}`, `客户：${customerName(row.customerId)}`, `客渠id：${row.id}`, `客户密钥id：${row.customerKeyId}`,
    `推送状态：${row.status}`, `远端渠道 ID：${row.remoteId}`, `权重 / 优先级：${row.weight} / ${row.priority}`,
  ]
  try { await navigator.clipboard.writeText(lines.join('\n')); ElMessage.success('已复制客渠详情') }
  catch { ElMessage.warning('浏览器未允许复制，未更改客渠记录') }
}
function addMockCall(row: Channel) {
  const usage = 10
  const callId = 'CALL-' + row.id + '-' + (row.logs.length + 1)
  const inv = inventoryRows.value.find(item => item.ID === row.keyId)
  updateChannel(row.id, {
    logs: [...row.logs, {id: callId, at: '2026-07-02 10:00', usage}],
    calls: row.calls + usage, syncedAt: '2026-07-02 10:00', nextSyncAt: '2026-07-02 10:05', syncStatus: '已同步',
  })
  // Feed the canonical usage-log store so stats and settlement drafts see this call.
  recordChannelUsage({
    channelId: row.id, callId, customerId: row.customerId, keyId: row.keyId, keyType: inv?.['类型'] ?? 'Mock-A',
    supplierName: row.supplier, usage, syncedAt: '2026-07-02 10:00', remoteChannel: row.remoteId, keyPreview: inv?.['密钥'],
  })
  detailRow.value = channels.value.find(c => c.id === row.id) ?? null
  ElMessage.success('本地 Mock 已生成 1 条测试调用并记入跑量日志，不代表真实站点调用')
}

/* Edit one channel (local mock only). */
const editOpen = ref(false), editError = ref(''), editId = ref('')
const editDraft = reactive({name: '', weight: 0, priority: 0, enabled: true, site: '', models: '', proxy: ''})
function openEdit(row: Channel) {
  editId.value = row.id
  Object.assign(editDraft, {name: row.name, weight: row.weight, priority: row.priority, enabled: row.enabled, site: row.site, models: row.models, proxy: row.proxy})
  editError.value = ''
  editOpen.value = true
}
function saveEdit() {
  if (!editDraft.name.trim()) { editError.value = '请填写客渠名称'; return }
  if (!Number.isInteger(Number(editDraft.weight)) || Number(editDraft.weight) < 0 || !Number.isInteger(Number(editDraft.priority))) {
    editError.value = '权重应为非负整数，优先级应为整数'; return
  }
  updateChannel(editId.value, {...editDraft, name: editDraft.name.trim(), weight: Number(editDraft.weight), priority: Number(editDraft.priority)})
  editOpen.value = false
  ElMessage.success('客渠配置已保存到本地')
}

/* Delivery / recheck: mirrors the prototype's server-response mock. */
const deliveryOpen = ref(false), deliveryError = ref(''), deliveryRow = ref<Channel | null>(null), deliveryResponse = ref('成功'), deliveryRemoteId = ref('')
const deliveryManual = computed(() => deliveryRow.value?.method === '人工')
const deliveryOptions = computed(() => deliveryRow.value?.status === '待核对' ? ['回查成功', '仍未知'] : ['成功', '失败', '超时'])
function openDelivery(row: Channel) {
  deliveryRow.value = row
  deliveryResponse.value = row.status === '待核对' ? '回查成功' : '成功'
  deliveryRemoteId.value = ''
  deliveryError.value = ''
  deliveryOpen.value = true
}
function confirmDelivery() {
  const row = deliveryRow.value
  if (!row) return
  try {
    if (deliveryManual.value) {
      const remote = deliveryRemoteId.value.trim()
      if (!/^\d{1,12}$/.test(remote)) throw Error('请输入数字远端渠道 ID')
      if (channels.value.some(c => c.id !== row.id && c.customerId === row.customerId && c.remoteId === remote && ['待交付', '待核对', '已交付'].includes(c.status))) {
        throw Error('该远端 ID 已被当前客户的客渠占用')
      }
      updateChannel(row.id, {status: '已交付', remoteId: remote, message: '人工绑定完成（本地 Mock）'})
    } else {
      const response = deliveryResponse.value
      const status: ChannelStatus = ['成功', '回查成功'].includes(response) ? '已交付' : response === '失败' ? '失败' : '待核对'
      const remoteId = status === '已交付' ? (row.remoteId !== '—' ? row.remoteId : `8${row.keyId}${row.customerId === 'demo-a' ? '1' : '2'}`) : row.remoteId
      updateChannel(row.id, {status, remoteId, message: status === '待核对' ? '等待确认远端结果' : `模拟站点响应：${response}`})
    }
    deliveryOpen.value = false
    ElMessage.success('交付结果已记录到本地 Mock')
  } catch (error) { deliveryError.value = error instanceof Error ? error.message : '本地保存失败' }
}

function syncRow(row: Channel) {
  if (row.status !== '已交付') { ElMessage.warning('仅已交付客渠可同步跑量'); return }
  updateChannel(row.id, {syncStatus: '已同步', syncedAt: '2026-07-02 10:00', nextSyncAt: '2026-07-02 10:05'})
  ElMessage.success('已记录本地同步状态，未访问远端')
}
function retryRow(row: Channel) {
  if (!['失败', '待核对', '已取消'].includes(row.status)) { ElMessage.warning('当前状态无需重推'); return }
  updateChannel(row.id, {status: '待交付', message: '等待本地交付处理'})
  ElMessage.success('已重新进入待交付（本地 Mock）')
}
function removeLocal(row: Channel) {
  deleteChannelLocal(row.id)
  ElMessage.success('已仅删除本地客渠记录，历史调用和账单保留')
}

/* Batch actions: operate on the selected rows only. */
function bulkRepush() {
  const eligible = selectedRows.value.filter(r => ['失败', '待核对', '已取消'].includes(r.status))
  if (!eligible.length) { ElMessage.warning('所选记录没有可重推的状态'); return }
  eligible.forEach(row => updateChannel(row.id, {status: '待交付', message: '等待本地交付处理'}))
  const skipped = selectedRows.value.length - eligible.length
  clearSelection()
  ElMessage.success(`已重推 ${eligible.length} 条${skipped ? `，跳过 ${skipped} 条` : ''}`)
}
function bulkSync() {
  const eligible = selectedRows.value.filter(r => r.status === '已交付')
  if (!eligible.length) { ElMessage.warning('所选记录中没有已交付客渠'); return }
  eligible.forEach(row => updateChannel(row.id, {syncStatus: '已同步', syncedAt: '2026-07-02 10:00', nextSyncAt: '2026-07-02 10:05'}))
  const skipped = selectedRows.value.length - eligible.length
  clearSelection()
  ElMessage.success(`已同步 ${eligible.length} 条${skipped ? `，跳过 ${skipped} 条` : ''}`)
}
function bulkDelete() {
  if (!selectedRows.value.length) return
  const count = selectedRows.value.length
  selectedRows.value.forEach(row => deleteChannelLocal(row.id))
  clearSelection()
  ElMessage.success(`已仅在本地删除 ${count} 条，未操作远端`)
}

const statusOpen = ref(false), statusError = ref(''), bulkStatus = ref<ChannelStatus>('已交付')
function openBulkStatus() {
  if (!selectedRows.value.length) return
  bulkStatus.value = '已交付'; statusError.value = ''
  statusOpen.value = true
}
function saveBulkStatus() {
  try {
    if (!channelStatuses.includes(bulkStatus.value)) throw Error('请选择有效的推送状态')
    selectedRows.value.forEach(row => updateChannel(row.id, {status: bulkStatus.value}))
    statusOpen.value = false
    clearSelection()
    ElMessage.success('所选客渠的本地状态已更新')
  } catch (error) { statusError.value = error instanceof Error ? error.message : '保存失败' }
}

const priorityOpen = ref(false), priorityError = ref('')
const priorityDraft = reactive({weight: 1000, priority: 0})
function openBulkPriority() {
  if (!selectedRows.value.length) return
  priorityDraft.weight = 1000; priorityDraft.priority = 0; priorityError.value = ''
  priorityOpen.value = true
}
function saveBulkPriority() {
  const weight = Number(priorityDraft.weight), priority = Number(priorityDraft.priority)
  if (!Number.isInteger(weight) || weight < 0 || !Number.isInteger(priority)) {
    priorityError.value = '权重应为非负整数，优先级应为整数'; return
  }
  selectedRows.value.forEach(row => updateChannel(row.id, {weight, priority}))
  priorityOpen.value = false
  clearSelection()
  ElMessage.success('所选客渠的权重和优先级已保存到本地')
}
</script>

<template>
  <div class="work customer-keys">
    <PageHeader title="客户密钥管理" />

    <section class="panel">
      <form class="ck-filters" @submit.prevent="search">
        <el-input v-model="query.customerKeyId" aria-label="客户密钥id" placeholder="客户密钥id" clearable />
        <el-input v-model="query.keyId" aria-label="密钥 ID" placeholder="密钥 ID" clearable />
        <el-input v-model="query.keyword" aria-label="密钥/渠道/子站点" placeholder="密钥/渠道/子站点" clearable />
        <el-input v-model="query.channelId" aria-label="客渠id" placeholder="客渠id" clearable />
        <el-input v-model="query.name" aria-label="客渠名称" placeholder="客渠名称" clearable />
        <el-input v-model="query.site" aria-label="客渠站点" placeholder="客渠站点" clearable />
        <el-input v-model="query.models" aria-label="客渠模型" placeholder="客渠模型" clearable />
        <el-input v-model="query.from" aria-label="开始时间" placeholder="开始时间" type="date" />
        <el-input v-model="query.to" aria-label="结束时间" placeholder="结束时间" type="date" />
        <el-select v-model="query.type" aria-label="类型" placeholder="类型" clearable>
          <el-option v-for="option in typeOptions" :key="option" :label="option" :value="option" />
        </el-select>
        <el-select v-model="query.customerId" aria-label="客户" placeholder="客户" clearable>
          <el-option v-for="c in customers" :key="c.id" :label="c.name" :value="c.id" />
        </el-select>
        <el-select v-model="query.protocol" aria-label="外站协议" placeholder="外站协议" clearable>
          <el-option label="NewAPI" value="NewAPI" /><el-option label="手动上 K" value="手动上 K" />
        </el-select>
        <el-select v-model="query.supplier" aria-label="供应商" placeholder="供应商" clearable>
          <el-option v-for="s in suppliers" :key="s" :label="s" :value="s" />
        </el-select>
        <el-select v-model="query.uploader" aria-label="上传人" placeholder="上传人" clearable>
          <el-option v-for="u in uploaderOptions" :key="u" :label="u" :value="u" />
        </el-select>
        <el-select v-model="query.proxy" aria-label="客渠代理" placeholder="客渠代理" clearable>
          <el-option v-for="p in proxyOptions" :key="p" :label="p" :value="p" />
        </el-select>
        <el-select v-model="query.status" aria-label="状态" placeholder="状态" clearable>
          <el-option v-for="s in channelStatuses" :key="s" :label="s" :value="s" />
        </el-select>
        <el-select v-model="query.enabled" aria-label="客渠状态" placeholder="客渠状态" clearable>
          <el-option label="启用" value="启用" /><el-option label="停用" value="停用" />
        </el-select>
        <el-select v-model="query.alive" aria-label="存活状态" placeholder="存活状态" clearable>
          <el-option v-for="h in healthOptions" :key="h" :label="h" :value="h" />
        </el-select>
        <div class="ck-search"><el-button type="primary" native-type="submit">搜索</el-button><el-button @click="reset">重置</el-button></div>
      </form>
      <p v-if="filterError" role="alert">{{ filterError }}</p>
      <p class="count" aria-live="polite">共 {{ rows.length }} 条 · 已选 {{ selectedIds.length }} 条</p>

      <div class="ck-toolbar">
        <el-button :disabled="!selectedIds.length" @click="copyIds('key')">复制密钥 ID</el-button>
        <el-button :disabled="!selectedIds.length" @click="copyIds('channel')">复制客渠 ID</el-button>
        <el-button :disabled="!selectedIds.length" @click="bulkRepush">批量重推</el-button>
        <el-button :disabled="!selectedIds.length" @click="openBulkStatus">批量修改状态</el-button>
        <el-button :disabled="!selectedIds.length" @click="bulkSync">批量同步状态</el-button>
        <el-button :disabled="!selectedIds.length" @click="openBulkPriority">批量权重/优先级</el-button>
        <el-button :disabled="!selectedIds.length" @click="bulkSync">批量同步</el-button>
        <el-button :disabled="!selectedIds.length" @click="bulkDelete">批量删除</el-button>
        <el-button :disabled="!selectedIds.length" @click="bulkDelete">批量删除（不删远端）</el-button>
      </div>

      <el-table ref="table" :data="pagedRows" row-key="id" empty-text="暂无客渠记录" @selection-change="(items: Channel[]) => selectedIds = items.map(item => item.id)">
        <el-table-column type="selection" width="48" />
        <el-table-column label="密钥" min-width="130"><template #default="{row}">{{ channelKeyLabel(row) }}</template></el-table-column>
        <el-table-column prop="alive" label="存活状态" min-width="100" />
        <el-table-column label="客户" min-width="130"><template #default="{row}">{{ customerName(row.customerId) }}</template></el-table-column>
        <el-table-column prop="id" label="客渠id" min-width="130" sortable />
        <el-table-column prop="name" label="客渠名称" min-width="140" sortable />
        <el-table-column prop="calls" label="客渠跑量" min-width="110" sortable />
        <el-table-column prop="weight" label="客渠权重" min-width="110" sortable />
        <el-table-column prop="priority" label="客渠优先级" min-width="120" sortable />
        <el-table-column label="客渠状态" min-width="100"><template #default="{row}">{{ row.enabled ? '启用' : '停用' }}</template></el-table-column>
        <el-table-column prop="syncStatus" label="跑量同步状态" min-width="130" />
        <el-table-column prop="syncedAt" label="跑量更新时间" min-width="150" />
        <el-table-column prop="nextSyncAt" label="下次同步时间" min-width="150" />
        <el-table-column prop="site" label="客渠站点" min-width="160" />
        <el-table-column prop="models" label="客渠模型" min-width="130" />
        <el-table-column prop="proxy" label="客渠代理" min-width="110" />
        <el-table-column prop="createdAt" label="客户密钥创建时间" min-width="150" />
        <el-table-column prop="protocol" label="外站协议" min-width="110" />
        <el-table-column prop="supplier" label="供应商" min-width="130" />
        <el-table-column prop="uploader" label="上传人" min-width="100" />
        <el-table-column prop="customerKeyId" label="客户密钥id" min-width="130" />
        <el-table-column prop="status" label="推送状态" min-width="110" sortable />
        <el-table-column label="操作" min-width="340" fixed="right">
          <template #default="{row}">
            <el-button link type="primary" @click="openDetail(row)">全部信息</el-button>
            <el-button link type="primary" @click="openEdit(row)">编辑</el-button>
            <el-button v-if="row.status !== '已交付'" link type="primary" @click="openDelivery(row)">{{ row.status === '待核对' ? '回查' : '处理' }}</el-button>
            <el-button v-if="row.status === '已交付'" link type="primary" @click="syncRow(row)">同步</el-button>
            <el-button v-if="['失败', '待核对', '已取消'].includes(row.status)" link type="primary" @click="retryRow(row)">重推</el-button>
            <el-button link type="danger" @click="removeLocal(row)">删除</el-button>
            <el-button link type="danger" @click="removeLocal(row)">删除（不删远端）</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="ck-pager">
        <span>共 {{ rows.length }} 条</span>
        <el-select v-model.number="pageSize" aria-label="每页条数" style="width:84px" @change="page=1">
          <el-option :value="10" label="10" /><el-option :value="20" label="20" /><el-option :value="50" label="50" />
        </el-select>
        <el-button :disabled="page <= 1" @click="page--">上一页</el-button>
        <span>第 {{ page }} / {{ pageCount }} 页</span>
        <el-button :disabled="page >= pageCount" @click="page++">下一页</el-button>
      </div>
    </section>

    <BaseDialog v-model="detailOpen" title="全部信息">
      <template v-if="detailRow">
        <dl class="ck-detail">
          <dt>密钥</dt><dd>{{ channelKeyLabel(detailRow) }}</dd>
          <dt>客户</dt><dd>{{ customerName(detailRow.customerId) }}</dd>
          <dt>客户密钥id</dt><dd>{{ detailRow.customerKeyId }}</dd>
          <dt>客渠id</dt><dd>{{ detailRow.id }}</dd>
          <dt>客渠名称</dt><dd>{{ detailRow.name }}</dd>
          <dt>推送状态</dt><dd>{{ detailRow.status }}</dd>
          <dt>客渠状态</dt><dd>{{ detailRow.enabled ? '启用' : '停用' }}</dd>
          <dt>跑量同步状态</dt><dd>{{ detailRow.syncStatus }}</dd>
          <dt>远端渠道 ID</dt><dd>{{ detailRow.remoteId }}</dd>
          <dt>权重 / 优先级</dt><dd>{{ detailRow.weight }} / {{ detailRow.priority }}</dd>
          <dt>客渠站点</dt><dd>{{ detailRow.site }}</dd>
          <dt>客渠模型</dt><dd>{{ detailRow.models }}</dd>
          <dt>客渠代理</dt><dd>{{ detailRow.proxy }}</dd>
        </dl>
        <h3>调用明细</h3>
        <table class="ck-calls">
          <thead><tr><th>调用 ID</th><th>发生时间</th><th>用量</th></tr></thead>
          <tbody>
            <tr v-if="!detailRow.logs.length"><td colspan="3">暂无调用</td></tr>
            <tr v-for="call in detailRow.logs" :key="call.id"><td>{{ call.id }}</td><td>{{ call.at }}</td><td>{{ call.usage }}</td></tr>
          </tbody>
        </table>
      </template>
      <template #footer>
        <button v-if="detailRow?.status === '已交付'" type="button" class="btn primary" @click="addMockCall(detailRow)">生成并同步测试调用</button>
        <button type="button" class="btn" @click="copyDetail">复制</button>
        <button type="button" class="btn" @click="detailOpen = false">关闭</button>
      </template>
    </BaseDialog>

    <FormDialog v-model="editOpen" title="编辑客渠" :error="editError" @submit="saveEdit">
      <el-form-item label="客渠名称"><el-input v-model="editDraft.name" aria-label="客渠名称" /></el-form-item>
      <el-form-item label="客渠权重"><el-input v-model.number="editDraft.weight" type="number" aria-label="客渠权重" /></el-form-item>
      <el-form-item label="客渠优先级"><el-input v-model.number="editDraft.priority" type="number" aria-label="客渠优先级" /></el-form-item>
      <el-form-item label="客渠状态">
        <el-switch v-model="editDraft.enabled" active-text="启用" inactive-text="停用" />
      </el-form-item>
      <el-form-item label="客渠站点"><el-input v-model="editDraft.site" aria-label="客渠站点" /></el-form-item>
      <el-form-item label="客渠模型"><el-input v-model="editDraft.models" aria-label="客渠模型" /></el-form-item>
      <el-form-item label="客渠代理"><el-input v-model="editDraft.proxy" aria-label="客渠代理" /></el-form-item>
    </FormDialog>

    <FormDialog v-model="deliveryOpen" :title="deliveryRow ? `${deliveryRow.status === '待核对' ? '回查' : '处理'}交付 · ${deliveryRow.id}` : '交付处理'" :error="deliveryError" submit-label="执行" @submit="confirmDelivery">
      <p v-if="deliveryRow">客渠：{{ deliveryRow.name }}（{{ customerName(deliveryRow.customerId) }}）</p>
      <el-form-item v-if="deliveryManual" label="远端渠道 ID">
        <el-input v-model="deliveryRemoteId" aria-label="远端渠道 ID" placeholder="输入该站点未占用的数字 ID" />
      </el-form-item>
      <el-form-item v-else label="模拟站点响应">
        <el-select v-model="deliveryResponse" aria-label="模拟站点响应" placeholder="请选择模拟响应">
          <el-option v-for="option in deliveryOptions" :key="option" :label="option" :value="option" />
        </el-select>
      </el-form-item>
      <p class="hint">仅更新本地 Mock 状态，不访问远端站点。</p>
    </FormDialog>

    <FormDialog v-model="statusOpen" title="批量修改状态" :error="statusError" @submit="saveBulkStatus">
      <el-form-item label="推送状态">
        <el-select v-model="bulkStatus" aria-label="推送状态" placeholder="请选择推送状态">
          <el-option v-for="s in channelStatuses" :key="s" :label="s" :value="s" />
        </el-select>
      </el-form-item>
    </FormDialog>

    <FormDialog v-model="priorityOpen" title="批量权重 / 优先级" :error="priorityError" @submit="saveBulkPriority">
      <el-form-item label="权重"><el-input v-model.number="priorityDraft.weight" type="number" aria-label="权重" /></el-form-item>
      <el-form-item label="优先级"><el-input v-model.number="priorityDraft.priority" type="number" aria-label="优先级" /></el-form-item>
    </FormDialog>
  </div>
</template>

<style scoped>
.ck-filters{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px 12px;margin-bottom:12px}
.ck-filters>*{min-width:0}
.ck-search{display:flex;gap:8px;align-items:center}
.ck-toolbar{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px}
.ck-toolbar .el-button+.el-button{margin-left:0}
.count{margin:0 0 10px;color:var(--el-text-color-secondary)}
.ck-pager{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:12px;color:var(--el-text-color-secondary)}
.ck-detail{display:grid;grid-template-columns:120px minmax(0,1fr);gap:6px 12px;margin:0 0 16px}
.ck-detail dt{color:var(--el-text-color-secondary)}.ck-detail dd{margin:0;overflow-wrap:anywhere}
.ck-calls{width:100%;border-collapse:collapse;font-size:13px}.ck-calls th,.ck-calls td{padding:8px 10px;border-bottom:1px solid var(--el-border-color-lighter);text-align:left}
.hint{color:var(--el-text-color-secondary);font-size:12px}
@media(max-width:700px){.ck-filters{grid-template-columns:minmax(0,1fr)}}
</style>
