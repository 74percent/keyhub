<script setup lang="ts">
import {computed, reactive, ref} from 'vue'
import {ElMessage} from 'element-plus'
import PageHeader from '../components/PageHeader.vue'
import FormDialog from '../components/FormDialog.vue'
import BaseDialog from '../components/BaseDialog.vue'
import {allocateSelection, assignments, customers} from '../services/key-allocation'
import {
  inventoryRows as rows, healthOptions, keyTypes, suppliers, uploadInventoryKey, removeInventoryKeys,
  type InventoryRow, type InventoryHealth,
} from '../services/inventory'
import {proxyRows} from '../services/proxies'

// Display-only fixtures: no actual credentials or remote calls.
const columns = ['客户','ID','类型','等级','模型列表','密钥','跑量','面额 / 额度','账号等级','Azure 区域','存活状态','失败原因','跑量同步状态','AS邮箱','子 K','密钥内容','代理','过期时间','创建时间','创建人','修改时间','修改人','供应商管理员','结算条款','操作'] as const
const expiryOptions = ['已过期', '未过期', '有效期未知'] as const
function expiryStatus(timestamp: string, asOf: number) {
  const expires = Date.parse(timestamp)
  if (!Number.isFinite(expires)) return '有效期未知'
  return expires <= asOf ? '已过期' : '未过期'
}
const selectFilters = computed(() => [
  { key: 'type' as const, label: '类型', options: [...new Set(rows.value.map(row => row.类型))] },
  { key: 'model' as const, label: '模型', options: [...new Set(rows.value.flatMap(row => row.模型列表))] },
  { key: 'health' as const, label: '存活状态', options: [...healthOptions] },
  { key: 'supplier' as const, label: '所属供应商', options: [...new Set(rows.value.map(row => row.supplier))] },
  { key: 'syncStatus' as const, label: '跑量同步状态', options: ['同步中', '已结算'] },
  { key: 'expiry' as const, label: '过期状态', options: [...expiryOptions] },
  { key: 'uploader' as const, label: '上传人', options: [...new Set(rows.value.map(row => row['创建人']))] },
])
const emptyQuery=()=>({keyword:'',email:'',min:'',max:'',customerId:'',allocation:'',type:'',model:'',health:'',supplier:'',syncStatus:'',expiry:'',uploader:'',keyIds:'',remainingMin:''})
const customerIdsByKey=computed(()=>{
  const index=new Map(rows.value.map(row=>[row.ID,new Set<string>(row.initialCustomerId?[row.initialCustomerId]:[])]))
  for(const {keyId,customerId} of assignments.value) index.get(keyId)?.add(customerId)
  return index
})
const query=ref(emptyQuery()),applied=ref(emptyQuery()),queryError=ref(''),filtersOpen=ref(true)
const searchedAt=ref(Date.now())
const visibleRows=computed(()=>rows.value.filter(row=>{
  const {keyword,email,min,max,customerId,allocation}=applied.value, amount=row['面额 / 额度']
  if (applied.value.type && row.类型 !== applied.value.type) return false
  if (applied.value.model && !row.模型列表.includes(applied.value.model)) return false
  if (applied.value.health && row.存活状态 !== applied.value.health) return false
  if (applied.value.supplier && row.supplier !== applied.value.supplier) return false
  if (applied.value.syncStatus && row.跑量同步状态 !== applied.value.syncStatus) return false
  if (applied.value.expiry && expiryStatus(row.过期时间, searchedAt.value) !== applied.value.expiry) return false
  if (applied.value.uploader && row['创建人'] !== applied.value.uploader) return false
  const idTerms = applied.value.keyIds.split(/[,，\s]+/).map(v => v.trim()).filter(Boolean)
  if (idTerms.length && !idTerms.includes(row.ID)) return false
  if (applied.value.remainingMin !== '') {
    const expires = Date.parse(row.过期时间)
    if (!Number.isFinite(expires) || (expires - searchedAt.value) / 60000 < Number(applied.value.remainingMin)) return false
  }
  const owners=customerIdsByKey.value.get(row.ID)!
  if(customerId&&!owners.has(customerId))return false
  if(allocation==='assigned'&&!owners.size||allocation==='unassigned'&&owners.size)return false
  return (!keyword||`${row.密钥内容} demo-${row.ID}.txt`.toLowerCase().includes(keyword.toLowerCase()))&&(!email||row['AS邮箱'].toLowerCase().includes(email.toLowerCase()))&&(!min||amount>=Number(min))&&(!max||amount<=Number(max))
}))
function applyQuery(){
  const {keyword,email,min,max}=query.value
  if([min,max].some(v=>v!==''&&(!Number.isFinite(Number(v))||Number(v)<0))||(min!==''&&max!==''&&Number(min)>Number(max))){queryError.value='请填写有效余额范围，最小值不能大于最大值';return}
  if(query.value.remainingMin!==''&&(!Number.isFinite(Number(query.value.remainingMin))||Number(query.value.remainingMin)<0)){queryError.value='剩余至少分钟应为不小于 0 的数字';return}
  searchedAt.value=Date.now();queryError.value='';table.value?.clearSelection();selected.value=[];applied.value={...query.value,keyword:keyword.trim(),email:email.trim(),min,max}
}
function resetQuery(){query.value=emptyQuery();applyQuery()}
const selected = ref<string[]>([])
const table = ref<{clearSelection(): void}>()
const selectedRows = computed(() => rows.value.filter(row => selected.value.includes(row.ID)))

