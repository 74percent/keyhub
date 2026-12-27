<script setup lang="ts">
import {computed, reactive, ref} from 'vue'
import {useRouter} from 'vue-router'
import {ElMessage} from 'element-plus'
import PageHeader from '../components/PageHeader.vue'
import FormDialog from '../components/FormDialog.vue'
import BaseDialog from '../components/BaseDialog.vue'
import {useMediaQuery} from '../composables/useMediaQuery'
import {inventoryRows} from '../services/inventory'
import {
  supplierStore, purchaserName, saveSupplier, deleteSupplier, recordMockSupplierPasswordReset, updateSupplierSettlement,
  type Supplier,
} from '../services/suppliers'

const router = useRouter()
const desktop = useMediaQuery('(min-width: 851px)')
const suppliers = computed(() => supplierStore.value.suppliers)
const purchasers = computed(() => supplierStore.value.purchasers)

const emptyQuery = () => ({supplierId: '', keyword: '', purchaserId: '', status: '', from: '', to: ''})
const query = reactive(emptyQuery())
const applied = ref(emptyQuery())
const filterError = ref('')
const page = ref(1), pageSize = ref(20)

const metrics = computed(() => ({
  total: suppliers.value.length,
  calls: suppliers.value.reduce((sum, s) => sum + s.calls, 0),
  pending: suppliers.value.reduce((sum, s) => sum + s.pendingCalls, 0),
  paid: suppliers.value.reduce((sum, s) => sum + s.paid, 0),
}))

const filtered = computed(() => {
  const q = applied.value
  const term = q.keyword.trim().toLowerCase()
  return suppliers.value.filter(s => {
    if (q.supplierId && s.id !== q.supplierId.trim()) return false
    if (term && ![s.name, s.adminAccount, s.adminDisplayName, s.channels, s.batchesText].some(v => String(v).toLowerCase().includes(term))) return false
    if (q.purchaserId && s.purchaserId !== q.purchaserId) return false
    if (q.status && s.status !== q.status) return false
    const day = s.createdAt.slice(0, 10)
    if (q.from && day < q.from) return false
    if (q.to && day > q.to) return false
    return true
  })
})
const pageCount = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize.value)))
const paged = computed(() => filtered.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value))

function search() {
  if (query.from && query.to && query.from > query.to) { filterError.value = '开始时间不能晚于结束时间'; return }
  filterError.value = ''
  applied.value = {...query, keyword: query.keyword.trim(), supplierId: query.supplierId.trim()}
  page.value = 1
}
function resetFilters() {
  Object.assign(query, emptyQuery())
  applied.value = emptyQuery()
  filterError.value = ''
  page.value = 1
}
const fmt = (value: number) => value.toFixed(2)

/* Create / edit supplier and its mock admin (never stores a password). */
const dialogOpen = ref(false), error = ref(''), editingId = ref<string | null>(null), passwordDraft = ref('')
const form = reactive({name: '', purchaserId: '', adminAccount: '', adminDisplayName: '', uploadCheck: true})
function openCreate() {
  editingId.value = null
  Object.assign(form, {name: '', purchaserId: purchasers.value[0]?.id ?? '', adminAccount: '', adminDisplayName: '', uploadCheck: true})
  passwordDraft.value = ''
  error.value = ''
  dialogOpen.value = true
}
function openEdit(row: Supplier) {
  editingId.value = row.id
  Object.assign(form, {name: row.name, purchaserId: row.purchaserId, adminAccount: row.adminAccount, adminDisplayName: row.adminDisplayName, uploadCheck: row.uploadCheck})
  passwordDraft.value = ''
  error.value = ''
  dialogOpen.value = true
}
function submitSupplier() {
  error.value = ''
  try {
    saveSupplier({...form, uploadCheck: !!form.uploadCheck}, editingId.value ?? undefined)
    passwordDraft.value = ''
    dialogOpen.value = false
    ElMessage.success(editingId.value ? '供应商配置已保存到本地' : '供应商及管理员已创建（本地 Mock）')
  } catch (err) { error.value = err instanceof Error ? err.message : '保存失败' }
}

