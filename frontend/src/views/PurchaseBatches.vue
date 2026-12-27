<script setup lang="ts">
import {computed, reactive, ref} from 'vue'
import {ElMessage} from 'element-plus'
import PageHeader from '../components/PageHeader.vue'
import FormDialog from '../components/FormDialog.vue'
import {
  purchaseBatches, supplierOptionList, batchSupplierName, detailSummary, createPurchaseBatch, closePurchaseBatch, keyTypeOptions,
  type PurchaseBatch, type BatchDetail,
} from '../services/purchase-batches'

const suppliers = computed(() => supplierOptionList())
const types = computed(() => keyTypeOptions())
const emptyQuery = () => ({supplierId: '', keyType: '', status: '', createdFrom: '', createdTo: '', deadlineFrom: '', deadlineTo: ''})
const query = reactive(emptyQuery())
const applied = ref(emptyQuery())
const filterError = ref('')
const page = ref(1), pageSize = ref(20)

const filtered = computed(() => {
  const q = applied.value
  return purchaseBatches.value.filter(b => {
    if (q.supplierId && b.supplierId !== q.supplierId) return false
    if (q.keyType && !b.details.some(d => d.type === q.keyType)) return false
    if (q.status && b.status !== q.status) return false
    const created = b.createdAt.slice(0, 10), deadline = b.deadline.slice(0, 10)
    if (q.createdFrom && created < q.createdFrom) return false
    if (q.createdTo && created > q.createdTo) return false
    if (q.deadlineFrom && deadline < q.deadlineFrom) return false
    if (q.deadlineTo && deadline > q.deadlineTo) return false
    return true
  })
})
const pageCount = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize.value)))
const paged = computed(() => filtered.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value))

function search() {
  const q = query
  if ((q.createdFrom && q.createdTo && q.createdFrom > q.createdTo) || (q.deadlineFrom && q.deadlineTo && q.deadlineFrom > q.deadlineTo)) {
    filterError.value = '开始时间不能晚于结束时间'
    return
  }
  filterError.value = ''
  applied.value = {...query}
  page.value = 1
}
function resetFilters() {
  Object.assign(query, emptyQuery())
  applied.value = emptyQuery()
  filterError.value = ''
  page.value = 1
}

/* New batch with dynamic purchase details */
const dialogOpen = ref(false), error = ref('')
const draft = reactive({supplierId: '', deadline: '', note: '', creator: '演示采购 A', details: [] as BatchDetail[]})
function openCreate() {
  Object.assign(draft, {supplierId: suppliers.value[0]?.id ?? '', deadline: '2026-07-15', note: '', creator: '演示采购 A', details: [{type: types.value[0] ?? 'VertexGemini', target: 10, collected: 0}] as BatchDetail[]})
  error.value = ''
  dialogOpen.value = true
}
function addDetail() {
  const used = new Set(draft.details.map(d => d.type))
  const nextType = types.value.find(t => !used.has(t)) ?? types.value[0] ?? ''
  draft.details.push({type: nextType, target: 1, collected: 0})
}
function removeDetail(index: number) {
  draft.details.splice(index, 1)
}
function saveBatch() {
  error.value = ''
  try {
    if (draft.details.some(d => String(d.target).trim() === '')) throw Error('采购目标数量应为非负整数')
    createPurchaseBatch({
      supplierId: draft.supplierId,
      deadline: draft.deadline,
      note: draft.note,
      creator: draft.creator,
      details: draft.details.map(d => ({type: d.type, target: Number(d.target), collected: 0})),
    })
    dialogOpen.value = false
    page.value = 1
    ElMessage.success('采购批次已创建并开启（本地 Mock）')
  } catch (err) { error.value = err instanceof Error ? err.message : '创建失败' }
}

/* Close batch */
const closeOpen = ref(false), closeError = ref(''), closeTarget = ref<PurchaseBatch | null>(null)
function openClose(batch: PurchaseBatch) { closeTarget.value = batch; closeError.value = ''; closeOpen.value = true }
function confirmClose() {
  if (!closeTarget.value) return
  closeError.value = ''
  try {
    closePurchaseBatch(closeTarget.value.id)
    closeOpen.value = false
    ElMessage.success('批次已关闭（本地 Mock）')
  } catch (err) { closeError.value = err instanceof Error ? err.message : '关闭失败' }
}
</script>

