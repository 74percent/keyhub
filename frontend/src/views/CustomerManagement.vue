<script setup lang="ts">
import {computed, reactive, ref} from 'vue'
import {useRouter} from 'vue-router'
import {ElMessage} from 'element-plus'
import PageHeader from '../components/PageHeader.vue'
import ViewTabs from '../components/ViewTabs.vue'
import FormDialog from '../components/FormDialog.vue'
import BaseDialog from '../components/BaseDialog.vue'
import {useMediaQuery} from '../composables/useMediaQuery'
import {keyTypes} from '../services/inventory'
import {syncKeyTypes, keyTypeCodes} from '../services/usage-sync'
import {
  customerStore, subjectName, salesName, ratesSummary, addSubject, nextCustomerId, saveCustomer,
  type CustomerRecord, type CustomerSubject,
} from '../services/customers'

const router = useRouter()
const desktop = useMediaQuery('(min-width: 851px)')
const subjects = computed(() => customerStore.value.subjects)
const salespersons = computed(() => customerStore.value.salespersons)
const customers = computed(() => customerStore.value.customers)

const selectedSubject = ref('all')
const subjectSearch = ref('')
const selectedIds = ref<string[]>([])
const table = ref<{ clearSelection(): void }>()
const page = ref(1), pageSize = ref(20)

const emptyQuery = () => ({keyword: '', method: '', protocol: '', status: '', salesId: '', keeper: '', from: '', to: '', pending: ''})
const query = reactive(emptyQuery())
const applied = ref(emptyQuery())
const filterError = ref('')
const filtersOpen = ref(true)

const subjectList = computed(() => {
  const q = subjectSearch.value.trim().toLowerCase()
  return subjects.value.filter(subject => {
    if (!q) return true
    return subject.name.toLowerCase().includes(q) ||
      customers.value.some(c => c.subjectId === subject.id && c.name.toLowerCase().includes(q))
  })
})
function subjectCount(id: string) { return customers.value.filter(c => c.subjectId === id).length }
function selectSubject(id: string) { selectedSubject.value = id; page.value = 1; clearSelection() }
const activeSubjectLabel = computed(() => selectedSubject.value === 'all' ? '全部客户' : subjectName(selectedSubject.value))

const filtered = computed(() => {
  const q = applied.value
  const term = q.keyword.trim().toLowerCase()
  return customers.value.filter(c => {
    if (selectedSubject.value !== 'all' && c.subjectId !== selectedSubject.value) return false
    if (term && ![c.name, c.site, c.contact].some(v => String(v).toLowerCase().includes(term))) return false
    if (q.method && c.method !== q.method) return false
    if (q.protocol && c.protocol !== q.protocol) return false
    if (q.status && c.status !== q.status) return false
    if (q.salesId && c.salesId !== q.salesId) return false
    if (q.keeper && c.keeper !== q.keeper) return false
    const day = c.createdAt.slice(0, 10)
    if (q.from && day < q.from) return false
    if (q.to && day > q.to) return false
    if (q.pending && (c.pendingCalls > 0) !== (q.pending === '是')) return false
    return true
  })
})
const pageCount = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize.value)))
const paged = computed(() => filtered.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value))
const selectedRows = computed(() => customers.value.filter(c => selectedIds.value.includes(c.id)))

function clearSelection() { selectedIds.value = []; table.value?.clearSelection() }
function search() {
  if (query.from && query.to && query.from > query.to) { filterError.value = '开始时间不能晚于结束时间'; return }
  filterError.value = ''
  applied.value = {...query, keyword: query.keyword.trim()}
  page.value = 1
  clearSelection()
}
function resetFilters() {
  Object.assign(query, emptyQuery())
  applied.value = emptyQuery()
  selectedSubject.value = 'all'
  subjectSearch.value = ''
  filterError.value = ''
  page.value = 1
  clearSelection()
}

