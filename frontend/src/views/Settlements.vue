<script setup lang="ts">
import {computed, reactive, ref} from 'vue'
import {useRoute} from 'vue-router'
import {ElMessage} from 'element-plus'
import PageHeader from '../components/PageHeader.vue'
import FormDialog from '../components/FormDialog.vue'
import BaseDialog from '../components/BaseDialog.vue'
import {
  settlementStore, settleRecord, reverseRecord, generatePendingSettlements, unbilledCountFor, unbilledPartyOptions,
  createDraftBill, updateDraftBill, confirmDraftBill, deleteDraftBill, recordPayment, closePeriod, createAdjustment,
  type SettlementDimension, type SettlementRecord,
} from '../services/settlements'

const route = useRoute()
const dimension = computed<SettlementDimension>(() => route.path === '/settlements/supplier' ? 'supplier' : route.path === '/settlements/member' ? 'member' : 'customer')
const config = computed(() => {
  if (dimension.value === 'supplier') return {title: '供应商结算', party: '供应商', partyPh: '请选择供应商', amount: '本次实付', owner: '所属采购员', ownerPh: '请选择所属采购员', canSettle: true}
  if (dimension.value === 'member') return {title: '成员结算', party: '成员用户名', partyPh: '请选择成员用户名', amount: '本次实付', owner: '所属采购员', ownerPh: '请选择所属采购员', canSettle: false}
  return {title: '客户结算', party: '客户', partyPh: '请选择客户', amount: '本次实收', owner: '所属销售员', ownerPh: '请选择所属销售员', canSettle: true}
})
const headers = computed(() => ['ID', config.value.party, '结算方式', '结算明细', '增量跑量', config.value.amount, '状态', '备注', config.value.owner, '操作人', '结算时间', '操作'])
const records = computed(() => settlementStore.value[dimension.value])
const partyOptions = computed(() => [...new Set(records.value.map(r => r.partyName))])
const ownerOptions = computed(() => [...new Set(records.value.map(r => r.ownerName))])
const operatorOptions = computed(() => [...new Set(records.value.map(r => r.operator).filter(o => o !== '—'))])

const emptyQuery = () => ({amountMin: '', amountMax: '', from: '', to: '', party: '', method: '', currency: '', status: '', owner: '', operator: '', sort: '最新在前'})
const query = reactive(emptyQuery())
const applied = ref(emptyQuery())
const error = ref('')
const page = ref(1), pageSize = ref(20)

const filtered = computed(() => {
  const q = applied.value
  const min = q.amountMin.trim() === '' ? null : Number(q.amountMin)
  const max = q.amountMax.trim() === '' ? null : Number(q.amountMax)
  const list = records.value.filter(row => {
    if (min !== null && row.amount < min) return false
    if (max !== null && row.amount > max) return false
    if (q.party && row.partyName !== q.party) return false
    if (q.method && row.method !== q.method) return false
    if (q.currency && row.currency !== q.currency) return false
    if (q.status && row.status !== q.status) return false
    if (q.owner && row.ownerName !== q.owner) return false
    if (q.operator && row.operator !== q.operator) return false
    const day = row.settledAt === '—' ? '' : row.settledAt.slice(0, 10)
    if (q.from && (!day || day < q.from)) return false
    if (q.to && (!day || day > q.to)) return false
    return true
  })
  return [...list].sort((a, b) => {
    const av = a.settledAt === '—' ? '' : a.settledAt, bv = b.settledAt === '—' ? '' : b.settledAt
    return q.sort === '最早在前' ? av.localeCompare(bv) : bv.localeCompare(av)
  })
})
const pageCount = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize.value)))
const paged = computed(() => filtered.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value))
const unbilledCount = computed(() => unbilledCountFor(dimension.value))

