<script setup lang="ts">
import {computed, reactive, ref} from 'vue'
import {useRouter} from 'vue-router'
import {ElMessage} from 'element-plus'
import PageHeader from '../components/PageHeader.vue'
import ViewTabs from '../components/ViewTabs.vue'
import FormDialog from '../components/FormDialog.vue'
import BaseDialog from '../components/BaseDialog.vue'
import {keyTypes, suppliers} from '../services/inventory'
import {
  autoAssignStore, ruleCustomers, addRule, deleteRule, moveRule, updateRule, setTypeDefaultSupplier, saveTypePolicy, type AutoAssignRule, type RuleInput,
} from '../services/auto-assign'

const router = useRouter()
const activeType = ref('VertexGemini')
const typeTabs = computed(() => keyTypes.map(type => ({
  key: type,
  label: `${type} (${autoAssignStore.value.rulesByType[type]?.length ?? 0})`,
})))
const activeRules = computed(() => autoAssignStore.value.rulesByType[activeType.value] ?? [])
const defaultSupplier = computed(() => autoAssignStore.value.defaultSupplierByType[activeType.value] ?? suppliers[0])
const page = ref(1)
const pageSize = 20
const pagedRules = computed(() => activeRules.value.slice((page.value - 1) * pageSize, page.value * pageSize))
const pageCount = computed(() => Math.max(1, Math.ceil(activeRules.value.length / pageSize)))
function selectType(type: string) { activeType.value = type; page.value = 1 }

const pageError = ref('')

/* Batch add customer rules (reference: 批量新增客户配置) */
const batchOpen = ref(false), batchSearch = ref(''), batchSelected = ref<string[]>([])
const batchCandidates = computed(() => {
  const q = batchSearch.value.trim().toLowerCase()
  return availableCustomers.value.filter(c => !q || c.name.toLowerCase().includes(q) || c.id.toLowerCase().includes(q))
})
function customerNumber(c: {id: string}) { return ruleCustomers.findIndex(item => item.id === c.id) + 1 }
function openBatchAdd() {
  if (!availableCustomers.value.length) { ElMessage.warning('此类型的全部客户已有规则，可编辑已有行'); return }
  batchSearch.value = ''
  batchSelected.value = []
  batchOpen.value = true
}
function toggleBatchCustomer(id: string) {
  batchSelected.value = batchSelected.value.includes(id) ? batchSelected.value.filter(item => item !== id) : [...batchSelected.value, id]
}
function selectFiltered() {
  batchSelected.value = [...new Set([...batchSelected.value, ...batchCandidates.value.map(c => c.id)])]
}
function clearFiltered() {
  const visible = new Set(batchCandidates.value.map(c => c.id))
  batchSelected.value = batchSelected.value.filter(id => !visible.has(id))
}
function submitBatch() {
  if (!batchSelected.value.length) return
  try {
    let order = Math.max(0, ...activeRules.value.map(r => r.order || 0))
    for (const customerId of batchSelected.value) {
      order++
      addRule(activeType.value, {customerId, dockInfo: '演示对接', enabled: true, useProxy: false, order, copies: 1, group: 'vt', priority: 1000, weight: 1000, models: ['demo-model']})
    }
    const count = batchSelected.value.length
    batchOpen.value = false
    ElMessage.success('已批量新增 ' + count + ' 条客户配置（本地 Mock）')
  } catch (error) { ElMessage.warning(error instanceof Error ? error.message : '提交失败') }
}