/* Customer config dialog (six tabs as observed). */
const configTabs = [
  {key: 'base', label: '基础信息'}, {key: 'channels', label: '启用渠道'}, {key: 'rates', label: '渠道点位'},
  {key: 'info', label: '对接信息'}, {key: 'config', label: '渠道配置'}, {key: 'contact', label: '联系方式'},
]
const channelProtocols: Record<string, string> = {VertexGemini:'VTG', VertexClaude:'VERTEX_CLAUDE', AiStudio:'AS', ASOAUTH:'AS_OAUTH', AzureGPT:'AZURE_OPENAI', AzureClaude:'AZURE_CLAUDE', awsb:'AWS', OaiSmall:'OAI', OaiBig:'OAI', ClaudeSmall:'CLAUDE', ClaudeBig:'CLAUDE', OpenRouter:'OPENROUTER', DigitalOcean:'DIGITALOCEAN', ClaudeEnterprise:'CLAUDE', Opencode:'CLAUDE'}
const channelModelCounts: Record<string, number> = {VertexGemini:38, VertexClaude:8, AiStudio:25, ASOAUTH:45, AzureGPT:28, AzureClaude:12, awsb:9, OaiSmall:25, OaiBig:25, ClaudeSmall:14, ClaudeBig:14, OpenRouter:62, DigitalOcean:8, ClaudeEnterprise:12, Opencode:11}
function channelLabel(type: string) { return `${keyTypeCodes[type] ?? ''} ${type} ${channelProtocols[type] ?? ''} · ${channelModelCounts[type] ?? 0} 个模型`.trim() }
const configOpen = ref(false), configError = ref(''), configNew = ref(false), configTab = ref('base'), testResult = ref('')
const credentialDraft = reactive({account: '', userId: '', password: '', apiAddress: '', apiKey: ''})
const contactPhones = ref<string[]>([''])
const blankCustomer = (): CustomerRecord => ({
  id: nextCustomerId(), name: '', subjectId: selectedSubject.value === 'all' ? (subjects.value[0]?.id ?? '') : selectedSubject.value,
  salesId: salespersons.value[0]?.id ?? '', keeper: customerStore.value.maintainers[0] ?? '', note: '', priority: 0,
  nameRule: '默认', method: 'API', protocol: 'NewAPI', site: 'https://demo.invalid', calls: 0, pendingCalls: 0, paid: 0,
  createdAt: '', updatedAt: '', status: '正常',
  enabledTypes: Object.fromEntries(keyTypes.map(type => [type, false])),
  rates: Object.fromEntries(keyTypes.map(type => [type, null])),
  discounts: Object.fromEntries(keyTypes.map(type => [type, null])),
  copies: 1, models: 'demo-chat', group: 'default', channelPriority: 0, contact: '', buyout: false,
  groupName: '', settlementInfo: '', rebateInfo: '', orgHistory: [],
  defaultWeight: 1000, defaultProxy: '', enableRemark: false, remarkRule: '', sequence: 1, advancedConfig: '',
  dockName: '', useKeyProxy: false, customsExchangeRate: 1, channelIdChange: '否', authSource: '手填用户令牌',
  authHeader: '', channelNamePrefix: '', channelExpire: '', apiPath: '', asoPush: false, keyTransferFormat: 'Bearer API Key', multiKeySelection: '全部',
})
const draft = reactive<CustomerRecord>(blankCustomer())
function openConfig(customer?: CustomerRecord) {
  configError.value = ''; testResult.value = ''; configTab.value = 'base'
  const base = blankCustomer()
  if (customer) {
    configNew.value = false
    const cloned = JSON.parse(JSON.stringify(customer)) as Partial<CustomerRecord>
    const merged = {...base, ...cloned}
    merged.discounts = {...base.discounts, ...(cloned.discounts ?? {})}
    Object.assign(draft, merged)
  } else {
    configNew.value = true
    Object.assign(draft, base)
  }
  Object.assign(credentialDraft, {account: '', userId: '', password: '', apiAddress: '', apiKey: ''})
  contactPhones.value = draft.contact ? draft.contact.split(/[,，]/).map(v => v.trim()).filter(Boolean) : ['']
  if (!contactPhones.value.length) contactPhones.value = ['']
  configOpen.value = true
}
const enabledTypeList = computed(() => syncKeyTypes.filter(type => draft.enabledTypes[type]))
function testConnection() {
  try {
    const url = new URL(draft.site.trim())
    testResult.value = ['http:', 'https:'].includes(url.protocol) ? '模拟通过：地址格式有效，未访问网络' : '地址格式无效'
  } catch { testResult.value = '地址格式无效' }
}
function saveConfig() {
  configError.value = ''
  try {
    if ([draft.priority, draft.copies, draft.channelPriority].some(v => String(v).trim() === '')) throw Error('优先级和默认份数应为有效整数')
    const rates: Record<string, number | null> = {}
    const discounts: Record<string, number | null> = {}
    for (const type of keyTypes) {
      const value = draft.rates[type]
      if (value === null || value === undefined || String(value).trim() === '') rates[type] = null
      else rates[type] = Number(value)
      const discount = draft.discounts[type]
      if (discount === null || discount === undefined || String(discount).trim() === '') discounts[type] = null
      else discounts[type] = Number(discount)
    }
    const payload: CustomerRecord = {
      ...draft,
      priority: Number(draft.priority),
      copies: Number(draft.copies),
      channelPriority: Number(draft.channelPriority),
      enabledTypes: {...draft.enabledTypes},
      rates,
      discounts,
      contact: contactPhones.value.map(v => v.trim()).filter(Boolean).join(', '),
      orgHistory: [...draft.orgHistory],
    }
    saveCustomer(payload, configNew.value)
    configOpen.value = false
    ElMessage.success('客户配置已保存到本地')
  } catch (error) { configError.value = error instanceof Error ? error.message : '保存失败' }
}