function search() {
  const minText = query.amountMin.trim(), maxText = query.amountMax.trim()
  const min = minText === '' ? null : Number(minText)
  const max = maxText === '' ? null : Number(maxText)
  if ((min !== null && (!Number.isFinite(min) || min < 0)) || (max !== null && (!Number.isFinite(max) || max < 0)) || (min !== null && max !== null && min > max)) {
    error.value = '请填写有效金额范围，金额下限不能大于金额上限'
    return
  }
  if (query.from && query.to && query.from > query.to) { error.value = '开始时间不能晚于结束时间'; return }
  error.value = ''
  applied.value = {...query, amountMin: minText, amountMax: maxText}
  page.value = 1
}
function resetFilters() {
  Object.assign(query, emptyQuery())
  applied.value = emptyQuery()
  error.value = ''
  page.value = 1
}
function remainingOf(row: SettlementRecord) { return Math.max(0, Math.round(((row.amount || 0) - (row.paid || 0)) * 100) / 100) }
function settleDimension(): 'customer' | 'supplier' { return dimension.value === 'supplier' ? 'supplier' : 'customer' }

/* Detail */
const detailRow = ref<SettlementRecord | null>(null)
const detailOpen = computed({get: () => detailRow.value !== null, set: value => { if (!value) detailRow.value = null }})
function openDetail(row: SettlementRecord) { detailRow.value = row }

/* Pending-bill generation (existing bridge) */
function generateBills() {
  try {
    const result = generatePendingSettlements(dimension.value === 'supplier' ? ['supplier'] : ['customer'])
    ElMessage.success('已从跑量日志生成待结算账单：客户 ' + result.customerCount + ' 张，供应商 ' + result.supplierCount + ' 张（本地 Mock）')
  } catch (err) { ElMessage.warning(err instanceof Error ? err.message : '生成失败') }
}

/* Settle pending -> settled (full write-off in this local flow) */
const settleOpen = ref(false), settleError = ref(''), settleRow = ref<SettlementRecord | null>(null)
const settleDraft = reactive({amount: '' as string | number, note: ''})
function openSettle(row: SettlementRecord) {
  settleRow.value = row
  settleDraft.amount = row.amount
  settleDraft.note = row.note
  settleError.value = ''
  settleOpen.value = true
}
function saveSettle() {
  if (!settleRow.value) return
  settleError.value = ''
  try {
    if (String(settleDraft.amount).trim() === '') throw Error('本次金额应为不小于 0 的数字')
    settleRecord(dimension.value, settleRow.value.id, Number(settleDraft.amount), settleDraft.note)
    settleOpen.value = false
    ElMessage.success('结算记录已更新（本地 Mock）')
  } catch (err) { settleError.value = err instanceof Error ? err.message : '保存失败' }
}

/* Reverse */
const reverseOpen = ref(false), reverseError = ref(''), reverseRow = ref<SettlementRecord | null>(null), reverseNote = ref('')
function openReverse(row: SettlementRecord) {
  reverseRow.value = row
  reverseNote.value = ''
  reverseError.value = ''
  reverseOpen.value = true
}
function saveReverse() {
  if (!reverseRow.value) return
  reverseError.value = ''
  try {
    reverseRecord(dimension.value, reverseRow.value.id, reverseNote.value)
    reverseOpen.value = false
    ElMessage.success('结算记录已冲正（本地 Mock）')
  } catch (err) { reverseError.value = err instanceof Error ? err.message : '操作失败' }
}