/* Add / edit rule */
const ruleOpen = ref(false), ruleError = ref(''), editingId = ref<string | null>(null)
const availableCustomers = computed(() => ruleCustomers.filter(c => !activeRules.value.some(r => r.customerId === c.id)))
const ruleForm = reactive({
  customerId: '', dockInfo: '', enabled: true, useProxy: false,
  order: 0 as string | number, copies: 1 as string | number, group: 'vt',
  priority: 1000 as string | number, weight: 1000 as string | number, models: 'demo-model',
})
function defaultRuleFields() {
  return {dockInfo: '演示对接', enabled: true, useProxy: false, copies: 1, group: 'vt', priority: 1000, weight: 1000, models: 'demo-model'}
}
function openRule(rule?: AutoAssignRule) {
  ruleError.value = ''
  if (rule) {
    editingId.value = rule.id
    Object.assign(ruleForm, {
      customerId: rule.customerId, dockInfo: rule.dockInfo ?? '', enabled: !!rule.enabled, useProxy: !!rule.useProxy,
      order: rule.order ?? 0, copies: rule.copies ?? 1, group: rule.group ?? '', priority: rule.priority ?? 0,
      weight: rule.weight ?? 0, models: (rule.models ?? []).join(', '),
    })
  } else {
    editingId.value = null
    if (!availableCustomers.value.length) { ElMessage.warning('此类型的全部客户已有规则，可编辑已有行'); return }
    Object.assign(ruleForm, {customerId: availableCustomers.value[0].id, order: Math.max(0, ...activeRules.value.map(r => r.order || 0)) + 1, ...defaultRuleFields()})
  }
  ruleOpen.value = true
}
function saveRule() {
  ruleError.value = ''
  try {
    if ([ruleForm.order, ruleForm.copies, ruleForm.priority, ruleForm.weight].some(v => String(v).trim() === '')) throw Error('分配顺序、创建份数、优先级和权重应为有效整数')
    const input: RuleInput = {
      customerId: ruleForm.customerId, dockInfo: ruleForm.dockInfo, enabled: !!ruleForm.enabled, useProxy: !!ruleForm.useProxy,
      order: Number(ruleForm.order), copies: Number(ruleForm.copies), group: ruleForm.group, priority: Number(ruleForm.priority),
      weight: Number(ruleForm.weight), models: ruleForm.models.split(/[,，\n]/).map(v => v.trim()).filter(Boolean),
    }
    if (editingId.value === null) addRule(activeType.value, input)
    else updateRule(activeType.value, editingId.value, input)
    ruleOpen.value = false
    ElMessage.success('规则已保存到本地')
  } catch (error) { ruleError.value = error instanceof Error ? error.message : '保存失败' }
}
async function copyRuleForm() {
  try { await navigator.clipboard.writeText(JSON.stringify(ruleForm, null, 2)); ElMessage.success('已复制当前规则表单（本地 Mock）') }
  catch { ElMessage.warning('浏览器未允许复制，未更改规则') }
}
function fillAllModels() { ruleForm.models = keyTypes.join(', ') }
function clearRuleForm() { ruleForm.dockInfo = ''; ruleForm.models = '' }
function autoRuleForm() { Object.assign(ruleForm, defaultRuleFields()) }
function removeRule(rule: AutoAssignRule) {
  deleteRule(activeType.value, rule.id)
  ElMessage.success('规则已删除（本地 Mock）')
}
function move(rule: AutoAssignRule, direction: -1 | 1) {
  const index = activeRules.value.findIndex(r => r.id === rule.id)
  if (index < 0) return
  moveRule(activeType.value, index, direction)
}

/* Default supplier & push policy */
const defaultOpen = ref(false), defaultError = ref(''), defaultDraft = ref(suppliers[0] as string), defaultMode = ref<'include' | 'exclude'>('include')
function openDefault() {
  defaultDraft.value = defaultSupplier.value
  defaultMode.value = (autoAssignStore.value.defaultSupplierModes[activeType.value] as 'include' | 'exclude') || 'include'
  defaultError.value = ''
  defaultOpen.value = true
}
function saveDefault() {
  defaultError.value = ''
  try { setTypeDefaultSupplier(activeType.value, defaultDraft.value, defaultMode.value); defaultOpen.value = false; ElMessage.success('类型默认供应商已保存到本地') }
  catch (error) { defaultError.value = error instanceof Error ? error.message : '保存失败' }
}
const policyOpen = ref(false), policyError = ref('')
const policyForm = reactive({useGlobal: true, batch: 12 as string | number, interval: 10 as string | number})
function openPolicy() {
  const custom = autoAssignStore.value.policyByType[activeType.value]
  const global = autoAssignStore.value.settings
  policyForm.useGlobal = !custom
  policyForm.batch = custom?.batch ?? global.batch
  policyForm.interval = custom?.interval ?? global.batchInterval
  policyError.value = ''
  policyOpen.value = true
}
function savePolicy() {
  policyError.value = ''
  try {
    saveTypePolicy(activeType.value, {useGlobal: !!policyForm.useGlobal, batch: Number(policyForm.batch), interval: Number(policyForm.interval)})
    policyOpen.value = false
    ElMessage.success('密钥推送策略已保存到本地')
  } catch (error) { policyError.value = error instanceof Error ? error.message : '保存失败' }
}
</script>