/* New subject */
const subjectOpen = ref(false), subjectError = ref(''), subjectDraft = ref('')
function openNewSubject() { subjectDraft.value = ''; subjectError.value = ''; subjectOpen.value = true }
function saveSubject() {
  subjectError.value = ''
  try { addSubject(subjectDraft.value); subjectOpen.value = false; ElMessage.success('结算主体已创建（本地 Mock）') }
  catch (error) { subjectError.value = error instanceof Error ? error.message : '保存失败' }
}

/* Batch actions */
const salesOpen = ref(false), salesError = ref(''), salesDraft = ref('')
function openChangeSales() {
  if (!selectedRows.value.length) return
  salesDraft.value = salespersons.value[0]?.id ?? ''; salesError.value = ''
  salesOpen.value = true
}
function saveChangeSales() {
  salesError.value = ''
  try {
    const person = salespersons.value.find(s => s.id === salesDraft.value)
    if (!person) throw Error('请选择有效的所属销售员')
    const count = selectedRows.value.length
    selectedRows.value.forEach(c => { c.salesId = person.id; c.updatedAt = '2026-07-02' })
    salesOpen.value = false; clearSelection()
    ElMessage.success(`已将 ${count} 位客户的销售员更新（本地 Mock）`)
  } catch (error) { salesError.value = error instanceof Error ? error.message : '保存失败' }
}
const deleteOpen = ref(false)
function openDelete() { if (!selectedRows.value.length) return; deleteOpen.value = true }
function confirmDelete() {
  const ids = new Set(selectedRows.value.map(c => c.id))
  const count = ids.size
  customerStore.value.customers = customers.value.filter(c => !ids.has(c.id))
  deleteOpen.value = false; clearSelection()
  ElMessage.success(`已在本地 Mock 删除 ${count} 位客户`)
}
function batchDisable() {
  if (!selectedRows.value.length) return
  const count = selectedRows.value.length
  selectedRows.value.forEach(c => { c.status = '停用'; c.updatedAt = '2026-07-02' })
  clearSelection()
  ElMessage.success(`已禁用所选 ${count} 位客户（本地 Mock）`)
}
function batchSettle() {
  if (!selectedRows.value.length) return
  const sum = selectedRows.value.reduce((total, c) => total + c.pendingCalls, 0)
  ElMessage.success(`所选客户待结算跑量合计 ${sum}（本地 Mock，不生成账单）`)
}

/* Change settlement subject */
const moveOpen = ref(false), moveError = ref('')
const moveDraft = reactive({subjectId: '', from: ''})
const moveCustomer = computed(() => selectedRows.value.length === 1 ? selectedRows.value[0] : null)
function openMove() {
  if (!moveCustomer.value) { ElMessage.warning('请先选择一位客户'); return }
  moveDraft.subjectId = moveCustomer.value.subjectId
  moveDraft.from = '2026-07-02T10:00'
  moveError.value = ''
  moveOpen.value = true
}
function saveMove() {
  moveError.value = ''
  try {
    const customer = moveCustomer.value
    if (!customer) throw Error('请先选择一位客户')
    if (!subjects.value.some(s => s.id === moveDraft.subjectId)) throw Error('请选择有效的结算主体')
    if (!moveDraft.from) throw Error('请输入生效时间')
    if (customer.orgHistory.some(h => h.from === moveDraft.from)) throw Error('该时刻已有变更')
    customer.orgHistory.push({from: moveDraft.from, subjectId: moveDraft.subjectId})
    customer.subjectId = moveDraft.subjectId
    customer.updatedAt = '2026-07-02'
    moveOpen.value = false; clearSelection()
    ElMessage.success('主体归属版本已保存到本地，不重写历史账单')
  } catch (error) { moveError.value = error instanceof Error ? error.message : '保存失败' }
}

