<script setup lang="ts">
import {computed, reactive, ref} from 'vue'
import {ElMessage} from 'element-plus'
import PageHeader from '../components/PageHeader.vue'
import FormDialog from '../components/FormDialog.vue'
import {proxyRows, proxyPolicy, saveProxy, deleteProxies, setProxiesStatus, setProxiesGroup, detectProxy, speedProxy, detectAllEnabledProxies, importProxyText, proxyExportCsv, type ProxyRow} from '../services/proxies'
import {syncKeyTypes, keyTypeCodes} from '../services/usage-sync'

const emptyQuery = () => ({keyword: '', group: '', status: ''})
const query = reactive(emptyQuery())
const applied = ref(emptyQuery())
const page = ref(1), pageSize = ref(20)
const selectedIds = ref<string[]>([])
const table = ref<{ clearSelection(): void }>()
const groupOptions = computed(() => [...new Set(proxyRows.value.map(row => row.group).filter(Boolean))])
const filtered = computed(() => {
  const q = applied.value, term = q.keyword.trim().toLowerCase()
  return proxyRows.value.filter(row => {
    if (term && ![row.name, row.address, row.note].some(v => v.toLowerCase().includes(term))) return false
    if (q.group && row.group !== q.group) return false
    if (q.status && row.status !== q.status) return false
    return true
  })
})
const pageCount = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize.value)))
const paged = computed(() => filtered.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value))
const selectedRows = computed(() => proxyRows.value.filter(row => selectedIds.value.includes(row.id)))
function clearSelection() { selectedIds.value = []; table.value?.clearSelection() }
function search() { applied.value = {...query, keyword: query.keyword.trim()}; page.value = 1; clearSelection() }
function resetFilters() { Object.assign(query, emptyQuery()); applied.value = emptyQuery(); page.value = 1; clearSelection() }

const dialogOpen = ref(false), error = ref(''), editingId = ref<string | null>(null)
const form = reactive({name: '', address: '', group: '', note: '', status: '启用' as '启用' | '停用'})
function openCreate() { editingId.value = null; Object.assign(form, {name: '', address: '', group: '默认分组', note: '', status: '启用'}); error.value = ''; dialogOpen.value = true }
function openEdit(row: ProxyRow) { editingId.value = row.id; Object.assign(form, {name: row.name, address: row.address, group: row.group, note: row.note, status: row.status}); error.value = ''; dialogOpen.value = true }
function submitProxy() {
  error.value = ''
  try { saveProxy({...form}, editingId.value ?? undefined); dialogOpen.value = false; ElMessage.success('代理已保存到本地（未访问网络）') }
  catch (err) { error.value = err instanceof Error ? err.message : '保存失败' }
}