<template>
  <div class="work rules-page">
    <PageHeader title="分配规则" />
    <ViewTabs :tabs="typeTabs" :model-value="activeType" @update:model-value="selectType" />

    <section class="panel">
      <div class="rules-toolbar">
        <el-button @click="openDefault">类型默认供应商</el-button>
        <el-button type="primary" @click="openBatchAdd">新增客户配置</el-button>
        <el-button @click="openPolicy">密钥推送策略</el-button>
        <span class="rule-summary">当前类型默认供应商：{{ defaultSupplier }}</span>
      </div>
      <p v-if="pageError" role="alert">{{ pageError }}</p>
      <el-table :data="pagedRules" row-key="id" empty-text="暂无客户配置">
        <el-table-column label="分配顺序" width="110">
          <template #default="{row, $index}">{{ row.order ?? ((page - 1) * pageSize + $index + 1) }}</template>
        </el-table-column>
        <el-table-column prop="customerName" label="客户名称" min-width="140" />
        <el-table-column label="供应商配置" min-width="180">
          <template #default="{row}">
            <el-button v-if="row.supplierScope === 'follow'" link type="primary" @click="openDefault">跟随类型默认</el-button>
            <span v-else>{{ row.supplierScope }}</span>
          </template>
        </el-table-column>
        <el-table-column label="点位/折扣" min-width="110">
          <template #default="{row}">{{ row.rate === null ? '跟随类型默认' : row.rate }}</template>
        </el-table-column>
        <el-table-column label="规则启用" min-width="100">
          <template #default="{row}">{{ row.enabled ? '启用' : '停用' }}</template>
        </el-table-column>
        <el-table-column label="使用代理" min-width="130"><template #default="{row}">{{ row.useProxy ? '是' : '否' }}</template></el-table-column>
        <el-table-column prop="preset" label="预设摘要" min-width="220" />
        <el-table-column label="操作" min-width="230" fixed="right">
          <template #default="{row, $index}">
            <el-button link type="primary" @click="openRule(row)">编辑</el-button>
            <el-button link type="primary" :disabled="$index === 0" @click="move(row, -1)">上移</el-button>
            <el-button link type="primary" :disabled="(page - 1) * pageSize + $index >= activeRules.length - 1" @click="move(row, 1)">下移</el-button>
            <el-popconfirm title="确认删除这条本地分配规则？" confirm-button-text="删除" cancel-button-text="取消" :width="220" @confirm="removeRule(row)">
              <template #reference><el-button link type="danger">删除</el-button></template>
            </el-popconfirm>
          </template>
        </el-table-column>
      </el-table>
      <div class="rules-pager">
        <span>共 {{ activeRules.length }} 条</span>
        <el-button :disabled="page <= 1" @click="page--">上一页</el-button>
        <span>第 {{ page }} / {{ pageCount }} 页</span>
        <el-button :disabled="page >= pageCount" @click="page++">下一页</el-button>
      </div>
    </section>

    <FormDialog v-model="ruleOpen" :title="editingId === null ? '新增客户规则' : '编辑规则'" :error="ruleError" width="min(620px, 96vw)" @submit="saveRule">
      <div class="rule-dialog-tools">
        <el-button @click="copyRuleForm">复制</el-button>
        <el-button @click="fillAllModels">全选</el-button>
        <el-button @click="clearRuleForm">清空</el-button>
        <el-button @click="autoRuleForm">自动</el-button>
      </div>
      <p v-if="editingId" class="rule-customer-name"><strong>{{ ruleCustomers.find(c => c.id === ruleForm.customerId)?.name || '自营' }}</strong></p>
      <el-form-item v-if="editingId === null" label="客户">
        <el-select v-model="ruleForm.customerId" aria-label="客户">
          <el-option v-for="c in availableCustomers" :key="c.id" :label="c.name" :value="c.id" />
        </el-select>
      </el-form-item>
      <el-form-item label="客户对接信息"><el-input v-model="ruleForm.dockInfo" aria-label="客户对接信息" placeholder="客户对接信息" /></el-form-item>
      <el-form-item label="规则启用"><el-switch v-model="ruleForm.enabled" aria-label="规则启用" /></el-form-item>
      <el-form-item label="是否使用代理"><el-switch v-model="ruleForm.useProxy" aria-label="是否使用代理" /></el-form-item>
      <el-form-item label="分配顺序"><el-input v-model="ruleForm.order" type="number" aria-label="分配顺序" /></el-form-item>
      <el-form-item label="每个 K 创建份数"><el-input v-model="ruleForm.copies" type="number" aria-label="每个 K 创建份数" /></el-form-item>
      <el-form-item label="分组"><el-input v-model="ruleForm.group" aria-label="分组" /></el-form-item>
      <el-form-item label="优先级"><el-input v-model="ruleForm.priority" type="number" aria-label="优先级" /></el-form-item>
      <el-form-item label="权重"><el-input v-model="ruleForm.weight" type="number" aria-label="权重" /></el-form-item>
      <el-form-item label="模型列表"><el-input v-model="ruleForm.models" aria-label="模型列表" placeholder="模型选择方式" /></el-form-item>
    </FormDialog>

    <FormDialog v-model="defaultOpen" :title="activeType + ' · 类型默认供应商'" :error="defaultError" @submit="saveDefault">
      <el-form-item label="供应商范围模式">
        <el-radio-group v-model="defaultMode" aria-label="供应商范围模式">
          <el-radio value="include">仅指定供应商参与自动分配</el-radio>
          <el-radio value="exclude">排除指定供应商</el-radio>
        </el-radio-group>
      </el-form-item>
      <el-form-item :label="'当前配置供应商（' + (defaultDraft ? 1 : 0) + '）'">
        <el-select v-model="defaultDraft" aria-label="供应商">
          <el-option v-for="s in suppliers" :key="s" :label="s" :value="s" />
        </el-select>
      </el-form-item>
      <p class="hint">仅影响该类型中「跟随类型默认」的规则，不修改已有客渠。</p>
    </FormDialog>

    <FormDialog v-model="policyOpen" title="密钥推送策略" :error="policyError" @submit="savePolicy">
      <el-form-item label="每批推送任务数"><el-input v-model="policyForm.batch" type="number" aria-label="每批推送任务数" :disabled="!!policyForm.useGlobal" /></el-form-item>
      <el-form-item label="使用全局配置"><el-switch v-model="policyForm.useGlobal" aria-label="使用全局配置" /></el-form-item>
      <el-form-item label="批次推送间隔"><el-input v-model="policyForm.interval" type="number" aria-label="批次推送间隔" :disabled="!!policyForm.useGlobal" /></el-form-item>
      <p class="hint">使用全局配置时采用分配设置中的全局值；关闭后可为本类型单独设置每批推送任务数和批次推送间隔（本地 Mock）。</p>
    </FormDialog>

    <BaseDialog v-model="batchOpen" title="批量新增客户配置">
      <div class="batch-tools">
        <el-input v-model="batchSearch" aria-label="搜索客户名称 / ID" placeholder="搜索客户名称 / ID" clearable />
        <el-button @click="selectFiltered">全选筛选结果</el-button>
        <el-button @click="clearFiltered">取消筛选结果</el-button>
      </div>
      <div class="batch-customers">
        <button v-for="c in batchCandidates" :key="c.id" type="button" class="batch-customer" :aria-pressed="batchSelected.includes(c.id)" @click="toggleBatchCustomer(c.id)">{{ c.name }}#{{ customerNumber(c) }} · newapi</button>
      </div>
      <p v-if="!batchCandidates.length" class="hint">无匹配客户</p>
      <p class="hint">仅添加到当前类型的本地 Mock 规则；不会立即执行自动分配。</p>
      <template #footer>
        <button type="button" class="btn" @click="batchOpen = false">取消</button>
        <button type="button" class="btn primary" :disabled="!batchSelected.length" @click="submitBatch">提交所选客户（{{ batchSelected.length }}）</button>
      </template>
    </BaseDialog>
  </div>