/* Allocation */
const dialogOpen = ref(false), pendingIds = ref<string[]>([]), target = ref(''), error = ref('')
function openAllocation() {
  if (!selected.value.length) return
  pendingIds.value = [...selected.value]; target.value = ''; error.value = ''; dialogOpen.value = true
}
function openRowAssign(row: InventoryRow) {
  pendingIds.value = [row.ID]; target.value = ''; error.value = ''; dialogOpen.value = true
}
function confirmAllocation() {
  if (!dialogOpen.value) return
  try {
    allocateSelection(pendingIds.value, target.value, new Set(rows.value.map(r=>r.ID)))
    dialogOpen.value = false; table.value?.clearSelection(); selected.value = []; ElMessage.success('本地分配已记录，等待交付')
  } catch (e) {
    if (e instanceof DOMException && (e.name === 'QuotaExceededError' || e.name === 'SecurityError')) {
      error.value = '分配未保存。请检查浏览器存储空间和权限后重试；已保留所选密钥和目标客户。'
    } else {
      error.value = e instanceof Error ? e.message : '本地保存失败，请重试'
    }
  }
}

/* Copy and toolbar mock operations */
async function copySelectedIds() {
  const ids = [...selected.value]
  if (!ids.length) return
  try {
    await navigator.clipboard.writeText(ids.join('\n'))
    ElMessage.success(`已复制 ${ids.length} 个库存 ID`)
  } catch { ElMessage.warning('浏览器未允许复制，未更改所选记录') }
}
const uploadOpen = ref(false), uploadError = ref('')
const uploadForm = reactive({supplier: suppliers[0] as string, type: keyTypes[0] as string})
function openUpload() { uploadForm.supplier = suppliers[0]; uploadForm.type = keyTypes[0]; uploadError.value = ''; uploadOpen.value = true }
function submitUpload() {
  uploadError.value = ''
  try {
    const row = uploadInventoryKey(uploadForm.type, uploadForm.supplier)
    uploadOpen.value = false
    ElMessage.success(`已入库 1 条本地演示密钥（ID ${row.ID}），未接收真实凭据`)
  } catch (err) { uploadError.value = err instanceof Error ? err.message : '入库失败' }
}
function runPrecheck() {
  if (!selected.value.length) { ElMessage.warning('请先选择要进行独立预检的密钥'); return }
  selectedRows.value.forEach(row => { row['存活状态'] = '正常' })
  ElMessage.success(`独立预检完成（本地 Mock）：${selectedRows.value.length} 把密钥状态记为正常`)
}
function detectRow(row: InventoryRow) {
  row['存活状态'] = '正常'
  ElMessage.success(`密钥 ${row.ID} 检测完成（本地 Mock，未访问远端）`)
}
const usageOpen = ref(false)
const usageRows = computed(() => selectedRows.value)
function openUsage() {
  if (!selected.value.length) { ElMessage.warning('请先选择要查询用量的密钥'); return }
  usageOpen.value = true
}
const vtOpen = ref(false)
const vtJson = computed(() => JSON.stringify(usableVtRows(), null, 2))
function usableVtRows() { return usageRows.value.map(row => ({id: row.ID, type: row.类型, demo: true, keyPreview: row.密钥})) }
function openVtjson() {
  if (!selected.value.length) { ElMessage.warning('请先选择要生成 vtjson 的密钥'); return }
  vtOpen.value = true
}
async function copyVtjson() {
  try { await navigator.clipboard.writeText(vtJson.value); ElMessage.success('已复制本地 Mock vtjson 文本') }
  catch { ElMessage.warning('浏览器未允许复制，未更改所选记录') }
}
function clearSelection() { table.value?.clearSelection(); selected.value = [] }
function downloadText(filename: string, content: string, mime: string) {
  const blob = new Blob([content], {type: mime})
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url; link.download = filename
  document.body.appendChild(link); link.click(); link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}