/* Settlement config */
const settlementOpen = ref(false), settlementError = ref(''), settlementRow = ref<Supplier | null>(null)
const settlementDraft = reactive({method: '月结', rate: '' as string | number})
function openSettlement(row: Supplier) {
  settlementRow.value = row
  settlementDraft.method = row.settlementMethod
  settlementDraft.rate = row.settlementRate === null ? '' : row.settlementRate
  settlementError.value = ''
  settlementOpen.value = true
}
function saveSettlement() {
  if (!settlementRow.value) return
  settlementError.value = ''
  try {
    const text = String(settlementDraft.rate).trim()
    if (text && (!Number.isFinite(Number(text)) || Number(text) < 0)) throw Error('采购点位应为不小于 0 的数字')
    updateSupplierSettlement(settlementRow.value.id, settlementDraft.method, text === '' ? null : Number(text))
    settlementOpen.value = false
    ElMessage.success('结算配置已保存到本地')
  } catch (err) { settlementError.value = err instanceof Error ? err.message : '保存失败' }
}

/* Mock password reset, delete, keys and batches preview */
const resetOpen = ref(false), resetRow = ref<Supplier | null>(null)
function openReset(row: Supplier) { resetRow.value = row; resetOpen.value = true }
function confirmReset() {
  if (!resetRow.value) return
  recordMockSupplierPasswordReset(resetRow.value.id)
  resetOpen.value = false
  ElMessage.success('已模拟重置（仅本地记录，不修改真实账号）')
}
const deleteOpen = ref(false), deleteRow = ref<Supplier | null>(null)
function openDelete(row: Supplier) { deleteRow.value = row; deleteOpen.value = true }
function confirmDelete() {
  if (!deleteRow.value) return
  deleteSupplier(deleteRow.value.id)
  deleteOpen.value = false
  ElMessage.success('供应商已在本地 Mock 删除')
}
const keysOpen = ref(false), keysRow = ref<Supplier | null>(null)
const supplierKeys = computed(() => keysRow.value ? inventoryRows.value.filter(row => row.supplier === keysRow.value?.name) : [])
function openKeys(row: Supplier) { keysRow.value = row; keysOpen.value = true }
function settleRow(row: Supplier) {
  ElMessage.info(`供应商 ${row.name} 待结算跑量 ${fmt(row.pendingCalls)}；结算页面待第 3 批迁移（本地 Mock）`)
}
const batchesOpen = ref(false), batchesRow = ref<Supplier | null>(null)
function openBatches(row: Supplier) { batchesRow.value = row; batchesOpen.value = true }
function goBatches() { batchesOpen.value = false; router.push('/suppliers/purchase-batches') }
</script>