const deleteOpen = ref(false), deleteError = ref('')
function openDelete() { if (!selectedIds.value.length) return; deleteError.value = ''; deleteOpen.value = true }
function confirmDelete() {
  try { deleteProxies(selectedIds.value); deleteOpen.value = false; clearSelection(); ElMessage.success('已删除所选本地代理') }
  catch (err) { deleteError.value = err instanceof Error ? err.message : '删除失败' }
}
const groupOpen = ref(false), groupError = ref(''), groupDraft = ref('')
function openGroup() { if (!selectedIds.value.length) return; groupDraft.value = ''; groupError.value = ''; groupOpen.value = true }
function saveGroup() {
  try { setProxiesGroup(selectedIds.value, groupDraft.value); groupOpen.value = false; clearSelection(); ElMessage.success('已更新所选代理分组（本地 Mock）') }
  catch (err) { groupError.value = err instanceof Error ? err.message : '保存失败' }
}
function batchStatus(status: '启用' | '停用') {
  if (!selectedIds.value.length) return
  try { setProxiesStatus(selectedIds.value, status); clearSelection(); ElMessage.success(`已${status}所选代理（本地 Mock）`) }
  catch (err) { ElMessage.warning(err instanceof Error ? err.message : '操作失败') }
}
const importOpen = ref(false), importError = ref(''), importDraft = ref(''), importGroup = ref('')
function openImport() { importDraft.value = ''; importGroup.value = ''; importError.value = ''; importOpen.value = true }
function submitImport() {
  importError.value = ''
  try { const count = importProxyText(importDraft.value, importGroup.value); importOpen.value = false; ElMessage.success('已导入 ' + count + ' 条本地演示代理（未访问网络）') }
  catch (err) { importError.value = err instanceof Error ? err.message : '导入失败' }
}
function exportExcel() {
  const text = proxyExportCsv()
  const blob = new Blob([text], {type: 'text/csv;charset=utf-8'})
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url; link.download = 'proxies-demo.csv'
  document.body.appendChild(link); link.click(); link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 0)
  ElMessage.success('已导出本地 Mock CSV 演示文件（不含真实凭据，非真实 Excel）')
}
function batchDetect() {
  if (!selectedIds.value.length) return
  selectedRows.value.forEach(detectProxy); clearSelection(); ElMessage.success('所选代理检测已完成（本地 Mock，未访问网络）')
}
function batchSpeed() {
  if (!selectedIds.value.length) return
  selectedRows.value.forEach(speedProxy); clearSelection(); ElMessage.success('所选代理测速已完成（本地 Mock，未访问网络）')
}
function detectAllEnabled() {
  const count = detectAllEnabledProxies(); ElMessage.success(`已检测 ${count} 个启用代理（本地 Mock）`)
}
async function copySelected() {
  if (!selectedRows.value.length) return
  const text = selectedRows.value.map(row => `${row.name}\t${row.address}\t${row.group}`).join('\n')
  try { await navigator.clipboard.writeText(text); ElMessage.success(`已复制 ${selectedRows.value.length} 条本地代理信息`) }
  catch { ElMessage.warning('浏览器未允许复制，未更改所选代理') }
}
const policyOpen = ref(false), policyError = ref('')
const policyRules = reactive<{type: string; rule: string}[]>([])
const policyDraft = reactive({defaultRule: '等待可用代理', newType: ''})
const proxyRuleOptions = ['直连', '使用可用代理', '等待可用代理']
function policyTypeLabel(type: string) { return type + ' (' + (keyTypeCodes[type] ?? type).toLowerCase() + ')' }
const availablePolicyTypes = computed(() => syncKeyTypes.filter(type => !policyRules.some(r => r.type === type)))
function openPolicy() {
  policyDraft.defaultRule = proxyPolicy.value.defaultRule || '等待可用代理'
  policyRules.splice(0, policyRules.length, ...proxyPolicy.value.rules.map(r => ({...r})))
  policyDraft.newType = availablePolicyTypes.value[0] ?? ''
  policyError.value = ''
  policyOpen.value = true
}
function addPolicyRule() {
  const type = policyDraft.newType || availablePolicyTypes.value[0]
  if (!type || policyRules.some(r => r.type === type)) return
  policyRules.push({type, rule: '直连'})
  policyDraft.newType = availablePolicyTypes.value[0] ?? ''
}
function removePolicyRule(index: number) { policyRules.splice(index, 1); policyDraft.newType = availablePolicyTypes.value[0] ?? '' }
function savePolicy() {
  policyError.value = ''
  if (!proxyRuleOptions.includes(policyDraft.defaultRule)) { policyError.value = '请选择全局默认规则'; return }
  if (policyRules.some(r => !proxyRuleOptions.includes(r.rule))) { policyError.value = '请选择有效的专用规则'; return }
  proxyPolicy.value = {defaultRule: policyDraft.defaultRule, rules: policyRules.map(r => ({...r}))}
  policyOpen.value = false
  ElMessage.success('代理策略已保存到本地（不访问网络）')
}
</script>