/* Draft bill create/edit/confirm/delete */
const draftOpen = ref(false), draftError = ref('')
const draftForm = reactive({partyName: '', quantity: 1 as string | number, period: '2026-08', currency: 'RMB' as 'RMB' | 'USD', note: ''})
const draftPartyOptions = computed(() => dimension.value === 'member' ? [] : unbilledPartyOptions(dimension.value))
function openDraft() {
  draftForm.partyName = draftPartyOptions.value[0] ?? ''
  draftForm.quantity = 1
  draftForm.period = '2026-08'
  draftForm.currency = 'RMB'
  draftForm.note = ''
  draftError.value = ''
  draftOpen.value = true
}
function saveDraft() {
  if (dimension.value === 'member') return
  draftError.value = ''
  try {
    createDraftBill(settleDimension(), {partyName: draftForm.partyName, quantity: Number(draftForm.quantity), period: draftForm.period, currency: draftForm.currency, note: draftForm.note})
    draftOpen.value = false
    ElMessage.success('草稿账单已创建（本地 Mock）')
  } catch (err) { draftError.value = err instanceof Error ? err.message : '保存失败' }
}
const editDraftOpen = ref(false), editDraftError = ref(''), editDraftId = ref('')
const editDraftForm = reactive({amount: '' as string | number, note: ''})
function openEditDraft(row: SettlementRecord) {
  editDraftId.value = row.id
  editDraftForm.amount = row.amount
  editDraftForm.note = row.note
  editDraftError.value = ''
  editDraftOpen.value = true
}
function saveEditDraft() {
  if (dimension.value === 'member') return
  editDraftError.value = ''
  try {
    if (String(editDraftForm.amount).trim() === '') throw Error('本次金额应为不小于 0 的数字')
    updateDraftBill(settleDimension(), editDraftId.value, Number(editDraftForm.amount), editDraftForm.note)
    editDraftOpen.value = false
    ElMessage.success('草稿账单已更新（本地 Mock）')
  } catch (err) { editDraftError.value = err instanceof Error ? err.message : '保存失败' }
}
function confirmDraft(row: SettlementRecord) {
  if (dimension.value === 'member') return
  try {
    confirmDraftBill(settleDimension(), row.id)
    ElMessage.success('草稿账单已确认为待结算（本地 Mock）')
  } catch (err) { ElMessage.warning(err instanceof Error ? err.message : '确认失败') }
}
const deleteDraftOpen = ref(false), deleteDraftError = ref(''), deleteDraftRow = ref<SettlementRecord | null>(null)
function openDeleteDraft(row: SettlementRecord) { deleteDraftRow.value = row; deleteDraftError.value = ''; deleteDraftOpen.value = true }
function confirmDeleteDraft() {
  if (!deleteDraftRow.value || dimension.value === 'member') return
  deleteDraftError.value = ''
  try {
    deleteDraftBill(settleDimension(), deleteDraftRow.value.id)
    deleteDraftOpen.value = false
    ElMessage.success('草稿账单已删除，已释放其占用跑量（本地 Mock）')
  } catch (err) { deleteDraftError.value = err instanceof Error ? err.message : '删除失败' }
}

/* Payment / write-off */
const payOpen = ref(false), payError = ref(''), payRow = ref<SettlementRecord | null>(null)
const payForm = reactive({amount: '' as string | number, note: ''})
function openPayment(row: SettlementRecord) {
  payRow.value = row
  payForm.amount = ''
  payForm.note = ''
  payError.value = ''
  payOpen.value = true
}
function savePayment() {
  if (!payRow.value || dimension.value === 'member') return
  payError.value = ''
  try {
    if (String(payForm.amount).trim() === '') throw Error('本次核销金额应为大于 0 的数字')
    recordPayment(settleDimension(), payRow.value.id, Number(payForm.amount), payForm.note)
    payOpen.value = false
    ElMessage.success('已登记本地 Mock 收付款并核销，不修改原账单金额')
  } catch (err) { payError.value = err instanceof Error ? err.message : '保存失败' }
}

/* Close accounting period */
const closeOpen = ref(false), closeError = ref(''), closePeriodDraft = ref('2026-07')
function openClosePeriod() { closePeriodDraft.value = '2026-07'; closeError.value = ''; closeOpen.value = true }
function saveClosePeriod() {
  if (dimension.value === 'member') return
  closeError.value = ''
  try {
    const count = closePeriod(settleDimension(), closePeriodDraft.value)
    closeOpen.value = false
    ElMessage.success(`已关账 ${count} 张已结算账单（账期 ${closePeriodDraft.value}，本地 Mock）`)
  } catch (err) { closeError.value = err instanceof Error ? err.message : '关账失败' }
}