<template>
  <div class="work suppliers-page">
    <PageHeader title="供应商管理" />

    <div class="supplier-metrics">
      <div><strong>{{ metrics.total }}</strong><small>供应商总数</small></div>
      <div><strong>{{ fmt(metrics.calls) }}</strong><small>累计跑量</small></div>
      <div><strong>{{ fmt(metrics.pending) }}</strong><small>待结算跑量</small></div>
      <div><strong>RMB {{ fmt(metrics.paid) }}</strong><small>已打款</small></div>
      <div><strong>—</strong><small>买断待付款密钥</small></div>
    </div>

    <section class="panel">
      <form class="supplier-filters" @submit.prevent="search">
        <el-input v-model="query.supplierId" aria-label="供应商 ID" placeholder="供应商 ID" clearable />
        <el-input v-model="query.keyword" aria-label="全文检索供应商信息" placeholder="全文检索供应商信息" clearable />
        <el-select v-model="query.purchaserId" aria-label="所属采购员" placeholder="所属采购员" clearable>
          <el-option v-for="p in purchasers" :key="p.id" :label="p.name" :value="p.id" />
        </el-select>
        <el-select v-model="query.status" aria-label="状态" placeholder="状态" clearable>
          <el-option label="正常" value="正常" /><el-option label="停用" value="停用" />
        </el-select>
        <el-input v-model="query.from" aria-label="开始时间" placeholder="开始时间" type="date" />
        <el-input v-model="query.to" aria-label="结束时间" placeholder="结束时间" type="date" />
        <div class="supplier-filter-actions"><el-button type="primary" native-type="submit">搜索</el-button><el-button @click="resetFilters">重置</el-button></div>
      </form>
      <p v-if="filterError" role="alert">{{ filterError }}</p>
      <p class="supplier-count">共 {{ filtered.length }} 条</p>
      <div class="supplier-toolbar"><el-button type="primary" @click="openCreate">创建供应商 + 管理员</el-button></div>

      <el-table :data="paged" row-key="id" empty-text="暂无数据">
        <el-table-column prop="id" label="ID" min-width="60" />
        <el-table-column prop="name" label="供应商名称" min-width="140" />
        <el-table-column label="所属采购员" min-width="120"><template #default="{row}">{{ purchaserName(row.purchaserId) }}</template></el-table-column>
        <el-table-column prop="members" label="成员数" min-width="80" />
        <el-table-column prop="channels" label="渠道" min-width="150" />
        <el-table-column prop="batchesText" label="采购批次" min-width="110" />
        <el-table-column label="累计跑量" min-width="110"><template #default="{row}">{{ fmt(row.calls) }}</template></el-table-column>
        <el-table-column label="待结算跑量" min-width="110"><template #default="{row}">{{ fmt(row.pendingCalls) }}</template></el-table-column>
        <el-table-column prop="settlementMethod" label="结算方式" min-width="100" />
        <el-table-column label="已打款" min-width="100"><template #default="{row}">{{ fmt(row.paid) }}</template></el-table-column>
        <el-table-column prop="createdAt" label="创建时间" min-width="110" />
        <el-table-column prop="updatedAt" label="修改时间" min-width="110" />
        <el-table-column label="状态" width="90"><template #default="{row}"><el-tag :type="row.status === '正常' ? 'success' : 'info'">{{ row.status }}</el-tag></template></el-table-column>
        <el-table-column label="操作" min-width="470" :fixed="desktop ? 'right' : false">
          <template #default="{row}">
            <el-button link type="primary" @click="openKeys(row)">密钥</el-button>
            <el-button link type="primary" @click="settleRow(row)">结算</el-button>
            <el-button link type="primary" @click="openSettlement(row)">结算配置</el-button>
            <el-button link type="primary" @click="openEdit(row)">编辑</el-button>
            <el-button link type="primary" @click="openReset(row)">重置密码</el-button>
            <el-button link type="danger" @click="openDelete(row)">删除</el-button>
            <el-button link type="primary" @click="openBatches(row)">采购批次管理</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="supplier-pager">
        <el-button :disabled="page <= 1" @click="page--">上一页</el-button><span>第 {{ page }} / {{ pageCount }} 页</span><el-button :disabled="page >= pageCount" @click="page++">下一页</el-button>
        <el-select v-model.number="pageSize" aria-label="每页条数" style="width:100px" @change="page = 1">
          <el-option :value="10" label="10" /><el-option :value="20" label="20" /><el-option :value="50" label="50" />
        </el-select>
      </div>
    </section>

    <FormDialog v-model="dialogOpen" :title="editingId ? '编辑供应商及管理员' : '创建供应商 + 管理员'" :error="error" width="min(520px, 96vw)" @submit="submitSupplier">
      <el-form-item label="供应商名称"><el-input v-model="form.name" aria-label="供应商名称" /></el-form-item>
      <el-form-item label="管理员账号"><el-input v-model="form.adminAccount" aria-label="管理员账号" /></el-form-item>
      <el-form-item label="登录密码">
        <input v-model="passwordDraft" class="mock-password" type="password" aria-label="登录密码" autocomplete="new-password" placeholder="仅作演示，不保存；请勿输入真实密码" />
      </el-form-item>
      <el-form-item label="显示名"><el-input v-model="form.adminDisplayName" aria-label="显示名" /></el-form-item>
      <el-form-item label="上传时检测密钥存活"><el-switch v-model="form.uploadCheck" aria-label="上传时检测密钥存活" /></el-form-item>
      <el-form-item label="所属采购员">
        <el-select v-model="form.purchaserId" aria-label="所属采购员"><el-option v-for="p in purchasers" :key="p.id" :label="p.name" :value="p.id" /></el-select>
      </el-form-item>
      <p class="hint">登录密码仅作前端演示，不保存、不提交。</p>
    </FormDialog>

    <FormDialog v-model="settlementOpen" :title="settlementRow ? `结算配置 · ${settlementRow.name}` : '结算配置'" :error="settlementError" @submit="saveSettlement">
      <el-form-item label="结算方式">
        <el-select v-model="settlementDraft.method" aria-label="结算方式"><el-option label="预付款" value="预付款" /><el-option label="月结" value="月结" /></el-select>
      </el-form-item>
      <el-form-item label="采购点位"><el-input v-model="settlementDraft.rate" type="number" aria-label="采购点位" placeholder="留空表示未配置" /></el-form-item>
    </FormDialog>

    <FormDialog v-model="resetOpen" :title="resetRow ? `重置密码 · ${resetRow.name}` : '重置密码'" submit-label="确认重置" @submit="confirmReset">
      <p>仅为供应商 {{ resetRow?.name }} 记录一次本地模拟重置，不修改真实账号密码，也不生成或展示新密码。</p>
    </FormDialog>

    <FormDialog v-model="deleteOpen" title="删除供应商" submit-label="确认删除" @submit="confirmDelete">
      <p>确认删除供应商 {{ deleteRow?.name }}？仅删除本地 Mock 记录，不影响线上。</p>
    </FormDialog>

    <BaseDialog v-model="keysOpen" :title="keysRow ? `供应商密钥 · ${keysRow.name}` : '供应商密钥'">
      <table v-if="supplierKeys.length">
        <thead><tr><th>密钥 ID</th><th>类型</th><th>存活状态</th><th>供应商管理员</th></tr></thead>
        <tbody><tr v-for="k in supplierKeys" :key="k.ID"><td>{{ k.ID }}</td><td>{{ k['类型'] }}</td><td>{{ k['存活状态'] }}</td><td>{{ k['供应商管理员'] }}</td></tr></tbody>
      </table>
      <p v-else class="hint">该供应商暂无本地 Mock 库存密钥。</p>
    </BaseDialog>

    <BaseDialog v-model="batchesOpen" :title="batchesRow ? `采购批次管理 · ${batchesRow.name}` : '采购批次管理'">
      <p v-if="batchesRow?.batchesText">本地 Mock 采购批次：{{ batchesRow.batchesText }}</p>
      <p v-else class="hint">该供应商暂无本地采购批次。</p>
      <template #footer>
        <button type="button" class="btn primary" @click="goBatches">前往采购批次管理</button>
        <button type="button" class="btn" @click="batchesOpen = false">关闭</button>
      </template>
    </BaseDialog>
  </div>
