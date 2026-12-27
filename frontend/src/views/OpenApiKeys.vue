<script setup lang="ts">
import {ref} from 'vue'
import {ElMessage} from 'element-plus'
import PageHeader from '../components/PageHeader.vue'
import FormDialog from '../components/FormDialog.vue'
import {demoApiEntries, createDemoApiEntry, setDemoApiStatus, deleteDemoApiEntry, type DemoApiEntry} from '../services/openapi-demo'

const dialogOpen = ref(false), error = ref(''), nameDraft = ref('')
function openCreate() { nameDraft.value = ''; error.value = ''; dialogOpen.value = true }
function submit() {
  error.value = ''
  try {
    createDemoApiEntry(nameDraft.value)
    dialogOpen.value = false
    nameDraft.value = ''
    ElMessage.success('已创建本地演示条目（不生成真实密钥）')
  } catch (err) { error.value = err instanceof Error ? err.message : '保存失败' }
}
function toggle(row: DemoApiEntry) {
  setDemoApiStatus(row.id, row.status === '启用' ? '停用' : '启用')
  ElMessage.success('演示条目状态已更新（本地 Mock）')
}
const deleteOpen = ref(false), deleteRow = ref<DemoApiEntry | null>(null)
function openDelete(row: DemoApiEntry) { deleteRow.value = row; deleteOpen.value = true }
function confirmDelete() {
  if (deleteRow.value) deleteDemoApiEntry(deleteRow.value.id)
  deleteOpen.value = false
  ElMessage.success('演示条目已在本地删除')
}
</script>

<template>
  <div class="work openapi-page">
    <PageHeader title="OpenAPI密钥" />
    <section class="panel">
      <p class="desc">管理系统级结算 OpenAPI 的认证密钥。密钥只会在创建成功时完整显示一次。</p>
      <p class="desc">请求时使用 X-API-Key Header；Swagger 文档地址为 /docs。</p>
      <p class="info">本地 Mock 仅管理演示条目，不生成、不展示真实密钥，请不要输入真实凭据。</p>
      <div class="openapi-toolbar"><el-button type="primary" @click="openCreate">创建 API Key</el-button></div>
      <el-table :data="demoApiEntries" row-key="id" empty-text="暂无 API Key">
        <el-table-column prop="name" label="名称" min-width="150" />
        <el-table-column prop="prefix" label="Key 前缀" min-width="140" />
        <el-table-column label="状态" width="90"><template #default="{row}"><el-tag :type="row.status === '启用' ? 'success' : 'info'">{{ row.status }}</el-tag></template></el-table-column>
        <el-table-column prop="lastUsed" label="最后使用" min-width="110" />
        <el-table-column prop="createdAt" label="创建时间" min-width="110" />
        <el-table-column label="操作" min-width="150">
          <template #default="{row}">
            <el-button link :type="row.status === '启用' ? 'danger' : 'primary'" @click="toggle(row)">{{ row.status === '启用' ? '停用' : '启用' }}</el-button>
            <el-button link type="danger" @click="openDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
      <p class="hint">仅保存本地演示编号与名称，不包含任何可用凭据。</p>
    </section>

    <FormDialog v-model="dialogOpen" title="创建 API Key" :error="error" @submit="submit">
      <el-form-item label="名称"><el-input v-model="nameDraft" aria-label="名称" maxlength="80" placeholder="本地演示用途名称" /></el-form-item>
      <p class="hint">仅在本机创建一个演示条目，不会生成或展示真实 API Key。</p>
    </FormDialog>

    <FormDialog v-model="deleteOpen" title="删除演示条目" submit-label="确认删除" @submit="confirmDelete">
      <p>确认删除本地演示条目「{{ deleteRow?.name }}」？不影响任何线上密钥。</p>
    </FormDialog>
  </div>
</template>

<style scoped>
.desc{margin:0 0 8px;color:var(--el-text-color-regular);font-size:13px}
.info{margin:8px 0 12px;padding:10px;border-radius:4px;background:var(--el-color-primary-light-9);color:var(--el-text-color-secondary);font-size:13px}
.openapi-toolbar{margin-bottom:10px}
.hint{color:var(--el-text-color-secondary);font-size:12px;margin:6px 0 0}
</style>
