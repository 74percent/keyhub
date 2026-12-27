<script setup lang="ts">
import {computed, ref} from 'vue'
import PageHeader from '../components/PageHeader.vue'
import FormDialog from '../components/FormDialog.vue'
import {useMediaQuery} from '../composables/useMediaQuery'
import {db, saveUser, setUserActive, recordMockPasswordReset, type User} from '../services/admin'

// On phones the 300px pinned column would cover the inline grant editors.
const pinActions = useMediaQuery('(min-width: 701px)')

type AuthDraft = Pick<User, 'type' | 'roleIds'>
const authDrafts = ref<Record<string, AuthDraft>>({})
const authError = ref('')
function displayedAuth(user: User): AuthDraft { return authDrafts.value[user.id] ?? user }
function stageAuth(user: User, patch: Partial<AuthDraft>) {
  const previous = displayedAuth(user)
  authDrafts.value[user.id] = {type: patch.type ?? previous.type, roleIds: [...(patch.roleIds ?? previous.roleIds)]}
}
function commitAuth(user: User) {
  const auth = authDrafts.value[user.id]
  if (!auth) return
  const current = db.value.users.find(x => x.id === user.id)
  if (!current) { authError.value = '用户已不存在'; return }
  try {
    saveUser({...current, type: auth.type, roleIds: [...auth.roleIds]})
    delete authDrafts.value[user.id]
    authError.value = ''
  } catch (error) { authError.value = error instanceof Error ? error.message : '授权保存失败' }
}

const keyword=ref(''),typeFilter=ref(''),roleFilter=ref('')
const applied=ref({keyword:'',type:'',role:''})
const userTypes=['内部用户','供应商用户']
const open=ref(false),err=ref('')
const blank=():User=>({id:'',username:'',displayName:'',type:'内部用户',active:true,roleIds:[]})
const draft=ref<User>(blank())
const rows=computed(()=>{
  const q=applied.value
  return db.value.users.filter(u=>(!q.type||u.type===q.type)&&(!q.role||u.roleIds.includes(q.role))&&[u.username,u.displayName].some(v=>v.toLowerCase().includes(q.keyword)))
})
function search(){applied.value={keyword:keyword.value.trim().toLowerCase(),type:typeFilter.value,role:roleFilter.value}}
function reset(){keyword.value='';typeFilter.value='';roleFilter.value='';search()}
function edit(u?:User){draft.value=u?{...u,roleIds:[...u.roleIds]}:blank();err.value='';open.value=true}
function submit(){try{saveUser(draft.value);open.value=false}catch(e){err.value=e instanceof Error?e.message:'保存失败'}}
</script>