<template>
  <div class="work proxy-page">
    <PageHeader title="代理配置" />
    <section class="panel">
      <form class="proxy-filters" @submit.prevent="search">
        <el-input v-model="query.keyword" aria-label="名称/地址" placeholder="名称/地址" clearable />
        <el-select v-model="query.group" aria-label="代理分组" placeholder="全部代理分组" clearable>
          <el-option v-for="g in groupOptions" :key="g" :label="g" :value="g" />
        </el-select>
        <el-select v-model="query.status" aria-label="状态" placeholder="状态" clearable>
          <el-option label="启用" value="启用" /><el-option label="停用" value="停用" />
        </el-select>
        <div class="filter-actions"><el-button type="primary" native-type="submit">搜索</el-button><el-button @click="resetFilters">重置</el-button></div>
      </form>
      <div class="proxy-toolbar">
        <el-button type="primary" @click="openCreate">新增代理</el-button>
        <el-button @click="openPolicy">代理策略</el-button>
        <el-button @click="openImport">一键导入</el-button>
        <el-button @click="exportExcel">导出 Excel</el-button>
        <el-button @click="detectAllEnabled">检测所有启用代理</el-button>
        <el-button @click="detectAllEnabled">存活检测</el-button>
        <span class="hint">共 {{ filtered.length }} 条 · 已选 {{ selectedIds.length }} 条</span>
      </div>
      <div class="proxy-batch">
        <el-button :disabled="!selectedIds.length" @click="batchDetect">批量检测（{{ selectedIds.length }}）</el-button>
        <el-button :disabled="!selectedIds.length" @click="batchSpeed">批量测速（{{ selectedIds.length }}）</el-button>
        <el-button :disabled="!selectedIds.length" @click="batchStatus('启用')">批量启用（{{ selectedIds.length }}）</el-button>
        <el-button :disabled="!selectedIds.length" @click="batchStatus('停用')">批量禁用（{{ selectedIds.length }}）</el-button>
        <el-button :disabled="!selectedIds.length" @click="openDelete">批量删除（{{ selectedIds.length }}）</el-button>
        <el-button :disabled="!selectedIds.length" @click="openGroup">批量分组（{{ selectedIds.length }}）</el-button>
        <el-button :disabled="!selectedIds.length" @click="copySelected">复制完整代理信息</el-button>
      </div>
      <el-table ref="table" :data="paged" row-key="id" empty-text="暂无数据" @selection-change="(items: ProxyRow[]) => selectedIds = items.map(item => item.id)">
        <el-table-column type="selection" width="48" />
        <el-table-column prop="id" label="ID" min-width="60" />
        <el-table-column prop="name" label="代理名称" min-width="130" />
        <el-table-column prop="group" label="代理分组" min-width="110" />
        <el-table-column prop="address" label="代理地址" min-width="220" />
        <el-table-column prop="note" label="备注" min-width="140" />
        <el-table-column prop="useState" label="使用状态" min-width="100" />
        <el-table-column label="状态" width="90"><template #default="{row}"><el-tag :type="row.status === '启用' ? 'success' : 'info'">{{ row.status }}</el-tag></template></el-table-column>
        <el-table-column prop="createdAt" label="创建时间" min-width="110" />
        <el-table-column prop="detectResult" label="检测结果" min-width="140" />
        <el-table-column prop="speedResult" label="速度结果" min-width="130" />
        <el-table-column label="操作" min-width="200">
          <template #default="{row}">
            <el-button link type="primary" @click="detectProxy(row); ElMessage.success('检测完成（本地 Mock）')">检测</el-button>
            <el-button link type="primary" @click="speedProxy(row); ElMessage.success('测速完成（本地 Mock）')">测速</el-button>
            <el-button link type="primary" @click="openEdit(row)">编辑</el-button>
            <el-button link type="danger" @click="selectedIds = [row.id]; openDelete()">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="proxy-pager">
        <el-button :disabled="page <= 1" @click="page--">上一页</el-button><span>第 {{ page }} / {{ pageCount }} 页</span><el-button :disabled="page >= pageCount" @click="page++">下一页</el-button>
        <el-select v-model.number="pageSize" aria-label="每页条数" style="width:90px" @change="page = 1"><el-option :value="10" label="10" /><el-option :value="20" label="20" /><el-option :value="50" label="50" /></el-select>
      </div>
    </section>

    <FormDialog v-model="dialogOpen" :title="editingId ? '编辑代理' : '新增代理'" :error="error" @submit="submitProxy">
      <el-form-item label="代理名称"><el-input v-model="form.name" aria-label="代理名称" /></el-form-item>
      <el-form-item label="代理地址"><el-input v-model="form.address" aria-label="代理地址" placeholder="仅本地演示，请勿填写真实凭据" /></el-form-item>
      <el-form-item label="代理分组"><el-input v-model="form.group" aria-label="代理分组" /></el-form-item>
      <el-form-item label="备注"><el-input v-model="form.note" aria-label="备注" /></el-form-item>
      <el-form-item label="状态">
        <el-select v-model="form.status" aria-label="状态"><el-option label="启用" value="启用" /><el-option label="停用" value="停用" /></el-select>
      </el-form-item>
      <p class="hint">仅保存本地 Mock 配置，不验证连接、不访问网络。</p>
    </FormDialog>

    <FormDialog v-model="deleteOpen" title="批量删除代理" :error="deleteError" submit-label="确认删除" @submit="confirmDelete">
      <p>确认删除所选的 {{ selectedIds.length }} 条本地代理？仅删除 Mock 记录，不影响线上。</p>
    </FormDialog>

    <FormDialog v-model="groupOpen" title="批量分组" :error="groupError" @submit="saveGroup">
      <el-form-item label="代理分组"><el-input v-model="groupDraft" aria-label="代理分组" placeholder="请输入分组名称" /></el-form-item>
    </FormDialog>

    <FormDialog v-model="importOpen" title="一键导入" :error="importError" cancel-label="关闭" submit-label="立即导入" @submit="submitImport">
      <el-form-item label="代理分组"><el-input v-model="importGroup" aria-label="代理分组" placeholder="可选：导入项的默认代理分组" /></el-form-item>
      <el-form-item label="导入内容">
        <el-input v-model="importDraft" type="textarea" :rows="6" aria-label="导入内容" placeholder="每行：代理名称,代理地址,代理分组,备注；或 JSON 数组" />
      </el-form-item>
      <p class="hint">仅本地 Mock：支持 CSV 行或 JSON 数组，地址须为不带凭据的 http/https/socks5 地址，不访问网络。</p>
    </FormDialog>

    <FormDialog v-model="policyOpen" title="代理策略" :error="policyError" width="min(680px, 96vw)" @submit="savePolicy">
      <p class="hint">为不同密钥类型设置代理地址的分配规则。未配置专用规则的密钥类型会使用全局默认规则。</p>
      <el-form-item label="全局默认规则">
        <el-select v-model="policyDraft.defaultRule" aria-label="全局默认规则"><el-option v-for="rule in proxyRuleOptions" :key="rule" :label="rule" :value="rule" /></el-select>
      </el-form-item>
      <p class="hint">未配置专用规则的密钥类型会使用此规则；同一把密钥分配给多位客户时，在同一个代理地址只计为一把密钥。</p>
      <div v-for="(rule, index) in policyRules" :key="rule.type" class="policy-rule-row">
        <el-form-item :label="'密钥类型 ' + policyTypeLabel(rule.type) + ' 的专用规则'">
          <el-select v-model="rule.rule" :aria-label="policyTypeLabel(rule.type) + ' 专用规则'"><el-option v-for="item in proxyRuleOptions" :key="item" :label="item" :value="item" /></el-select>
        </el-form-item>
        <el-button @click="removePolicyRule(index)">取消专用规则并使用全局默认规则</el-button>
      </div>
      <el-form-item label="添加密钥类型专用规则">
        <el-select v-model="policyDraft.newType" aria-label="新增规则密钥类型" :disabled="!availablePolicyTypes.length"><el-option v-for="type in availablePolicyTypes" :key="type" :label="policyTypeLabel(type)" :value="type" /></el-select>
        <el-button :disabled="!availablePolicyTypes.length" @click="addPolicyRule">添加密钥类型专用规则</el-button>
      </el-form-item>
      <p class="hint">等待有效代理不会自动过期；任务会在代理可用后再推送，直到人工取消或策略改为其他处理方式。</p>
    </FormDialog>
  </div>
</template>

<style scoped>
.proxy-filters{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px 12px;margin-bottom:10px}
.proxy-filters>*{min-width:0}
.filter-actions{display:flex;gap:8px;align-items:center}
.proxy-toolbar,.proxy-batch{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px}
.proxy-toolbar .el-button+.el-button,.proxy-batch .el-button+.el-button{margin-left:0}
.proxy-pager{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:12px;color:var(--el-text-color-secondary)}
.hint{color:var(--el-text-color-secondary);font-size:12px;margin:4px 0 0}
.policy-rule-row{margin-bottom:8px}
@media(max-width:700px){.proxy-filters{grid-template-columns:minmax(0,1fr)}}
</style>
