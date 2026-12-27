<script setup lang="ts">
import {computed, ref, watch} from 'vue'
import {ElMessage} from 'element-plus'
import PageHeader from '../components/PageHeader.vue'
import FormDialog from '../components/FormDialog.vue'
import PermissionTree from '../components/PermissionTree.vue'
import {db} from '../services/admin'

const query = ref('')
const selected = ref(db.value.roles[0]?.id)
const role = computed(() => db.value.roles.find(r => r.id === selected.value))
const matching = computed(() => db.value.roles.filter(r => r.name.includes(query.value.trim())))
const draftGrants = ref<string[]>([])
watch(selected, () => { draftGrants.value = [...(role.value?.grants ?? [])] }, {immediate:true})
const dirty = computed(() => {
  const saved = role.value?.grants ?? []
  return saved.length !== draftGrants.value.length || draftGrants.value.some(id => !saved.includes(id))
})
function saveGrants() {
  if (!role.value || !dirty.value) return
  role.value.grants = [...draftGrants.value]
  ElMessage.success('权限已保存到本地')
}

const dialogOpen = ref(false)
const editingId = ref<string | null>(null)
const form = ref({name:'', code:''})
const error = ref('')
function showDialog(edit = false) {
  const target = edit ? role.value : undefined
  if (edit && !target) return
  editingId.value = target?.id ?? null
  // Local role IDs are the immutable codes also referenced by user.roleIds.
  form.value = {name:target?.name ?? '', code:target?.id ?? ''}
  error.value = ''
  dialogOpen.value = true
}
function saveRole() {
  const name = form.value.name.trim(), code = form.value.code.trim()
  if (!name || !code) { error.value = '请填写角色名称和角色编码'; return }
  if (db.value.roles.some(r => r.id !== editingId.value && r.name === name)) {
    error.value = '角色名称已存在'; return
  }
  if (editingId.value !== null) {
    const target = db.value.roles.find(r => r.id === editingId.value)
    if (!target) { error.value = '角色不存在'; return }
    target.name = name
  } else {
    if (db.value.roles.some(r => r.id === code)) { error.value = '角色编码已存在'; return }
    db.value.roles.push({id:code, name, grants:[]})
    selected.value = code
  }
  query.value = ''
  dialogOpen.value = false
}
</script>

<template>
  <div class="work">
    <PageHeader title="角色管理">
      <template #actions><el-button @click="showDialog()">新增角色</el-button></template>
    </PageHeader>
    <div class="roles">
      <section class="panel">
        <el-input v-model="query" placeholder="搜索角色" clearable />
        <el-button v-for="r in matching" :key="r.id" :type="r.id===selected?'primary':'default'" @click="selected=r.id">{{ r.name }}</el-button>
      </section>
      <section v-if="role" class="role-editor">
        <div class="heading"><h2>{{ role.name }}</h2><el-button @click="showDialog(true)">编辑角色</el-button></div>
        <PermissionTree :key="role.id" editable :checked="draftGrants" @change="draftGrants=$event" />
        <el-button type="primary" :disabled="!dirty" @click="saveGrants">保存权限</el-button>
      </section>
    </div>

    <FormDialog v-model="dialogOpen" :title="editingId===null?'新增角色':'编辑角色'" :error="error" @submit="saveRole">
      <el-form-item label="角色名称"><el-input v-model="form.name" aria-label="角色名称" /></el-form-item>
      <el-form-item label="角色编码"><el-input v-model="form.code" aria-label="角色编码" :readonly="editingId!==null" /></el-form-item>
    </FormDialog>
  </div>
</template>