/* Local preview dialogs */
const monitorOpen = ref(false)
const channelsOpen = ref(false), channelsCustomer = ref<CustomerRecord | null>(null)
function openChannels(customer: CustomerRecord) { channelsCustomer.value = customer; channelsOpen.value = true }
function goChannels() { channelsOpen.value = false; router.push('/customer-keys') }
function settleRow(customer: CustomerRecord) {
  ElMessage.info(`客户 ${customer.name} 待结算跑量 ${customer.pendingCalls}；结算页面待第 3 批迁移（本地 Mock）`)
}
</script>

<template>
  <div class="work customers-work">
    <PageHeader title="客户管理" />

    <section class="panel">
      <div class="filter-head">
        <el-button @click="filtersOpen = !filtersOpen">{{ filtersOpen ? '收起筛选' : '展开筛选' }}</el-button>
        <span class="hint">共 {{ filtered.length }} 条</span>
      </div>
      <form v-show="filtersOpen" class="customer-filters" @submit.prevent="search">
        <el-input v-model="query.keyword" aria-label="关键词" placeholder="搜索客户、账号或域名" clearable />
        <el-select v-model="query.method" aria-label="对接方式" placeholder="对接方式" clearable>
          <el-option label="API 对接" value="API" /><el-option label="手动上 K" value="人工" />
        </el-select>
        <el-select v-model="query.protocol" aria-label="外站协议" placeholder="外站协议" clearable>
          <el-option label="NewAPI" value="NewAPI" /><el-option label="OneAPI" value="OneAPI" />
        </el-select>
        <el-select v-model="query.status" aria-label="状态" placeholder="状态" clearable>
          <el-option label="正常" value="正常" /><el-option label="停用" value="停用" />
        </el-select>
        <el-select v-model="query.salesId" aria-label="所属销售员" placeholder="所属销售员" clearable>
          <el-option v-for="s in salespersons" :key="s.id" :label="s.name" :value="s.id" />
        </el-select>
        <el-select v-model="query.keeper" aria-label="维护人" placeholder="维护人" clearable>
          <el-option v-for="k in customerStore.maintainers" :key="k" :label="k" :value="k" />
        </el-select>
        <el-input v-model="query.from" aria-label="开始时间" placeholder="开始时间" type="date" />
        <el-input v-model="query.to" aria-label="结束时间" placeholder="结束时间" type="date" />
        <el-select v-model="query.pending" aria-label="是否有待结算跑量" placeholder="是否有待结算跑量" clearable>
          <el-option label="是" value="是" /><el-option label="否" value="否" />
        </el-select>
        <div class="filter-actions"><el-button type="primary" native-type="submit">搜索</el-button><el-button @click="resetFilters">重置</el-button></div>
      </form>
      <p v-if="filterError" role="alert">{{ filterError }}</p>

      <div class="customer-batch">
        <el-button @click="monitorOpen = true">客户监控</el-button>
        <el-button @click="clearSelection(); ElMessage.success('已刷新本地 Mock 数据')">刷新</el-button>
        <el-button :disabled="selectedIds.length !== 1" @click="openMove">更改结算主体</el-button>
        <el-button :disabled="!selectedIds.length" @click="openChangeSales">批量修改销售员</el-button>
        <el-button :disabled="!selectedIds.length" @click="batchSettle">批量结算</el-button>
        <el-button :disabled="!selectedIds.length" @click="batchDisable">批量禁用</el-button>
        <el-button :disabled="!selectedIds.length" @click="openDelete">批量删除</el-button>
      </div>

      <div class="customer-layout">
        <aside class="subject-panel">
          <div class="subject-head"><h2>结算主体</h2><el-button @click="openNewSubject">新增主体</el-button></div>
          <el-input v-model="subjectSearch" aria-label="搜索结算主体" placeholder="搜索结算主体" clearable />
          <div class="subject-list">
            <button type="button" :aria-pressed="selectedSubject === 'all'" @click="selectSubject('all')">
              <span>全部客户</span><small>{{ customers.length }} 个客户</small>
            </button>
            <button v-for="s in subjectList" :key="s.id" type="button" :aria-pressed="selectedSubject === s.id" @click="selectSubject(s.id)">
              <span>{{ s.name }}</span><small>{{ subjectCount(s.id) }} 个客户</small><small>销售员：{{ s.salesName }}</small>
            </button>
            <p v-if="!subjectList.length" class="hint">无匹配主体</p>
          </div>
        </aside>

        <div class="customer-main">
          <div class="customer-main-head">
            <h2>{{ activeSubjectLabel }}</h2>
            <el-button type="primary" @click="openConfig()">新增客户</el-button>
          </div>
          <div class="customer-table-tools">
            <span>客户列表</span>
            <span class="hint">共 {{ filtered.length }} 条 · 已选 {{ selectedIds.length }} 条</span>
            <el-select v-model.number="pageSize" aria-label="每页客户数" style="width:110px" @change="page = 1">
              <el-option :value="10" label="10 位/页" /><el-option :value="20" label="20 位/页" /><el-option :value="50" label="50 位/页" />
            </el-select>
          </div>
          <el-table ref="table" :data="paged" row-key="id" empty-text="暂无客户" @selection-change="(items: CustomerRecord[]) => selectedIds = items.map(item => item.id)">
            <el-table-column type="selection" width="48" />
            <el-table-column prop="id" label="ID" min-width="70" />
            <el-table-column prop="name" label="客户名称" min-width="140" />
            <el-table-column label="结算主体" min-width="120"><template #default="{row}">{{ subjectName(row.subjectId) }}</template></el-table-column>
            <el-table-column label="所属销售员" min-width="120"><template #default="{row}">{{ salesName(row.salesId) }}</template></el-table-column>
            <el-table-column prop="keeper" label="维护人" min-width="100" />
            <el-table-column prop="note" label="客户说明" min-width="150" />
            <el-table-column prop="priority" label="客户优先级" min-width="100" />
            <el-table-column prop="nameRule" label="渠道命名规则" min-width="120" />
            <el-table-column label="对接方式" min-width="110"><template #default="{row}">{{ row.method === 'API' ? 'API 对接' : '手动上 K' }}</template></el-table-column>
            <el-table-column prop="site" label="对接信息" min-width="160" />
            <el-table-column prop="calls" label="累计跑量" min-width="100" />
            <el-table-column prop="pendingCalls" label="待结算跑量" min-width="110" />
            <el-table-column label="点位" min-width="220"><template #default="{row}">{{ ratesSummary(row) }}</template></el-table-column>
            <el-table-column prop="paid" label="已打款" min-width="90" />
            <el-table-column prop="createdAt" label="创建时间" min-width="110" />
            <el-table-column prop="updatedAt" label="修改时间" min-width="110" />
            <el-table-column label="状态" width="90"><template #default="{row}"><el-tag :type="row.status === '正常' ? 'success' : 'info'">{{ row.status }}</el-tag></template></el-table-column>
            <el-table-column label="操作" min-width="190" :fixed="desktop ? 'right' : false">
              <template #default="{row}">
                <el-button link type="primary" @click="openChannels(row)">渠道</el-button>
                <el-button link type="primary" @click="openConfig(row)">编辑</el-button>
                <el-button link type="primary" @click="settleRow(row)">结算</el-button>
              </template>
            </el-table-column>
          </el-table>
          <div class="customer-pager">
            <el-button :disabled="page <= 1" @click="page--">上一页</el-button>
            <span>第 {{ page }} / {{ pageCount }} 页</span>
            <el-button :disabled="page >= pageCount" @click="page++">下一页</el-button>
          </div>
        </div>
      </div>
    </section>

    <FormDialog v-model="configOpen" :title="configNew ? '客户配置 · 新增客户' : `客户配置 · ${draft.name}`" :error="configError" width="min(720px, 96vw)" @submit="saveConfig">
      <ViewTabs :tabs="configTabs" :model-value="configTab" @update:model-value="configTab = $event" />
      <template v-if="configTab === 'base'">
        <el-form-item label="客户名称"><el-input v-model="draft.name" aria-label="客户名称" placeholder="用于分配时识别，例如 hanli-aso-2.8" /></el-form-item>
        <el-form-item label="结算主体">
          <el-select v-model="draft.subjectId" aria-label="结算主体"><el-option v-for="s in subjects" :key="s.id" :label="s.name" :value="s.id" /></el-select>
        </el-form-item>
        <el-form-item label="所属销售员">
          <el-select v-model="draft.salesId" aria-label="所属销售员"><el-option v-for="s in salespersons" :key="s.id" :label="s.name" :value="s.id" /></el-select>
        </el-form-item>
        <el-form-item label="维护人">
          <el-select v-model="draft.keeper" aria-label="维护人"><el-option v-for="k in customerStore.maintainers" :key="k" :label="k" :value="k" /></el-select>
        </el-form-item>
        <el-form-item label="客户优先级"><el-input v-model="draft.priority" type="number" aria-label="客户优先级" /></el-form-item>
        <el-form-item label="客户说明"><el-input v-model="draft.note" aria-label="客户说明" placeholder="对该客户的说明/备注(选填)" /></el-form-item>
        <el-form-item label="是否支持买断"><el-switch v-model="draft.buyout" aria-label="是否支持买断" /></el-form-item>
        <el-form-item label="群名"><el-input v-model="draft.groupName" aria-label="群名" /></el-form-item>
        <el-form-item label="结算信息"><el-input v-model="draft.settlementInfo" aria-label="结算信息" /></el-form-item>
        <el-form-item label="返点信息"><el-input v-model="draft.rebateInfo" aria-label="返点信息" /></el-form-item>
      </template>
      <template v-else-if="configTab === 'channels'">
        <el-form-item label="启用渠道">
          <div class="type-checks">
            <el-checkbox v-for="type in syncKeyTypes" :key="type" v-model="draft.enabledTypes[type]">{{ channelLabel(type) }}</el-checkbox>
          </div>
        </el-form-item>
      </template>
      <template v-else-if="configTab === 'rates'">
        <p class="tab-note"><strong>客户默认点位</strong>　<span>当前台子独立点位</span></p>
        <p v-if="!enabledTypeList.length" class="hint">请先在「启用渠道」选择密钥类型。</p>
        <el-form-item v-for="type in enabledTypeList" :key="type" :label="type">
          <div class="rate-row">
            <el-input v-model="draft.rates[type]" type="number" :aria-label="type + ' 渠道点位'" placeholder="点位" />
            <el-input v-model="draft.discounts[type]" type="number" :aria-label="type + ' 渠道折扣'" placeholder="折扣" />
          </div>
        </el-form-item>
      </template>
      <template v-else-if="configTab === 'info'">
        <el-form-item label="对接名称"><el-input v-model="draft.dockName" aria-label="对接名称" /></el-form-item>
        <el-form-item label="对接方式">
          <el-select v-model="draft.method" aria-label="对接方式"><el-option label="手动上K" value="人工" /><el-option label="API 对接" value="API" /></el-select>
        </el-form-item>
        <el-form-item label="外站协议">
          <el-select v-model="draft.protocol" aria-label="外站协议"><el-option label="NewAPI" value="NewAPI" /><el-option label="OneAPI" value="OneAPI" /></el-select>
        </el-form-item>
        <el-form-item label="使用上 Key 代理"><el-switch v-model="draft.useKeyProxy" aria-label="使用上 Key 代理" /></el-form-item>
        <el-form-item label="跑量汇率（客户自定义）"><el-input v-model="draft.customsExchangeRate" type="number" aria-label="跑量汇率（客户自定义）" /></el-form-item>
        <el-form-item label="客渠 ID 是否变化?">
          <el-select v-model="draft.channelIdChange" aria-label="客渠 ID 是否变化?"><el-option label="否" value="否" /><el-option label="是" value="是" /></el-select>
        </el-form-item>
        <el-form-item label="认证来源">
          <el-select v-model="draft.authSource" aria-label="认证来源"><el-option label="手填用户令牌" value="手填用户令牌" /><el-option label="登录获取令牌" value="登录获取令牌" /></el-select>
        </el-form-item>
        <el-form-item label="认证请求头"><el-input v-model="draft.authHeader" aria-label="认证请求头" /></el-form-item>
        <el-form-item label="外站渠道名前缀"><el-input v-model="draft.channelNamePrefix" aria-label="外站渠道名前缀" placeholder="默认留空，例如 liang-02-" /></el-form-item>
        <el-form-item label="渠道过期时间"><el-input v-model="draft.channelExpire" aria-label="渠道过期时间" /></el-form-item>
        <el-form-item label="接口路径"><el-input v-model="draft.apiPath" aria-label="接口路径" /></el-form-item>
        <el-form-item label="ASOAuth 推送"><el-switch v-model="draft.asoPush" aria-label="ASOAuth 推送" /></el-form-item>
        <el-form-item label="密钥传递格式"><el-input v-model="draft.keyTransferFormat" aria-label="密钥传递格式" /></el-form-item>
        <el-form-item label="新建多密钥选择方式"><el-input v-model="draft.multiKeySelection" aria-label="新建多密钥选择方式" placeholder="模型选择方式" /></el-form-item>
        <el-form-item label="地址">
          <div class="address-line">
            <el-input v-model="draft.site" aria-label="站点地址" placeholder="仅 Mock，例如 https://demo.invalid" />
            <el-button @click="testConnection">测试连接</el-button>
            <el-button @click="ElMessage.info('本地 Mock 不登录远端获取用户 ID')">获取用户 ID</el-button>
          </div>
          <p v-if="testResult" role="status">{{ testResult }}</p>
        </el-form-item>
        <el-form-item label="账号"><el-input v-model="credentialDraft.account" aria-label="账号" placeholder="仅演示，不保存凭据" /></el-form-item>
        <el-form-item label="用户ID"><el-input v-model="credentialDraft.userId" aria-label="用户ID" placeholder="仅演示，不保存凭据" /></el-form-item>
        <el-form-item label="密码"><input v-model="credentialDraft.password" class="mock-password" type="password" aria-label="密码" autocomplete="new-password" placeholder="仅演示，不保存凭据" /></el-form-item>
        <el-form-item label="API 地址"><el-input v-model="credentialDraft.apiAddress" aria-label="API 地址" placeholder="仅演示，不保存凭据" /></el-form-item>
        <el-form-item label="API 密钥"><input v-model="credentialDraft.apiKey" class="mock-password" type="password" aria-label="API 密钥" autocomplete="new-password" placeholder="仅演示，不保存凭据" /></el-form-item>
        <p class="hint">账号、密码、用户令牌和 API 密钥仅作本地演示，不保存、不提交。</p>
      </template>
      <template v-else-if="configTab === 'config'">
        <p class="hint">继承系统配置</p>
        <el-form-item label="每个 K 创建份数"><el-input v-model="draft.copies" type="number" aria-label="每个 K 创建份数" /></el-form-item>
        <el-form-item label="默认优先级"><el-input v-model="draft.channelPriority" type="number" aria-label="默认优先级" /></el-form-item>
        <el-form-item label="默认权重"><el-input v-model="draft.defaultWeight" type="number" aria-label="默认权重" /></el-form-item>
        <el-form-item label="默认使用代理"><el-input v-model="draft.defaultProxy" aria-label="默认使用代理" placeholder="留空直连" /></el-form-item>
        <el-form-item label="分组"><el-input v-model="draft.group" aria-label="分组" /></el-form-item>
        <el-form-item label="默认支持模型"><el-input v-model="draft.models" aria-label="默认支持模型" /></el-form-item>
        <el-form-item label="启用备注"><el-switch v-model="draft.enableRemark" aria-label="启用备注" /></el-form-item>
        <el-form-item label="备注命名规则"><el-input v-model="draft.remarkRule" aria-label="备注命名规则" /></el-form-item>
        <el-form-item label="渠道命名规则"><el-input v-model="draft.nameRule" aria-label="渠道命名规则" /></el-form-item>
        <el-form-item label="渠道递增序号"><el-input v-model="draft.sequence" type="number" aria-label="渠道递增序号" placeholder="当前渠道序号" /></el-form-item>
        <el-form-item label="高级渠道配置"><el-input v-model="draft.advancedConfig" type="textarea" :rows="3" aria-label="高级渠道配置" /></el-form-item>
      </template>
      <template v-else>
        <div v-for="(phone, index) in contactPhones" :key="index" class="phone-row">
          <el-form-item :label="index === 0 ? '联系方式' : '手机号 ' + (index + 1)">
            <el-input v-model="contactPhones[index]" :aria-label="index === 0 ? '联系方式' : '手机号 ' + (index + 1)" />
          </el-form-item>
          <el-button v-if="contactPhones.length > 1" @click="contactPhones.splice(index, 1)">移除</el-button>
        </div>
        <el-button @click="contactPhones.push('')">新增手机号</el-button>
      </template>
    </FormDialog>

    <FormDialog v-model="subjectOpen" title="新增主体" :error="subjectError" @submit="saveSubject">
      <el-form-item label="名称"><el-input v-model="subjectDraft" aria-label="名称" /></el-form-item>
    </FormDialog>

    <FormDialog v-model="moveOpen" :title="moveCustomer ? `更改结算主体 · ${moveCustomer.name}` : '更改结算主体'" :error="moveError" @submit="saveMove">
      <el-form-item label="新结算主体">
        <el-select v-model="moveDraft.subjectId" aria-label="新结算主体"><el-option v-for="s in subjects" :key="s.id" :label="s.name" :value="s.id" /></el-select>
      </el-form-item>
      <el-form-item label="生效时间"><el-input v-model="moveDraft.from" type="datetime-local" aria-label="生效时间" /></el-form-item>
      <p class="hint">按调用发生时间归属，不重写已有账单。</p>
      <el-table v-if="moveCustomer" :data="moveCustomer.orgHistory" row-key="from">
        <el-table-column prop="from" label="生效时间" min-width="160" />
        <el-table-column label="主体" min-width="120"><template #default="{row}">{{ subjectName(row.subjectId) }}</template></el-table-column>
      </el-table>
    </FormDialog>

    <FormDialog v-model="salesOpen" title="批量修改销售员" :error="salesError" @submit="saveChangeSales">
      <el-form-item label="所属销售员">
        <el-select v-model="salesDraft" aria-label="所属销售员"><el-option v-for="s in salespersons" :key="s.id" :label="s.name" :value="s.id" /></el-select>
      </el-form-item>
      <p class="hint">仅修改所选的 {{ selectedRows.length }} 位客户。</p>
    </FormDialog>

    <FormDialog v-model="deleteOpen" title="批量删除客户" submit-label="确认删除" @submit="confirmDelete">
      <p>确认删除所选的 {{ selectedRows.length }} 位客户？仅删除本地 Mock 记录，不影响线上。</p>
    </FormDialog>

    <BaseDialog v-model="monitorOpen" title="客户监控 · 本地预览">
      <table>
        <thead><tr><th>客户名称</th><th>状态</th><th>对接方式</th><th>待结算跑量</th></tr></thead>
        <tbody>
          <tr v-for="c in customers" :key="c.id"><td>{{ c.name }}</td><td>{{ c.status }}</td><td>{{ c.method === 'API' ? 'API 对接' : '手动上 K' }}</td><td>{{ c.pendingCalls }}</td></tr>
        </tbody>
      </table>
      <p class="hint">仅显示本地 Mock 客户档案。</p>
    </BaseDialog>

    <BaseDialog v-model="channelsOpen" :title="channelsCustomer ? `客户渠道 · ${channelsCustomer.name}` : '客户渠道'">
      <p>本地 Mock 的客渠记录统一位于「客户密钥管理」，支持筛选、详情和待交付处理。</p>
      <template #footer>
        <button type="button" class="btn primary" @click="goChannels">前往客户密钥管理</button>
        <button type="button" class="btn" @click="channelsOpen = false">关闭</button>
      </template>
    </BaseDialog>
  </div>