/* Next-period adjustment */
const adjustOpen = ref(false), adjustError = ref('')
const adjustForm = reactive({originalBillId: '', type: '补记' as '补记' | '冲减', amount: '' as string | number, period: '2026-08', note: ''})
const closedBillOptions = computed(() => records.value.filter(row => row.status === '已关账'))
function openAdjustment() {
  adjustForm.originalBillId = closedBillOptions.value[0]?.id ?? ''
  adjustForm.type = '补记'
  adjustForm.amount = ''
  adjustForm.period = '2026-08'
  adjustForm.note = ''
  adjustError.value = ''
  adjustOpen.value = true
}
function saveAdjustment() {
  if (dimension.value === 'member') return
  adjustError.value = ''
  try {
    if (String(adjustForm.amount).trim() === '') throw Error('调整金额应为大于 0 的数字')
    createAdjustment(settleDimension(), {
      originalBillId: adjustForm.originalBillId, type: adjustForm.type, amount: Number(adjustForm.amount),
      period: adjustForm.period, note: adjustForm.note,
    })
    adjustOpen.value = false
    ElMessage.success('下期调整账单已生成待结算记录（本地 Mock），原关账账单未修改')
  } catch (err) { adjustError.value = err instanceof Error ? err.message : '保存失败' }
}
</script>

