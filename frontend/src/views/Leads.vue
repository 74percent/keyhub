<script setup lang="ts">
import {computed, reactive, ref} from 'vue'
import {ElMessage} from 'element-plus'
import PageHeader from '../components/PageHeader.vue'
import ViewTabs from '../components/ViewTabs.vue'
import FormDialog from '../components/FormDialog.vue'
import {keyTypes} from '../services/inventory'
import {leads, createLead, setLeadStatus, leadDay, type Lead, type LeadInput, type LeadType} from '../services/leads'

const activeType = ref<LeadType>('销售')
const typeTabs = [{key: '销售', label: '销售'}, {key: '供给', label: '供给'}]
const keyword = ref(''), keyTypeFilter = ref<string[]>([]), methodFilter = ref(''), from = ref(''), to = ref('')
const page = ref(1), pageSize = ref(20)

function day(offset: number) { return leadDay(offset) }
function weekStart() {
  const date = new Date()
  const dayOfWeek = date.getDay() || 7
  date.setDate(date.getDate() - (dayOfWeek - 1))
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}
function monthStart() {
  const date = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-01`
}
function quickRange(kind: 'today' | 'yesterday' | 'week' | 'month' | 'all') {
  if (kind === 'all') { from.value = ''; to.value = '' }
  else if (kind === 'today') { from.value = day(0); to.value = day(0) }
  else if (kind === 'yesterday') { from.value = day(-1); to.value = day(-1) }
  else if (kind === 'week') { from.value = weekStart(); to.value = day(0) }
  else { from.value = monthStart(); to.value = day(0) }
  page.value = 1
}
function clearDateRange() { from.value = ''; to.value = ''; page.value = 1 }

const filtered = computed(() => {
  const term = keyword.value.trim().toLowerCase()
  return leads.value.filter(lead => {
    if (lead.type !== activeType.value) return false
    if (term && ![lead.party, lead.owner, lead.contact, lead.requirement, lead.note, lead.quote, lead.keyTypes.join(' ')]
      .some(value => String(value).toLowerCase().includes(term))) return false
    if (keyTypeFilter.value.length && !keyTypeFilter.value.some(type => lead.keyTypes.includes(type))) return false
    if (methodFilter.value && lead.method !== methodFilter.value) return false
    const date = lead.createdAt.slice(0, 10)
    if (from.value && date < from.value) return false
    if (to.value && date > to.value) return false
    return true
  })
})
const pageCount = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize.value)))
const paged = computed(() => filtered.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value))

/* New lead dialog */
const dialogOpen = ref(false), error = ref('')
const blank = (): LeadInput => ({type: activeType.value, keyTypes: [], method: '跑付', party: '', owner: '', contact: '', rpm: null, tpm: null, requirement: '', quote: '', note: ''})
const draft = reactive<LeadInput>(blank())
function openNew() {
  Object.assign(draft, blank())
  error.value = ''
  dialogOpen.value = true
}
function save() {
  error.value = ''
  try {
    if ([draft.rpm, draft.tpm].some(v => v !== null && String(v).trim() === '')) throw Error('RPM 和 TPM 应为有效数字')
    createLead({
      ...draft,
      rpm: draft.rpm === null || String(draft.rpm).trim() === '' ? null : Number(draft.rpm),
      tpm: draft.tpm === null || String(draft.tpm).trim() === '' ? null : Number(draft.tpm),
    })
    dialogOpen.value = false
    activeType.value = draft.type
    page.value = 1
    ElMessage.success('线索已保存到本地')
  } catch (err) { error.value = err instanceof Error ? err.message : '保存失败' }
}
function toggleStatus(lead: Lead) {
  try {
    setLeadStatus(lead.id, lead.status === '生效' ? '作废' : '生效')
    ElMessage.success(lead.status === '生效' ? '线索已生效（本地 Mock）' : '线索已作废（本地 Mock）')
  } catch (err) { ElMessage.warning(err instanceof Error ? err.message : '操作失败') }
}
</script>

<template>
  <div class="work leads-page">
    <PageHeader title="销售/供给线索池" />
    <ViewTabs :tabs="typeTabs" :model-value="activeType" @update:model-value="activeType = $event as LeadType" />

    <section class="panel">
      <div class="lead-filters">
        <el-input v-model="keyword" aria-label="全文检索线索信息" placeholder="全文检索线索信息" clearable />
        <el-select v-model="keyTypeFilter" multiple filterable allow-create default-first-option aria-label="密钥类型" placeholder="选择或输入密钥类型后回车">
          <el-option v-for="type in keyTypes" :key="type" :label="type" :value="type" />
        </el-select>
        <el-select v-model="methodFilter" aria-label="方式" placeholder="请选择方式" clearable>
          <el-option label="跑付" value="跑付" /><el-option label="买断" value="买断" />
        </el-select>
        <el-input v-model="from" aria-label="开始日期" placeholder="开始日期" type="date" @change="page = 1" />
        <el-input v-model="to" aria-label="截止日期" placeholder="截止日期" type="date" @change="page = 1" />
        <div class="quick-ranges">
          <el-button v-for="item in [{key:'today',label:'今日'},{key:'yesterday',label:'昨日'},{key:'week',label:'本周'},{key:'month',label:'本月'},{key:'all',label:'全部'}]" :key="item.key" @click="quickRange(item.key as 'today' | 'yesterday' | 'week' | 'month' | 'all')">{{ item.label }}</el-button>
        </div>
        <el-button type="primary" @click="openNew">新增线索</el-button>
      </div>
      <p class="lead-count">共 {{ filtered.length }} 条</p>
      <el-table :data="paged" row-key="id" empty-text="暂无数据">
        <el-table-column prop="type" label="类型" min-width="80" />
        <el-table-column prop="method" label="方式" min-width="80" />
        <el-table-column prop="party" label="客户/供应商" min-width="150" />
        <el-table-column prop="contact" label="联系方式" min-width="160" />
        <el-table-column prop="requirement" label="要求" min-width="180" />
        <el-table-column prop="quote" label="报价" min-width="80" />
        <el-table-column label="RPM / TPM" min-width="120"><template #default="{row}">{{ row.rpm ?? '—' }} / {{ row.tpm ?? '—' }}</template></el-table-column>
        <el-table-column prop="note" label="说明" min-width="140" />
        <el-table-column label="操作" min-width="140">
          <template #default="{row}">
            <el-tag :type="row.status === '生效' ? 'success' : 'info'">{{ row.status }}</el-tag>
            <el-button link :type="row.status === '生效' ? 'danger' : 'primary'" @click="toggleStatus(row)">{{ row.status === '生效' ? '作废' : '生效' }}</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="lead-pager">
        <el-select v-model.number="pageSize" aria-label="每页条数" style="width:84px" @change="page = 1">
          <el-option :value="10" label="10" /><el-option :value="20" label="20" /><el-option :value="50" label="50" />
        </el-select>
        <el-button :disabled="page <= 1" @click="page--">上一页</el-button><span>第 {{ page }} / {{ pageCount }} 页</span><el-button :disabled="page >= pageCount" @click="page++">下一页</el-button>
      </div>
    </section>

    <FormDialog v-model="dialogOpen" title="新增线索" :error="error" width="min(620px, 96vw)" @submit="save">
      <el-form-item label="类型">
        <el-select v-model="draft.type" aria-label="类型"><el-option label="销售" value="销售" /><el-option label="供给" value="供给" /></el-select>
      </el-form-item>
      <el-form-item label="密钥类型">
        <el-select v-model="draft.keyTypes" multiple filterable allow-create default-first-option aria-label="密钥类型" placeholder="选择或输入密钥类型后回车">
          <el-option v-for="type in keyTypes" :key="type" :label="type" :value="type" />
        </el-select>
      </el-form-item>
      <el-form-item label="方式">
        <el-select v-model="draft.method" aria-label="方式"><el-option label="跑付" value="跑付" /><el-option label="买断" value="买断" /></el-select>
      </el-form-item>
      <el-form-item label="客户/供应商"><el-input v-model="draft.party" aria-label="客户/供应商" /></el-form-item>
      <el-form-item label="负责人"><el-input v-model="draft.owner" aria-label="负责人" /></el-form-item>
      <el-form-item label="联系方式"><el-input v-model="draft.contact" aria-label="联系方式" /></el-form-item>
      <el-form-item label="RPM"><el-input v-model="draft.rpm" type="number" aria-label="RPM" /></el-form-item>
      <el-form-item label="TPM"><el-input v-model="draft.tpm" type="number" aria-label="TPM" /></el-form-item>
      <el-form-item label="要求"><el-input v-model="draft.requirement" aria-label="要求" /></el-form-item>
      <el-form-item label="报价"><el-input v-model="draft.quote" aria-label="报价" /></el-form-item>
      <el-form-item label="说明"><el-input v-model="draft.note" aria-label="说明" /></el-form-item>
    </FormDialog>
  </div>
</template>

<style scoped>
.lead-filters{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px 12px;align-items:center}
.lead-filters>*{min-width:0}
.quick-ranges{display:flex;flex-wrap:wrap;gap:6px}
.quick-ranges .el-button+.el-button{margin-left:0}
.lead-count{color:var(--el-text-color-secondary);font-size:12px;margin:10px 0}
.lead-pager{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:12px;color:var(--el-text-color-secondary)}
@media(max-width:700px){.lead-filters{grid-template-columns:minmax(0,1fr)}}
</style>