</template>

<style scoped>
.hint{color:var(--el-text-color-secondary);font-size:12px;margin:4px 0 0}
.filter-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px}
.customer-filters{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px 12px;margin-bottom:12px}
.customer-filters>*{min-width:0}
.filter-actions{display:flex;gap:8px;align-items:center}
.customer-batch{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 14px}
.customer-batch .el-button+.el-button{margin-left:0}
.customer-layout{display:grid;grid-template-columns:minmax(240px, 280px) minmax(0,1fr);gap:12px;align-items:start}
.subject-panel{min-width:0;border:1px solid var(--el-border-color-light);border-radius:6px;padding:12px;background:var(--el-bg-color-overlay)}
.subject-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px}
.subject-head h2{margin:0}
.subject-list{display:grid;gap:4px;margin-top:10px;max-height:520px;overflow:auto}
.subject-list>button{display:grid;gap:2px;width:100%;text-align:left;border:1px solid transparent;background:transparent;border-radius:4px;padding:8px 10px;cursor:pointer;font:inherit;color:var(--el-text-color-regular)}
.subject-list>button small{color:var(--el-text-color-secondary);font-size:11px}
.subject-list>button:hover{background:var(--el-fill-color-light)}
.subject-list>button[aria-pressed=true]{background:var(--el-color-primary-light-9);color:var(--el-color-primary);border-color:var(--el-color-primary-light-5)}
.customer-main{min-width:0}
.customer-main-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px}
.customer-main-head h2{margin:0}
.customer-table-tools{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px}
.customer-table-tools .el-select{margin-left:auto}
.customer-pager{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:12px;color:var(--el-text-color-secondary)}
.type-checks{display:flex;flex-direction:column;gap:4px;max-height:340px;overflow:auto;width:100%}
.rate-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px;width:100%}
.address-line{display:flex;gap:8px;flex-wrap:wrap;width:100%}
.phone-row{display:flex;align-items:flex-end;gap:8px}
.tab-note{margin:0 0 10px;font-size:13px}
.mock-password{box-sizing:border-box;width:100%;height:var(--el-component-size,32px);padding:0 11px;border:1px solid var(--el-border-color);border-radius:var(--el-border-radius-base);background:var(--el-fill-color-blank);color:var(--el-text-color-regular);font:inherit}
@media(max-width:850px){.customer-layout{grid-template-columns:minmax(0,1fr)}.subject-list{max-height:240px}}
</style>