function batchSyncUsage() {
  if (!selected.value.length) return
  selectedRows.value.forEach(row => { row['跑量同步状态'] = '已结算' })
  const count = selectedRows.value.length
  clearSelection()
  ElMessage.success('已同步 ' + count + ' 把密钥的跑量状态（本地 Mock，未访问远端）')
}
function concurrentDetect() {
  if (!selected.value.length) return
  selectedRows.value.forEach(row => { row['存活状态'] = '正常' })
  const count = selectedRows.value.length
  clearSelection()
  ElMessage.success('预检并发检测完成：' + count + ' 把密钥记为正常（本地 Mock）')
}
function resetNormal() {
  if (!selected.value.length) return
  selectedRows.value.forEach(row => { row['存活状态'] = '正常'; row['失败原因'] = '—' })
  const count = selectedRows.value.length
  clearSelection()
  ElMessage.success('已重置 ' + count + ' 把密钥为正常（本地 Mock）')
}
async function batchCopyRows() {
  if (!selectedRows.value.length) return
  const text = selectedRows.value.map(row => [row.ID, row.类型, row['密钥'], customerNames(row)].join('\t')).join('\n')
  try { await navigator.clipboard.writeText(text); ElMessage.success('已复制 ' + selectedRows.value.length + ' 条本地演示密钥摘要') }
  catch { ElMessage.warning('浏览器未允许复制，未更改所选记录') }
}
function batchDownloadRows() {
  if (!selectedRows.value.length) return
  const lines = ['ID,类型,存活状态,供应商,跑量,面额 / 额度,客户']
  selectedRows.value.forEach(row => lines.push([row.ID, row.类型, row['存活状态'], row.supplier, row['跑量'], row['面额 / 额度'], customerNames(row)].map(v => '"' + String(v).replace(/"/g, '""') + '"').join(',')))
  downloadText('keys-demo-export.csv', '\ufeff' + lines.join('\n') + '\n', 'text/csv;charset=utf-8')
  ElMessage.success('已下载所选 ' + selectedRows.value.length + ' 条本地演示库存摘要（不含真实凭据）')
}
async function batchCopyVt() {
  if (!selectedRows.value.length) return
  try { await navigator.clipboard.writeText(vtJson.value); ElMessage.success('已复制本地 Mock VT 文本') }
  catch { ElMessage.warning('浏览器未允许复制，未更改所选记录') }
}
function batchDownloadVt() {
  if (!selectedRows.value.length) return
  downloadText('vt-demo.json', vtJson.value + '\n', 'application/json;charset=utf-8')
  ElMessage.success('已下载本地 Mock VT JSON（仅演示字段）')
}

/* Batch dialogs */
const quotaOpen = ref(false), quotaError = ref(''), quotaDraft = ref('' as string | number)
function openQuota() { if (!selected.value.length) return; quotaDraft.value = ''; quotaError.value = ''; quotaOpen.value = true }
function saveQuota() {
  quotaError.value = ''
  const value = Number(quotaDraft.value)
  if (String(quotaDraft.value).trim() === '' || !Number.isFinite(value) || value < 0) { quotaError.value = '新额度应为不小于 0 的数字'; return }
  selectedRows.value.forEach(row => { row['面额 / 额度'] = value })
  quotaOpen.value = false; const count = selectedRows.value.length; clearSelection()
  ElMessage.success('已更新 ' + count + ' 把密钥的额度（本地 Mock）')
}
const modelOpen = ref(false), modelError = ref(''), modelDraft = ref('')
function openBatchModel() { if (!selected.value.length) return; modelDraft.value = 'demo-chat'; modelError.value = ''; modelOpen.value = true }
function saveBatchModel() {
  const models = modelDraft.value.split(/[,，、]/).map(v => v.trim()).filter(Boolean)
  if (!models.length) { modelError.value = '请填写至少一个模型'; return }
  selectedRows.value.forEach(row => { row['模型列表'] = [...models] })
  modelOpen.value = false; const count = selectedRows.value.length; clearSelection()
  ElMessage.success('已更新 ' + count + ' 把密钥的模型列表（本地 Mock）')
}
const proxyChoices = computed(() => ['直连', ...proxyRows.value.map(row => row.name)])
const proxyOpen = ref(false), proxyError = ref(''), proxyDraft = ref('直连')
function openBatchProxy() { if (!selected.value.length) return; proxyDraft.value = '直连'; proxyError.value = ''; proxyOpen.value = true }
function saveBatchProxy() {
  if (!proxyChoices.value.includes(proxyDraft.value)) { proxyError.value = '请选择有效的代理或直连'; return }
  selectedRows.value.forEach(row => { row['代理'] = proxyDraft.value === '直连' ? '—' : proxyDraft.value })
  proxyOpen.value = false; const count = selectedRows.value.length; clearSelection()
  ElMessage.success('已为 ' + count + ' 把密钥分配代理（本地 Mock）')
}
const syncOpen = ref(false), syncError = ref(''), syncDraft = ref('同步中')
function openUpdateSync() { if (!selected.value.length) return; syncDraft.value = '同步中'; syncError.value = ''; syncOpen.value = true }
function saveUpdateSync() {
  if (!['同步中', '已结算'].includes(syncDraft.value)) { syncError.value = '请选择有效的同步状态'; return }
  selectedRows.value.forEach(row => { row['跑量同步状态'] = syncDraft.value })
  syncOpen.value = false; const count = selectedRows.value.length; clearSelection()
  ElMessage.success('已更新 ' + count + ' 把密钥的跑量同步状态（本地 Mock）')
}

/* Delete selected/row */
const deleteOpen = ref(false), deleteError = ref(''), deleteIds = ref<string[]>([])
function openDeleteSelected() {
  if (!selected.value.length) return
  deleteIds.value = [...selected.value]; deleteError.value = ''; deleteOpen.value = true
}
function openRowDelete(row: InventoryRow) { deleteIds.value = [row.ID]; deleteError.value = ''; deleteOpen.value = true }
function confirmDelete() {
  deleteError.value = ''
  try {
    const count = removeInventoryKeys(deleteIds.value)
    deleteOpen.value = false; table.value?.clearSelection(); selected.value = []
    ElMessage.success(`已删除 ${count} 条本地库存记录，历史分配记录保留（本地 Mock）`)
  } catch (err) { deleteError.value = err instanceof Error ? err.message : '删除失败' }
}

/* Row details/edit/customers */
const rowCustomersRow = ref<InventoryRow | null>(null)
const rowCustomersOpen = computed({get: () => rowCustomersRow.value !== null, set: value => { if (!value) rowCustomersRow.value = null }})
const rowCustomerNames = computed(() => rowCustomersRow.value ? customers.filter(c => customerIdsByKey.value.get(rowCustomersRow.value!.ID)?.has(c.id)).map(c => c.name) : [])
function openRowCustomers(row: InventoryRow) { rowCustomersRow.value = row }
const editOpen = ref(false), editError = ref(''), editRowId = ref('')
const editDraft = reactive({supplier: '', type: '', health: '正常' as InventoryHealth, models: '', amount: 0, email: '', expiry: '', settlement: ''})
const editTypeOptions = computed(() => [...new Set([...keyTypes, ...rows.value.map(row => row.类型)])])
function openRowEdit(row: InventoryRow) {
  editRowId.value = row.ID
  Object.assign(editDraft, {supplier: row.supplier, type: row.类型, health: row['存活状态'], models: row['模型列表'].join('、'), amount: row['面额 / 额度'], email: row['AS邮箱'], expiry: row['过期时间'], settlement: row['结算条款']})
  editError.value = ''
  editOpen.value = true
}
function saveRowEdit() {
  editError.value = ''
  const row = rows.value.find(r => r.ID === editRowId.value)
  if (!row) { editError.value = '密钥不存在'; return }
  const amount = Number(editDraft.amount)
  if (!Number.isFinite(amount) || amount < 0) { editError.value = '面额 / 额度应为不小于 0 的数字'; return }
  if (editDraft.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editDraft.email.trim())) { editError.value = 'AS邮箱格式无效'; return }
  if (editDraft.expiry.trim() && !Number.isFinite(Date.parse(editDraft.expiry.trim()))) { editError.value = '过期时间格式无效'; return }
  const models = editDraft.models.split(/[,，、]/).map(v => v.trim()).filter(Boolean)
  if (!models.length) { editError.value = '请填写至少一个模型'; return }
  Object.assign(row, {
    supplier: editDraft.supplier, '类型': editDraft.type, '存活状态': editDraft.health, '模型列表': models,
    '面额 / 额度': amount, 'AS邮箱': editDraft.email.trim(), '过期时间': editDraft.expiry.trim(), '结算条款': editDraft.settlement.trim() || '—',
    '修改时间': '2026-07-02', '修改人': '演示运营',
  })
  editOpen.value = false
  ElMessage.success('密钥信息已保存到本地')
}

function customerNames(row: InventoryRow) {
  return customers.filter(c=>customerIdsByKey.value.get(row.ID)?.has(c.id)).map(c=>c.name).join('、') || '—'
}
</script>

<template>
  <div class="work">
    <PageHeader title="密钥管理">
      <template #actions><el-button @click="filtersOpen=!filtersOpen">{{ filtersOpen?'收起筛选':'展开筛选' }}</el-button></template>
    </PageHeader>
    <section class="panel">
      <form v-show="filtersOpen" class="tools" @submit.prevent="applyQuery">
        <el-select v-for="filter in selectFilters" :key="filter.key" v-model="query[filter.key]" :placeholder="filter.label" :aria-label="filter.label" clearable class="inventory-select">
          <el-option v-for="option in filter.options" :key="option" :label="option" :value="option" />
        </el-select>
        <el-select v-model="query.allocation" placeholder="分配状态" aria-label="分配状态" clearable class="inventory-select">
          <el-option label="未分配" value="unassigned" /><el-option label="已分配" value="assigned" />
        </el-select>
        <el-select v-model="query.customerId" placeholder="客户" aria-label="客户" clearable class="inventory-select">
          <el-option v-for="c in customers" :key="c.id" :label="c.name" :value="c.id" />
        </el-select>
        <el-input v-model="query.keyword" aria-label="内容/文件名关键字" placeholder="内容/文件名关键字" clearable />
        <el-input v-model="query.email" aria-label="AS邮箱" placeholder="AS邮箱" clearable />
        <el-input v-model="query.keyIds" type="textarea" :rows="1" aria-label="密钥 ID" placeholder="密钥 ID（逗号或换行分隔）" class="inventory-keyids" />
        <el-input v-model="query.remainingMin" aria-label="剩余至少（分钟，可输入）" placeholder="剩余至少（分钟，可输入）" type="number" step="any" />
        <el-input v-model="query.min" aria-label="余额最小值" placeholder="余额最小值" type="number" step="any" />
        <el-input v-model="query.max" aria-label="余额最大值" placeholder="余额最大值" type="number" step="any" />
        <el-button type="primary" native-type="submit">搜索</el-button>
        <el-button @click="resetQuery">重置</el-button>
      </form>
      <p v-if="queryError" role="alert">{{ queryError }}</p>
      <p class="count" aria-live="polite">共 {{ visibleRows.length }} 条 · 已选 {{ selected.length }} 条</p>
      <div class="inventory-toolbar">
        <el-button @click="openUpload">上传密钥</el-button>
        <el-button :disabled="!selected.length" @click="copySelectedIds">复制密钥 ID</el-button>
        <el-button @click="runPrecheck">独立预检</el-button>
        <el-button :disabled="!selected.length" @click="openUsage">根据密钥查询用量</el-button>
        <el-button :disabled="!selected.length" @click="openVtjson">批量生成vtjson</el-button>
        <el-button v-if="selected.length" @click="openAllocation">批量分配（{{ selected.length }}）</el-button>
        <el-button :disabled="!selected.length" @click="openDeleteSelected">批量删除</el-button>
      </div>
      <div class="inventory-toolbar batch-row">
        <el-button :disabled="!selected.length" @click="batchSyncUsage">批量同步跑量（{{ selected.length }}）</el-button>
        <el-button :disabled="!selected.length" @click="openQuota">批量更新额度（{{ selected.length }}）</el-button>
        <el-button :disabled="!selected.length" @click="concurrentDetect">预检并发检测（{{ selected.length }}）</el-button>
        <el-button :disabled="!selected.length" @click="resetNormal">批量重置正常（{{ selected.length }}）</el-button>
        <el-button :disabled="!selected.length" @click="openBatchModel">批量更新模型（{{ selected.length }}）</el-button>
        <el-button :disabled="!selected.length" @click="batchCopyRows">批量复制（{{ selected.length }}）</el-button>
        <el-button :disabled="!selected.length" @click="batchDownloadRows">批量下载（{{ selected.length }}）</el-button>
        <el-button :disabled="!selected.length" @click="batchCopyVt">批量复制VT（{{ selected.length }}）</el-button>
        <el-button :disabled="!selected.length" @click="batchDownloadVt">批量下载VT（{{ selected.length }}）</el-button>
        <el-button :disabled="!selected.length" @click="openBatchProxy">一键分配代理（{{ selected.length }}）</el-button>
        <el-button :disabled="!selected.length" @click="openUpdateSync">更新跑量同步状态（{{ selected.length }}）</el-button>
      </div>
      <el-table ref="table" :data="visibleRows" row-key="ID" empty-text="暂无库存" @selection-change="(items: InventoryRow[]) => selected = items.map(item => item.ID)">
        <el-table-column type="selection" width="48" />
        <el-table-column v-for="column in columns" :key="column" :prop="column" :label="column" :min-width="column==='ID'?70:column==='操作'?190:120">
          <template #default="{row}">
            <template v-if="column==='操作'">
              <el-button link type="primary" @click="openRowCustomers(row)">客户</el-button>
              <el-button link type="primary" @click="detectRow(row)">检测</el-button>
              <el-button link type="primary" @click="openRowAssign(row)">分配</el-button>
              <el-button link type="primary" @click="openRowEdit(row)">编辑</el-button>
              <el-button link type="danger" @click="openRowDelete(row)">删除</el-button>
            </template>
            <template v-else>{{ column==='客户'?customerNames(row):column==='模型列表'?row.模型列表.join('、'):(row[column]===''?'—':row[column]) }}</template>
          </template>
        </el-table-column>
      </el-table>
    </section>

    <FormDialog v-model="dialogOpen" title="批量分配（本地 Mock）" :error="error" :confirm-disabled="!target" submit-label="确认分配" @submit="confirmAllocation">
      <p>所选密钥 ID：{{ pendingIds.join('、') }}</p>
      <el-form-item label="目标客户">
        <el-select v-model="target" placeholder="请选择目标客户">
          <el-option v-for="c in customers" :key="c.id" :label="c.name" :value="c.id" />
        </el-select>
      </el-form-item>
      <p>每把密钥创建 1 个待交付实例，不触发线上推送。</p>
    </FormDialog>

    <FormDialog v-model="uploadOpen" title="上传密钥" :error="uploadError" submit-label="确认上传" @submit="submitUpload">
      <el-form-item label="供应商">
        <el-select v-model="uploadForm.supplier" aria-label="供应商"><el-option v-for="s in suppliers" :key="s" :label="s" :value="s" /></el-select>
      </el-form-item>
      <el-form-item label="类型">
        <el-select v-model="uploadForm.type" aria-label="类型"><el-option v-for="t in keyTypes" :key="t" :label="t" :value="t" /></el-select>
      </el-form-item>
      <p class="hint">仅本地 Mock：生成一条合成库存记录，不接收、不保存真实密钥凭据。</p>
    </FormDialog>

    <BaseDialog v-model="usageOpen" title="根据密钥查询用量">
      <el-table v-if="usageOpen" :data="usageRows" row-key="ID">
        <el-table-column prop="ID" label="密钥 ID" min-width="80" />
        <el-table-column prop="类型" label="类型" min-width="120" />
        <el-table-column prop="密钥内容" label="密钥内容" min-width="140" />
        <el-table-column prop="跑量" label="跑量" min-width="90" />
        <el-table-column prop="跑量同步状态" label="跑量同步状态" min-width="120" />
        <el-table-column prop="面额 / 额度" label="面额 / 额度" min-width="110" />
      </el-table>
      <p class="hint">仅显示所选密钥的本地 Mock 用量。</p>
    </BaseDialog>

    <BaseDialog v-model="vtOpen" title="批量生成vtjson（本地 Mock）">
      <pre class="vt-preview">{{ vtJson }}</pre>
      <p class="hint">仅为所选密钥生成合成演示 JSON，不包含真实凭据或可用 VT。</p>
      <template #footer>
        <button type="button" class="btn primary" @click="copyVtjson">复制</button>
        <button type="button" class="btn" @click="vtOpen = false">关闭</button>
      </template>
    </BaseDialog>

    <FormDialog v-model="deleteOpen" :title="deleteIds.length > 1 ? '批量删除密钥' : '删除密钥'" :error="deleteError" submit-label="确认删除" @submit="confirmDelete">
      <p>确认删除所选 {{ deleteIds.length }} 条本地库存记录？仅删除本地 Mock，历史分配记录保留。</p>
    </FormDialog>

    <BaseDialog v-model="rowCustomersOpen" :title="rowCustomersRow ? `密钥客户 · ${rowCustomersRow.ID}` : '密钥客户'">
      <ul v-if="rowCustomerNames.length" class="customer-list"><li v-for="name in rowCustomerNames" :key="name">{{ name }}</li></ul>
      <p v-else class="hint">该密钥暂无分配客户。</p>
    </BaseDialog>

    <FormDialog v-model="editOpen" title="编辑密钥" :error="editError" width="min(620px, 96vw)" @submit="saveRowEdit">
      <el-form-item label="供应商">
        <el-select v-model="editDraft.supplier" aria-label="供应商"><el-option v-for="s in [...new Set([...suppliers, editDraft.supplier])]" :key="s" :label="s" :value="s" /></el-select>
      </el-form-item>
      <el-form-item label="类型">
        <el-select v-model="editDraft.type" aria-label="类型"><el-option v-for="t in editTypeOptions" :key="t" :label="t" :value="t" /></el-select>
      </el-form-item>
      <el-form-item label="存活状态">
        <el-select v-model="editDraft.health" aria-label="存活状态"><el-option v-for="h in healthOptions" :key="h" :label="h" :value="h" /></el-select>
      </el-form-item>
      <el-form-item label="模型列表"><el-input v-model="editDraft.models" aria-label="模型列表" placeholder="多个模型以逗号分隔" /></el-form-item>
      <el-form-item label="面额 / 额度"><el-input v-model="editDraft.amount" type="number" aria-label="面额 / 额度" /></el-form-item>
      <el-form-item label="AS邮箱"><el-input v-model="editDraft.email" aria-label="AS邮箱" /></el-form-item>
      <el-form-item label="过期时间"><el-input v-model="editDraft.expiry" aria-label="过期时间" placeholder="例如 2026-07-02T00:00:00Z" /></el-form-item>
      <el-form-item label="结算条款"><el-input v-model="editDraft.settlement" aria-label="结算条款" /></el-form-item>
    </FormDialog>

    <FormDialog v-model="quotaOpen" title="批量更新额度" :error="quotaError" @submit="saveQuota">
      <el-form-item label="新额度"><el-input v-model="quotaDraft" type="number" aria-label="新额度" placeholder="请输入不小于 0 的数字" /></el-form-item>
      <p class="hint">仅修改所选 {{ selected.length }} 把本地 Mock 库存的面额／额度。</p>
    </FormDialog>

    <FormDialog v-model="modelOpen" title="批量更新模型" :error="modelError" @submit="saveBatchModel">
      <el-form-item label="模型列表"><el-input v-model="modelDraft" aria-label="批量模型列表" placeholder="多个模型以逗号分隔" /></el-form-item>
      <p class="hint">仅修改所选 {{ selected.length }} 把本地 Mock 库存的模型列表。</p>
    </FormDialog>

    <FormDialog v-model="proxyOpen" title="一键分配代理" :error="proxyError" @submit="saveBatchProxy">
      <el-form-item label="代理">
        <el-select v-model="proxyDraft" aria-label="批量代理选择"><el-option v-for="choice in proxyChoices" :key="choice" :label="choice" :value="choice" /></el-select>
      </el-form-item>
      <p class="hint">仅写入本地 Mock 库存的代理字段，不验证连接、不访问网络。</p>
    </FormDialog>

    <FormDialog v-model="syncOpen" title="更新跑量同步状态" :error="syncError" @submit="saveUpdateSync">
      <el-form-item label="跑量同步状态">
        <el-select v-model="syncDraft" aria-label="批量同步状态"><el-option label="同步中" value="同步中" /><el-option label="已结算" value="已结算" /></el-select>
      </el-form-item>
      <p class="hint">仅修改所选 {{ selected.length }} 把本地 Mock 库存的同步状态。</p>
    </FormDialog>
  </div>
</template>

<style scoped>
.inventory-select{width:min(180px,100%)}
.inventory-keyids{min-width:min(220px,100%)}
.count{margin:0 0 10px;color:var(--el-text-color-secondary)}
.inventory-toolbar{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px}
.batch-row{margin-top:-4px}
.inventory-toolbar .el-button+.el-button{margin-left:0}
.vt-preview{margin:0 0 10px;white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;background:var(--el-fill-color-light);padding:12px;border-radius:4px}
.hint{color:var(--el-text-color-secondary);font-size:12px;margin:4px 0 0}
.customer-list{margin:0;padding-left:20px}
</style>