</template>

<style scoped>
.rules-toolbar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px}
.rules-toolbar .el-button+.el-button{margin-left:0}
.rule-summary{margin-left:auto;color:var(--el-text-color-secondary);font-size:12px}
.rules-pager{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:12px;color:var(--el-text-color-secondary)}
.rule-dialog-tools{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px}
.batch-tools{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:8px;margin-bottom:10px}
.batch-customers{display:grid;gap:6px;max-height:320px;overflow:auto}
.batch-customer{text-align:left;border:1px solid var(--el-border-color);background:var(--el-fill-color-blank);border-radius:4px;padding:8px 10px;cursor:pointer;font:inherit;color:var(--el-text-color-regular)}
.batch-customer[aria-pressed=true]{border-color:var(--el-color-primary);background:var(--el-color-primary-light-9);color:var(--el-color-primary)}
@media(max-width:600px){.batch-tools{grid-template-columns:minmax(0,1fr)}}
.rule-customer-name{margin:0 0 10px}
.hint{color:var(--el-text-color-secondary);font-size:12px;margin:4px 0 0}
.policy-detail{display:grid;grid-template-columns:150px minmax(0,1fr);gap:6px 12px;margin:0 0 12px}
.policy-detail dt{color:var(--el-text-color-secondary)}.policy-detail dd{margin:0}
</style>
