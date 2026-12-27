<script setup lang="ts">
import {computed, reactive, ref} from 'vue'
import {ElMessage} from 'element-plus'
import PageHeader from '../components/PageHeader.vue'
import FormDialog from '../components/FormDialog.vue'
import ViewTabs from '../components/ViewTabs.vue'
import {keyTypes} from '../services/inventory'
import {
  supplierMembers, supplierAdminOptions, adminName, saveMember, setMemberStatus, recordMockMemberPasswordReset,
  type SupplierMember,
} from '../services/supplier-members'

const admins = computed(() => supplierAdminOptions())
const emptyQuery = () => ({memberId: '', account: '', adminId: '', status: '', from: '', to: ''})
const query = reactive(emptyQuery())
const applied = ref(emptyQuery())
const filterError = ref('')
const page = ref(1), pageSize = ref(20)

const filtered = computed(() => {
  const q = applied.value
  return supplierMembers.value.filter(m => {
    if (q.memberId && !m.id.toLowerCase().includes(q.memberId.toLowerCase())) return false
    if (q.account && !m.account.toLowerCase().includes(q.account.toLowerCase())) return false
    if (q.adminId && m.adminId !== q.adminId) return false
    if (q.status && m.status !== q.status) return false
    const day = m.createdAt.slice(0, 10)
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
  applied.value = {...query, memberId: query.memberId.trim(), account: query.account.trim()}
  page.value = 1
}
function resetFilters() {
  Object.assign(query, emptyQuery())
  applied.value = emptyQuery()
  filterError.value = ''
  page.value = 1
}

const dialogOpen = ref(false), error = ref(''), editingId = ref<string | null>(null), passwordDraft = ref('')
const memberTabs = [{key: 'base', label: '基础信息'}, {key: 'channels', label: '渠道权限'}, {key: 'settle', label: '结算配置'}]
const memberTab = ref('base')
const selectedChannels = ref<string[]>([])
const form = reactive({account: '', displayName: '', adminId: '', status: '正常' as '正常' | '停用', settlementMethod: '月结', settlementRate: '' as string | number})
function openCreate() {
  editingId.value = null
  memberTab.value = 'base'; selectedChannels.value = []
  Object.assign(form, {account: '', displayName: '', adminId: admins.value[0]?.id ?? '', status: '正常', settlementMethod: '月结', settlementRate: ''})
  passwordDraft.value = ''
  error.value = ''
  dialogOpen.value = true
}
function openEdit(row: SupplierMember) {
  editingId.value = row.id
  memberTab.value = 'base'
  selectedChannels.value = row.channels ? row.channels.split(/[、,，]/).map(v => v.trim()).filter(Boolean) : []
  Object.assign(form, {account: row.account, displayName: row.displayName, adminId: row.adminId, status: row.status, settlementMethod: row.settlementMethod || '月结', settlementRate: typeof row.settlementRate === 'number' ? row.settlementRate : ''})
  passwordDraft.value = ''
  error.value = ''
  dialogOpen.value = true
}
function submitMember() {
  error.value = ''
  try {
    const rateText = String(form.settlementRate).trim()
    saveMember({...form, channels: selectedChannels.value.join('、'), settlementMethod: form.settlementMethod, settlementRate: rateText === '' ? null : Number(rateText)}, editingId.value ?? undefined)
    passwordDraft.value = ''
    dialogOpen.value = false
    ElMessage.success(editingId.value ? '成员已保存到本地' : '成员已创建（本地 Mock）')
  } catch (err) { error.value = err instanceof Error ? err.message : '保存失败' }
}
function toggleStatus(row: SupplierMember) {
  setMemberStatus(row.id, row.status === '正常' ? '停用' : '正常')
  ElMessage.success(row.status === '正常' ? '成员已启用（本地 Mock）' : '成员已停用（本地 Mock）')
}
const resetOpen = ref(false), resetRow = ref<SupplierMember | null>(null)
function openReset(row: SupplierMember) { resetRow.value = row; resetOpen.value = true }
function confirmReset() {
  if (!resetRow.value) return
  recordMockMemberPasswordReset(resetRow.value.id)
  resetOpen.value = false
  ElMessage.success('已模拟重置（仅本地记录，不修改真实密码）')
}
</script>

<template>
  <div class="work members-page">
    <PageHeader title="供应商成员" />
    <section class="panel">
      <form class="member-filters" @submit.prevent="search">
        <el-input v-model="query.memberId" aria-label="成员 ID" placeholder="成员 ID" clearable />
        <el-input v-model="query.account" aria-label="成员账号" placeholder="成员账号" clearable />
        <el-select v-model="query.adminId" aria-label="所属管理员" placeholder="所属管理员" clearable>
          <el-option v-for="a in admins" :key="a.id" :label="a.name" :value="a.id" />
        </el-select>
        <el-select v-model="query.status" aria-label="状态" placeholder="状态" clearable>
          <el-option label="正常" value="正常" /><el-option label="停用" value="停用" />
        </el-select>
        <el-input v-model="query.from" aria-label="开始时间" placeholder="开始时间" type="date" />
        <el-input v-model="query.to" aria-label="结束时间" placeholder="结束时间" type="date" />
        <div class="filter-actions"><el-button type="primary" native-type="submit">搜索</el-button><el-button @click="resetFilters">重置</el-button></div>
      </form>
      <p v-if="filterError" role="alert">{{ filterError }}</p>
      <div class="member-toolbar"><el-button type="primary" @click="openCreate">创建成员</el-button><span class="hint">共 {{ filtered.length }} 条</span></div>
      <el-table :data="paged" row-key="id" empty-text="暂无数据">
        <el-table-column prop="id" label="ID" min-width="100" />
        <el-table-column prop="account" label="账号" min-width="140" />
        <el-table-column prop="displayName" label="显示名" min-width="120" />
        <el-table-column label="所属管理员" min-width="120"><template #default="{row}">{{ adminName(row.adminId) }}</template></el-table-column>
        <el-table-column prop="channels" label="渠道" min-width="130" />
        <el-table-column label="累计跑量" min-width="100"><template #default="{row}">{{ row.calls.toFixed(2) }}</template></el-table-column>
        <el-table-column label="待结算跑量" min-width="110"><template #default="{row}">{{ row.pendingCalls.toFixed(2) }}</template></el-table-column>
        <el-table-column prop="settlementMethod" label="结算方式" min-width="100" />
        <el-table-column label="已打款" min-width="90"><template #default="{row}">{{ row.paid.toFixed(2) }}</template></el-table-column>
        <el-table-column prop="createdAt" label="创建时间" min-width="110" />
        <el-table-column prop="updatedAt" label="修改时间" min-width="110" />
        <el-table-column label="状态" width="90"><template #default="{row}"><el-tag :type="row.status === '正常' ? 'success' : 'info'">{{ row.status }}</el-tag></template></el-table-column>
        <el-table-column label="操作" min-width="220">
          <template #default="{row}">
            <el-button link type="primary" @click="openEdit(row)">编辑</el-button>
            <el-button link :type="row.status === '正常' ? 'danger' : 'primary'" @click="toggleStatus(row)">{{ row.status === '正常' ? '禁用' : '启用' }}</el-button>
            <el-button link type="primary" @click="openReset(row)">重置密码</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="member-pager">
        <el-button :disabled="page <= 1" @click="page--">上一页</el-button><span>第 {{ page }} / {{ pageCount }} 页</span><el-button :disabled="page >= pageCount" @click="page++">下一页</el-button>
        <el-select v-model.number="pageSize" aria-label="每页条数" style="width:90px" @change="page = 1">
          <el-option :value="10" label="10" /><el-option :value="20" label="20" /><el-option :value="50" label="50" />
        </el-select>
      </div>
    </section>

    <FormDialog v-model="dialogOpen" :title="editingId ? '编辑成员' : '创建成员'" :error="error" :submit-label="editingId ? '保存' : '新增'" width="min(560px, 96vw)" @submit="submitMember">
      <ViewTabs :tabs="memberTabs" :model-value="memberTab" @update:model-value="memberTab = $event" />
      <template v-if="memberTab === 'base'">
        <el-form-item label="所属管理员">
          <el-select v-model="form.adminId" aria-label="所属管理员"><el-option v-for="a in admins" :key="a.id" :label="a.name" :value="a.id" /></el-select>
        </el-form-item>
        <el-form-item label="成员账号"><el-input v-model="form.account" aria-label="成员账号" :readonly="!!editingId" /></el-form-item>
        <el-form-item v-if="!editingId" label="登录密码">
          <input v-model="passwordDraft" class="mock-password" type="password" aria-label="登录密码" autocomplete="new-password" placeholder="仅作演示，不保存；请勿输入真实密码" />
        </el-form-item>
        <el-form-item label="显示名"><el-input v-model="form.displayName" aria-label="显示名" /></el-form-item>
        <p class="hint">登录密码仅作前端演示，不保存、不提交。</p>
      </template>
      <template v-else-if="memberTab === 'channels'">
        <el-form-item label="渠道权限">
          <div class="type-checks">
            <el-checkbox-group v-model="selectedChannels">
              <el-checkbox v-for="type in keyTypes" :key="type" :value="type">{{ type }}</el-checkbox>
            </el-checkbox-group>
          </div>
        </el-form-item>
      </template>
      <template v-else>
        <el-form-item label="结算方式">
          <el-select v-model="form.settlementMethod" aria-label="结算方式"><el-option label="月结" value="月结" /><el-option label="预付款" value="预付款" /></el-select>
        </el-form-item>
        <el-form-item label="结算点位"><el-input v-model="form.settlementRate" type="number" aria-label="结算点位" placeholder="留空表示未配置" /></el-form-item>
        <p class="hint">仅保存本地 Mock 成员结算配置，不访问远端。</p>
      </template>
    </FormDialog>

    <FormDialog v-model="resetOpen" :title="resetRow ? `重置密码 · ${resetRow.account}` : '重置密码'" submit-label="确认重置" @submit="confirmReset">
      <p>仅为成员 {{ resetRow?.displayName }} 记录一次本地模拟重置，不修改真实账号密码。</p>
    </FormDialog>
  </div>
</template>

<style scoped>
.member-filters{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px 12px;margin-bottom:10px}
.member-filters>*{min-width:0}
.filter-actions{display:flex;gap:8px;align-items:center}
.member-toolbar{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px}
.member-pager{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:12px;color:var(--el-text-color-secondary)}
.type-checks{display:flex;flex-wrap:wrap;gap:4px 14px}
.mock-password{box-sizing:border-box;width:100%;height:var(--el-component-size,32px);padding:0 11px;border:1px solid var(--el-border-color);border-radius:var(--el-border-radius-base);background:var(--el-fill-color-blank);color:var(--el-text-color-regular);font:inherit}
.mock-password{box-sizing:border-box;width:100%;height:var(--el-component-size,32px);padding:0 11px;border:1px solid var(--el-border-color);border-radius:var(--el-border-radius-base);background:var(--el-fill-color-blank);color:var(--el-text-color-regular);font:inherit}
.hint{color:var(--el-text-color-secondary);font-size:12px;margin:4px 0 0}
@media(max-width:700px){.member-filters{grid-template-columns:minmax(0,1fr)}}
</style>