<template>
  <div class="work settlements-page">
    <PageHeader :title="config.title" />
    <section class="panel">
      <form class="settle-filters" @submit.prevent="search">
        <el-input v-model="query.amountMin" aria-label="金额下限" placeholder="金额下限" clearable />
        <el-input v-model="query.amountMax" aria-label="金额上限" placeholder="金额上限" clearable />
        <el-input v-model="query.from" aria-label="开始时间" placeholder="开始时间" type="date" />
        <el-input v-model="query.to" aria-label="结束时间" placeholder="结束时间" type="date" />
        <el-select v-model="query.party" :aria-label="config.party" :placeholder="config.partyPh" clearable>
          <el-option v-for="p in partyOptions" :key="p" :label="p" :value="p" />
        </el-select>
        <el-select v-model="query.method" aria-label="结算方式" placeholder="结算方式" clearable>
          <el-option label="月结" value="月结" /><el-option label="预付款" value="预付款" />
        </el-select>
        <el-select v-model="query.currency" aria-label="币种" placeholder="币种" clearable>
          <el-option label="RMB" value="RMB" /><el-option label="USD" value="USD" />
        </el-select>
        <el-select v-model="query.status" aria-label="状态" placeholder="状态" clearable>
          <el-option label="草稿" value="草稿" /><el-option label="待结算" value="待结算" /><el-option label="已结算" value="已结算" /><el-option label="已关账" value="已关账" /><el-option label="已冲正" value="已冲正" />
        </el-select>
        <el-select v-model="query.owner" :aria-label="config.owner" :placeholder="config.ownerPh" clearable>
          <el-option v-for="o in ownerOptions" :key="o" :label="o" :value="o" />
        </el-select>
        <el-select v-model="query.operator" aria-label="操作人" placeholder="请选择操作人" clearable>
          <el-option v-for="o in operatorOptions" :key="o" :label="o" :value="o" />
        </el-select>
        <el-select v-model="query.sort" aria-label="排序" placeholder="最新在前">
          <el-option label="最新在前" value="最新在前" /><el-option label="最早在前" value="最早在前" />
        </el-select>
        <div class="filter-actions"><el-button type="primary" native-type="submit">搜索</el-button><el-button @click="resetFilters">重置</el-button></div>
      </form>
      <p v-if="error" role="alert">{{ error }}</p>
      <div class="settle-toolbar">
        <span class="settle-title">结算记录</span>
        <template v-if="dimension !== 'member'">
          <el-button :disabled="!unbilledCount" @click="generateBills">生成待结算账单（{{ unbilledCount }}）</el-button>
          <el-button :disabled="!draftPartyOptions.length" @click="openDraft">新建草稿账单</el-button>
          <el-button @click="openClosePeriod">财务关账</el-button>
          <el-button @click="openAdjustment">新增下期调整</el-button>
        </template>
        <span class="hint">共 {{ filtered.length }} 条</span>
        <el-select v-model.number="pageSize" aria-label="每页条数" style="width:90px;margin-left:auto" @change="page = 1">
          <el-option :value="10" label="10" /><el-option :value="20" label="20" /><el-option :value="50" label="50" />
        </el-select>
      </div>
      <el-table :data="paged" row-key="id" empty-text="暂无数据">
        <el-table-column prop="id" label="ID" min-width="130" />
        <el-table-column prop="partyName" :label="config.party" min-width="140" />
        <el-table-column prop="method" label="结算方式" min-width="100" />
        <el-table-column prop="details" label="结算明细" min-width="220" />
        <el-table-column prop="deltaUsage" label="增量跑量" min-width="100" />
        <el-table-column :label="config.amount" min-width="140"><template #default="{row}">{{ row.currency }} {{ row.amount.toFixed(2) }}</template></el-table-column>
        <el-table-column label="状态" min-width="100"><template #default="{row}"><el-tag :type="row.status === '已结算' ? 'success' : row.status === '已冲正' ? 'danger' : row.status === '已关账' ? 'info' : 'warning'">{{ row.status }}</el-tag></template></el-table-column>
        <el-table-column prop="note" label="备注" min-width="170" />
        <el-table-column prop="ownerName" :label="config.owner" min-width="130" />
        <el-table-column prop="operator" label="操作人" min-width="110" />
        <el-table-column prop="settledAt" label="结算时间" min-width="150" />
        <el-table-column label="操作" min-width="280">
          <template #default="{row}">
            <el-button link type="primary" @click="openDetail(row)">明细</el-button>
            <template v-if="row.status === '草稿' && config.canSettle">
              <el-button link type="primary" @click="openEditDraft(row)">编辑草稿</el-button>
              <el-button link type="primary" @click="confirmDraft(row)">确认账单</el-button>
              <el-button link type="danger" @click="openDeleteDraft(row)">删除草稿</el-button>
            </template>
            <el-button v-if="config.canSettle && row.status === '待结算'" link type="primary" @click="openSettle(row)">结算</el-button>
            <el-button v-if="config.canSettle && ['已结算', '已关账'].includes(row.status) && remainingOf(row) > 0" link type="primary" @click="openPayment(row)">登记收付款</el-button>
            <el-button v-if="row.status === '已结算'" link type="danger" @click="openReverse(row)">冲正</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="settle-pager">
        <el-button :disabled="page <= 1" @click="page--">上一页</el-button><span>第 {{ page }} / {{ pageCount }} 页</span><el-button :disabled="page >= pageCount" @click="page++">下一页</el-button>
      </div>
    </section>

    <BaseDialog v-model="detailOpen" :title="detailRow ? `结算明细 · ${detailRow.id}` : '结算明细'">
      <template v-if="detailRow">
        <dl class="settle-detail">
          <dt>ID</dt><dd>{{ detailRow.id }}</dd>
          <dt>{{ config.party }}</dt><dd>{{ detailRow.partyName }}</dd>
          <dt>结算方式</dt><dd>{{ detailRow.method }}</dd>
          <dt>结算明细</dt><dd>{{ detailRow.details }}</dd>
          <dt>账期</dt><dd>{{ detailRow.period }}</dd>
          <dt>增量跑量</dt><dd>{{ detailRow.deltaUsage }}</dd>
          <dt>{{ config.amount }}</dt><dd>{{ detailRow.currency }} {{ detailRow.amount.toFixed(2) }}</dd>
          <dt>已核销</dt><dd>{{ detailRow.currency }} {{ (detailRow.paid || 0).toFixed(2) }}</dd>
          <dt>未核销余额</dt><dd>{{ detailRow.currency }} {{ remainingOf(detailRow).toFixed(2) }}</dd>
          <dt>状态</dt><dd>{{ detailRow.status }}</dd>
          <dt>备注</dt><dd>{{ detailRow.note || '—' }}</dd>
          <dt>{{ config.owner }}</dt><dd>{{ detailRow.ownerName }}</dd>
          <dt>操作人</dt><dd>{{ detailRow.operator }}</dd>
          <dt>结算时间</dt><dd>{{ detailRow.settledAt }}</dd>
          <template v-if="detailRow.closedAt"><dt>关账时间</dt><dd>{{ detailRow.closedAt }}</dd></template>
          <template v-if="detailRow.originalBillId"><dt>原账单 / 原账期</dt><dd>{{ detailRow.originalBillId }} / {{ detailRow.originalPeriod }}（{{ detailRow.adjustmentType }}）</dd></template>
        </dl>
        <h3 v-if="detailRow.payments?.length">收付款核销流水</h3>
        <el-table v-if="detailRow.payments?.length" :data="detailRow.payments" size="small">
          <el-table-column prop="at" label="时间" min-width="140" />
          <el-table-column prop="amount" label="核销金额" min-width="100" />
          <el-table-column prop="note" label="备注" min-width="160" />
        </el-table>
        <p class="hint">本地 Mock 明细，仅演示字段，不含真实账单或凭据。</p>
      </template>
    </BaseDialog>

    <FormDialog v-model="settleOpen" :title="settleRow ? `结算 · ${settleRow.id}` : '结算'" :error="settleError" @submit="saveSettle">
      <el-form-item label="本次金额"><el-input v-model="settleDraft.amount" type="number" aria-label="本次金额" /></el-form-item>
      <el-form-item label="备注"><el-input v-model="settleDraft.note" aria-label="备注" /></el-form-item>
      <p class="hint">仅更新本地 Mock 结算记录，不执行真实收付款。此操作将账单置为已结算并按本次金额全额核销。</p>
    </FormDialog>

    <FormDialog v-model="reverseOpen" :title="reverseRow ? `冲正 · ${reverseRow.id}` : '冲正'" :error="reverseError" submit-label="确认冲正" @submit="saveReverse">
      <el-form-item label="备注"><el-input v-model="reverseNote" aria-label="备注" placeholder="可填写冲正原因（本地 Mock）" /></el-form-item>
      <p class="hint">仅将本地 Mock 记录状态改为已冲正，不执行真实财务冲正。</p>
    </FormDialog>

    <FormDialog v-model="draftOpen" title="新建草稿账单" :error="draftError" @submit="saveDraft">
      <el-form-item :label="config.party">
        <el-select v-model="draftForm.partyName" :aria-label="config.party"><el-option v-for="p in draftPartyOptions" :key="p" :label="p" :value="p" /></el-select>
      </el-form-item>
      <el-form-item label="本次结算跑量"><el-input v-model="draftForm.quantity" type="number" aria-label="本次结算跑量" /></el-form-item>
      <el-form-item label="账期"><el-input v-model="draftForm.period" aria-label="账期" placeholder="例如 2026-08" /></el-form-item>
      <el-form-item label="币种"><el-select v-model="draftForm.currency" aria-label="草稿币种"><el-option label="RMB" value="RMB" /><el-option label="USD" value="USD" /></el-select></el-form-item>
      <el-form-item label="备注"><el-input v-model="draftForm.note" aria-label="备注" /></el-form-item>
      <p class="hint">从该主体的未出账跑量中按先进先出取部分或全部生成草稿；金额按客户渠道点位/供应商结算点位计算，删除草稿会释放占用的跑量。</p>
    </FormDialog>

    <FormDialog v-model="editDraftOpen" :title="'编辑草稿 · ' + editDraftId" :error="editDraftError" @submit="saveEditDraft">
      <el-form-item label="本次金额"><el-input v-model="editDraftForm.amount" type="number" aria-label="本次金额" /></el-form-item>
      <el-form-item label="备注"><el-input v-model="editDraftForm.note" aria-label="备注" /></el-form-item>
      <p class="hint">仅草稿可编辑；保存后仍为草稿，需显式确认账单。</p>
    </FormDialog>

    <FormDialog v-model="deleteDraftOpen" title="删除草稿账单" :error="deleteDraftError" submit-label="确认删除" @submit="confirmDeleteDraft">
      <p>确认删除草稿账单 {{ deleteDraftRow?.id }}？将释放其占用的本地 Mock 跑量，不生成真实财务记录。</p>
    </FormDialog>

    <FormDialog v-model="payOpen" :title="payRow ? (dimension === 'supplier' ? `登记付款 · ${payRow.id}` : `登记收款 · ${payRow.id}`) : '登记收付款'" :error="payError" @submit="savePayment">
      <template v-if="payRow">
        <p>账单金额：{{ payRow.currency }} {{ payRow.amount.toFixed(2) }}；已核销：{{ (payRow.paid || 0).toFixed(2) }}；未核销余额：{{ remainingOf(payRow).toFixed(2) }}</p>
      </template>
      <el-form-item label="本次核销金额"><el-input v-model="payForm.amount" type="number" aria-label="本次核销金额" /></el-form-item>
      <el-form-item label="备注"><el-input v-model="payForm.note" aria-label="备注" /></el-form-item>
      <p class="hint">登记收付款流水并核销，不修改原账单金额（本地 Mock）。</p>
    </FormDialog>

    <FormDialog v-model="closeOpen" title="财务关账" :error="closeError" submit-label="确认关账" @submit="saveClosePeriod">
      <el-form-item label="关账账期"><el-input v-model="closePeriodDraft" aria-label="关账账期" placeholder="例如 2026-07" /></el-form-item>
      <p class="hint">将该账期内已结算账单置为已关账；关账后不可冲正或改写金额，后续差异请用「新增下期调整」（本地 Mock）。</p>
    </FormDialog>

    <FormDialog v-model="adjustOpen" title="新增下期调整" :error="adjustError" @submit="saveAdjustment">
      <el-form-item label="原账单">
        <el-select v-model="adjustForm.originalBillId" aria-label="原账单"><el-option v-for="b in closedBillOptions" :key="b.id" :label="b.id + ' · ' + b.partyName + ' · ' + b.period" :value="b.id" /></el-select>
      </el-form-item>
      <el-form-item label="调整类型"><el-select v-model="adjustForm.type" aria-label="调整类型"><el-option label="补记" value="补记" /><el-option label="冲减" value="冲减" /></el-select></el-form-item>
      <el-form-item label="调整金额"><el-input v-model="adjustForm.amount" type="number" aria-label="调整金额" /></el-form-item>
      <el-form-item label="入账账期"><el-input v-model="adjustForm.period" aria-label="入账账期" placeholder="例如 2026-08" /></el-form-item>
      <el-form-item label="调整原因"><el-input v-model="adjustForm.note" aria-label="调整原因" /></el-form-item>
      <p class="hint">仅对已关账账单新增下期正负调整，保留原账单不变并引用原账单/原账期；成员结算不生成推算账单。</p>
    </FormDialog>
  </div>
</template>

<style scoped>
.settle-filters{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px 12px;margin-bottom:10px}
.settle-filters>*{min-width:0}
.filter-actions{display:flex;gap:8px;align-items:center}
.settle-toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px}
.settle-toolbar .el-button+.el-button{margin-left:0}
.settle-title{font-weight:600}
.settle-pager{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:12px;color:var(--el-text-color-secondary)}
.settle-detail{display:grid;grid-template-columns:140px minmax(0,1fr);gap:6px 12px;margin:0 0 12px}
.settle-detail dt{color:var(--el-text-color-secondary)}.settle-detail dd{margin:0;overflow-wrap:anywhere}
.hint{color:var(--el-text-color-secondary);font-size:12px;margin:4px 0 0}
@media(max-width:700px){.settle-filters{grid-template-columns:minmax(0,1fr)}.settle-detail{grid-template-columns:minmax(0,1fr)}}
</style>