<template>
  <div class="work purchase-batches">
    <PageHeader title="采购批次管理" />
    <section class="panel">
      <form class="batch-filters" @submit.prevent="search">
        <el-select v-model="query.supplierId" aria-label="供应商" placeholder="供应商" clearable>
          <el-option v-for="s in suppliers" :key="s.id" :label="s.name" :value="s.id" />
        </el-select>
        <el-select v-model="query.keyType" aria-label="密钥类型" placeholder="密钥类型" clearable>
          <el-option v-for="t in types" :key="t" :label="t" :value="t" />
        </el-select>
        <el-select v-model="query.status" aria-label="批次状态" placeholder="批次状态" clearable>
          <el-option label="开启中" value="开启中" /><el-option label="已关闭" value="已关闭" />
        </el-select>
        <div class="date-pair">
          <span class="hint">创建日期 ~</span>
          <el-input v-model="query.createdFrom" aria-label="创建开始时间" placeholder="开始时间" type="date" />
          <el-input v-model="query.createdTo" aria-label="创建结束时间" placeholder="结束时间" type="date" />
        </div>
        <div class="date-pair">
          <span class="hint">截止日期 ~</span>
          <el-input v-model="query.deadlineFrom" aria-label="截止开始时间" placeholder="开始时间" type="date" />
          <el-input v-model="query.deadlineTo" aria-label="截止结束时间" placeholder="结束时间" type="date" />
        </div>
        <div class="filter-actions"><el-button type="primary" native-type="submit">查询</el-button><el-button @click="resetFilters">重置</el-button></div>
      </form>
      <p v-if="filterError" role="alert">{{ filterError }}</p>
      <div class="batch-toolbar">
        <el-button type="primary" @click="openCreate">新增采购批次</el-button>
        <el-button @click="ElMessage.success('已刷新本地 Mock 采购批次')">刷新</el-button>
        <span class="hint">共 {{ filtered.length }} 条</span>
      </div>
      <el-table :data="paged" row-key="id" empty-text="暂无符合条件的采购批次">
        <el-table-column prop="id" label="批次编号" min-width="120" />
        <el-table-column label="供应商" min-width="130"><template #default="{row}">{{ batchSupplierName(row.supplierId) }}</template></el-table-column>
        <el-table-column label="采购明细（已归集 / 目标）" min-width="240"><template #default="{row}">{{ detailSummary(row.details) }}</template></el-table-column>
        <el-table-column label="状态" width="100"><template #default="{row}"><el-tag :type="row.status === '开启中' ? 'success' : 'info'">{{ row.status }}</el-tag></template></el-table-column>
        <el-table-column prop="createdAt" label="创建时间" min-width="110" />
        <el-table-column prop="deadline" label="截止时间" min-width="110" />
        <el-table-column prop="creator" label="创建人" min-width="110" />
        <el-table-column label="操作" min-width="110">
          <template #default="{row}"><el-button v-if="row.status === '开启中'" link type="primary" @click="openClose(row)">关闭</el-button><span v-else>—</span></template>
        </el-table-column>
      </el-table>
      <div class="batch-pager">
        <el-button :disabled="page <= 1" @click="page--">上一页</el-button><span>第 {{ page }} / {{ pageCount }} 页</span><el-button :disabled="page >= pageCount" @click="page++">下一页</el-button>
        <el-select v-model.number="pageSize" aria-label="每页条数" style="width:90px" @change="page = 1"><el-option :value="10" label="10" /><el-option :value="20" label="20" /><el-option :value="50" label="50" /></el-select>
      </div>
    </section>

    <FormDialog v-model="dialogOpen" title="新增采购批次" :error="error" submit-label="创建并开启" width="min(640px, 96vw)" @submit="saveBatch">
      <el-form-item label="供应商">
        <el-select v-model="draft.supplierId" aria-label="供应商"><el-option v-for="s in suppliers" :key="s.id" :label="s.name" :value="s.id" /></el-select>
      </el-form-item>
      <el-form-item label="截止时间"><el-input v-model="draft.deadline" aria-label="截止时间" type="date" /></el-form-item>
      <el-form-item label="采购明细">
        <div class="detail-rows">
          <div v-for="(detail, index) in draft.details" :key="index" class="detail-row">
            <el-select v-model="detail.type" :aria-label="`第${index + 1}行密钥类型`">
              <el-option v-for="t in types" :key="t" :label="t" :value="t" />
            </el-select>
            <el-input v-model="detail.target" type="number" :aria-label="`第${index + 1}行目标数量`" placeholder="目标数量" />
            <el-button @click="removeDetail(index)">移除</el-button>
          </div>
          <el-button @click="addDetail">添加密钥类型</el-button>
        </div>
      </el-form-item>
      <el-form-item label="备注"><el-input v-model="draft.note" aria-label="备注" /></el-form-item>
    </FormDialog>

    <FormDialog v-model="closeOpen" :title="closeTarget ? `关闭批次 · ${closeTarget.id}` : '关闭批次'" :error="closeError" submit-label="确认关闭" @submit="confirmClose">
      <p>确认关闭采购批次 {{ closeTarget?.id }}？仅修改本地 Mock 状态。</p>
    </FormDialog>
  </div>
</template>

<style scoped>
.batch-filters{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px 12px;margin-bottom:10px}
.batch-filters>*{min-width:0}
.date-pair{grid-column:span 2;display:grid;grid-template-columns:auto minmax(0,1fr) minmax(0,1fr);gap:6px;align-items:center;min-width:0}
.date-pair :deep(.el-input){min-width:0;width:100%}
.date-pair :deep(.el-input__inner){min-width:0}
.date-pair .hint{white-space:nowrap}
.filter-actions{display:flex;gap:8px;align-items:center}
.batch-toolbar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px}
.batch-toolbar .el-button+.el-button{margin-left:0}
.batch-pager{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:12px;color:var(--el-text-color-secondary)}
.detail-rows{display:grid;gap:8px;width:100%}
.detail-row{display:grid;grid-template-columns:minmax(140px,1fr) minmax(100px,0.7fr) auto;gap:8px;align-items:center}
.hint{color:var(--el-text-color-secondary);font-size:12px;margin:4px 0 0}
@media(max-width:700px){.batch-filters{grid-template-columns:minmax(0,1fr)}.date-pair{grid-column:auto;grid-template-columns:minmax(0,1fr)}.date-pair .hint{grid-column:1/-1}.detail-row{grid-template-columns:minmax(0,1fr)}}
</style>