</template>

<style scoped>
.supplier-metrics{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px;margin-bottom:12px}
.supplier-metrics>div{border:1px solid var(--el-border-color-light);border-radius:6px;background:var(--el-bg-color-overlay);min-height:88px;padding:14px 18px;display:flex;flex-direction:column;justify-content:center;gap:2px}
.supplier-metrics strong{font-size:19px;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.supplier-metrics small{font-size:12px;color:var(--el-text-color-secondary)}
.supplier-filters{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px 12px;margin-bottom:10px}
.supplier-filters>*{min-width:0}
.supplier-filter-actions{display:flex;gap:8px;align-items:center}
.supplier-count{color:var(--el-text-color-secondary);font-size:12px;margin:0 0 8px}
.supplier-toolbar{margin-bottom:10px}
.supplier-pager{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:12px;color:var(--el-text-color-secondary)}
.mock-password{box-sizing:border-box;width:100%;height:var(--el-component-size,32px);padding:0 11px;border:1px solid var(--el-border-color);border-radius:var(--el-border-radius-base);background:var(--el-fill-color-blank);color:var(--el-text-color-regular);font:inherit}
.mock-password:focus-visible{outline:1px solid var(--el-color-primary)}
.hint{color:var(--el-text-color-secondary);font-size:12px;margin:4px 0 0}
@media(max-width:1000px){.supplier-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:700px){.supplier-filters{grid-template-columns:minmax(0,1fr)}}
</style>