<template>
  <div class="work users-work">
    <PageHeader class="users-heading" title="用户管理" description="查询用户，管理账号状态和角色。">
      <template #actions><el-button type="primary" @click="edit()">新增用户</el-button></template>
    </PageHeader>
    <section class="users-list">
      <form class="tools" @submit.prevent="search">
        <el-input v-model="keyword" aria-label="搜索用户" placeholder="用户名/显示名称" clearable />
        <el-select v-model="typeFilter" aria-label="筛选用户类型" placeholder="全部用户类型" clearable style="width:min(220px,100%)">
          <el-option label="全部用户类型" value="" />
          <el-option v-for="t in userTypes" :key="t" :label="t" :value="t" />
        </el-select>
        <el-select v-model="roleFilter" aria-label="筛选角色" placeholder="全部角色" clearable style="width:min(220px,100%)">
          <el-option label="全部角色" value="" />
          <el-option v-for="r in db.roles" :key="r.id" :label="r.name" :value="r.id" />
        </el-select>
        <el-button native-type="submit" type="primary">查询</el-button>
        <el-button @click="reset">重置</el-button>
      </form>
      <p v-if="authError" role="alert">{{ authError }}</p>
      <el-table :data="rows" row-key="id" empty-text="暂无用户">
        <el-table-column prop="username" label="用户名" min-width="135" />
        <el-table-column prop="displayName" label="显示名" min-width="130" />
        <el-table-column label="用户类型" min-width="175">
          <template #default="{row}">
            <el-select aria-label="行内用户类型" :model-value="displayedAuth(row).type" @update:model-value="stageAuth(row,{type:$event})">
              <el-option v-for="t in userTypes" :key="t" :label="t" :value="t" />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="90">
          <template #default="{row}"><el-tag :type="row.active?'success':'info'">{{ row.active?'启用':'停用' }}</el-tag></template>
        </el-table-column>
        <el-table-column label="角色" min-width="210">
          <template #default="{row}">
            <el-select aria-label="行内角色" multiple collapse-tags :model-value="displayedAuth(row).roleIds" @update:model-value="stageAuth(row,{roleIds:$event})">
              <el-option v-for="r in db.roles" :key="r.id" :label="r.name" :value="r.id" />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="300" :fixed="pinActions ? 'right' : false">
          <template #default="{row}">
            <el-button link type="primary" :disabled="!authDrafts[row.id]" @click="commitAuth(row)">保存授权</el-button>
            <el-popconfirm :key="row.id + ':' + row.active" :title="`确认${row.active ? '禁用' : '启用'}用户 ${row.username}？`" confirm-button-text="确认" cancel-button-text="取消" :width="240" @confirm="setUserActive(row.id,!row.active)">
              <template #reference><el-button link :type="row.active?'danger':'primary'">{{ row.active?'禁用':'启用' }}</el-button></template>
            </el-popconfirm>
            <el-popconfirm :title="`为 ${row.username} 模拟重置密码？仅记录本地操作，不更改真实密码。`" confirm-button-text="确认重置" cancel-button-text="取消" :width="280" @confirm="recordMockPasswordReset(row.id)">
              <template #reference><el-button link type="primary">重置密码</el-button></template>
            </el-popconfirm>
            <small v-if="row.lastMockResetAt" class="reset-note" :title="row.lastMockResetAt">已模拟重置</small>
          </template>
        </el-table-column>
      </el-table>
    </section>

    <FormDialog v-model="open" :title="draft.id?'编辑用户':'新增用户'" :error="err" @submit="submit">
      <el-form-item label="用户名"><el-input v-model="draft.username" aria-label="用户名" maxlength="80" /></el-form-item>
      <el-form-item v-if="!draft.id" label="初始密码"><input class="mock-password" type="password" aria-label="初始密码" autocomplete="new-password" placeholder="仅作演示，不保存；请勿输入真实密码" /></el-form-item>
      <el-form-item label="显示名"><el-input v-model="draft.displayName" aria-label="显示名" maxlength="80" /></el-form-item>
      <el-form-item label="用户类型">
        <el-select v-model="draft.type"><el-option v-for="t in userTypes" :key="t" :value="t" /></el-select>
      </el-form-item>
      <el-form-item label="角色">
        <el-select v-model="draft.roleIds" multiple><el-option v-for="r in db.roles" :key="r.id" :label="r.name" :value="r.id" /></el-select>
      </el-form-item>
      <el-form-item v-if="draft.id" label="启用"><el-switch v-model="draft.active" /></el-form-item>
    </FormDialog>
  </div>
</template>

<style scoped>
.mock-password{box-sizing:border-box;width:100%;height:var(--el-component-size,32px);padding:0 11px;border:1px solid var(--el-border-color);border-radius:var(--el-border-radius-base);background:var(--el-fill-color-blank);color:var(--el-text-color-regular);font:inherit}.mock-password:focus-visible{outline:1px solid var(--el-color-primary)}.users-list{min-width:0}.users-heading{align-items:flex-start}.users-list .tools{margin:16px 0;gap:10px}.users-list .tools>.el-input{width:min(260px,100%)}.users-list .tools :deep(.el-select__wrapper),.users-list .tools :deep(.el-input__wrapper){min-height:34px}.users-list .tools .el-button+.el-button{margin-left:0}
@media(min-width:701px){.users-work{padding:24px;gap:0}.users-heading{min-height:72px}}
</style>
