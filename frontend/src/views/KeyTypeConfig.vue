<script setup lang="ts">
import {reactive, ref} from 'vue'
import {ElMessage} from 'element-plus'
import PageHeader from '../components/PageHeader.vue'
import FormDialog from '../components/FormDialog.vue'
import {keyTypeRows, saveKeyType, deleteKeyType, type KeyTypeRow} from '../services/key-types-config'

const dialogOpen = ref(false), error = ref(''), editingCode = ref<string | null>(null)
const blank = (): KeyTypeRow => ({
  code: '', name: '', protocol: 'NewAPI', credentialFormat: 'Bearer API Key', allowBearer: true, uploadMethod: '文件',
  contentFormat: '原生 JSON', defaultModel: 'mock-default', uploadPrecheck: true, grade: '—',
  settlementMethod: '月结', models: 'mock-default', apiBase: 'https://demo.invalid', deathKeywords: '',
  deathCodes: '', allowBuyout: false, proxyDefault: '', sort: keyTypeRows.value.length + 1, enabled: true,
})
const form = reactive<KeyTypeRow>(blank())
function openCreate() { editingCode.value = null; Object.assign(form, blank()); error.value = ''; dialogOpen.value = true }
function openEdit(row: KeyTypeRow) { editingCode.value = row.code; Object.assign(form, JSON.parse(JSON.stringify(row))); error.value = ''; dialogOpen.value = true }
function clearForm() { Object.assign(form, blank()) }
async function copyForm() {
  try { await navigator.clipboard.writeText(JSON.stringify(form, null, 2)); ElMessage.success('已复制当前表单内容（本地 Mock）') }
  catch { ElMessage.warning('浏览器未允许复制，未更改表单') }
}
function submitType() {
  error.value = ''
  try {
    saveKeyType({...form}, editingCode.value ?? undefined)
    dialogOpen.value = false
    ElMessage.success('密钥类型配置已保存到本地')
  } catch (err) { error.value = err instanceof Error ? err.message : '保存失败' }
}
const deleteOpen = ref(false), deleteCode = ref<string | null>(null)
function openDelete(row: KeyTypeRow) { deleteCode.value = row.code; deleteOpen.value = true }
function confirmDelete() {
  if (deleteCode.value) deleteKeyType(deleteCode.value)
  deleteOpen.value = false
  ElMessage.success('密钥类型已在本地 Mock 删除')
}
</script>

<template>
  <div class="work key-types-page">
    <PageHeader title="密钥类型配置" />
    <section class="panel">
      <div class="type-toolbar"><el-button type="primary" @click="openCreate">新增类型</el-button><span class="hint">共 {{ keyTypeRows.length }} 条</span></div>
      <el-table :data="keyTypeRows" row-key="code" empty-text="暂无数据">
        <el-table-column prop="sort" label="排序" min-width="70" />
        <el-table-column prop="code" label="类型编码" min-width="130" />
        <el-table-column prop="name" label="类型名称" min-width="140" />
        <el-table-column prop="protocol" label="密钥协议" min-width="100" />
        <el-table-column prop="credentialFormat" label="凭证格式" min-width="130" />
        <el-table-column prop="uploadMethod" label="上传方式" min-width="100" />
        <el-table-column prop="defaultModel" label="默认检测模型" min-width="150" />
        <el-table-column label="上传预检" min-width="100"><template #default="{row}">{{ row.uploadPrecheck ? '开启' : '关闭' }}</template></el-table-column>
        <el-table-column prop="grade" label="等级划分" min-width="100" />
        <el-table-column prop="settlementMethod" label="结算方式" min-width="100" />
        <el-table-column prop="models" label="模型列表" min-width="220" />
        <el-table-column prop="apiBase" label="API 地址" min-width="170" />
        <el-table-column label="状态" width="90"><template #default="{row}"><el-tag :type="row.enabled ? 'success' : 'info'">{{ row.enabled ? '启用' : '停用' }}</el-tag></template></el-table-column>
        <el-table-column label="操作" min-width="140">
          <template #default="{row}"><el-button link type="primary" @click="openEdit(row)">编辑</el-button><el-button link type="danger" @click="openDelete(row)">删除</el-button></template>
        </el-table-column>
      </el-table>
    </section>

    <FormDialog v-model="dialogOpen" :title="editingCode ? '编辑密钥类型' : '新增密钥类型'" :error="error" width="min(680px, 96vw)" @submit="submitType">
      <div class="type-dialog-tools"><el-button @click="clearForm">清空</el-button><el-button @click="copyForm">复制</el-button></div>
      <el-form-item label="类型编码"><el-input v-model="form.code" aria-label="类型编码" :readonly="!!editingCode" /></el-form-item>
      <el-form-item label="类型名称"><el-input v-model="form.name" aria-label="类型名称" /></el-form-item>
      <el-form-item label="密钥协议">
        <el-select v-model="form.protocol" aria-label="密钥协议"><el-option label="NewAPI" value="NewAPI" /><el-option label="OneAPI" value="OneAPI" /></el-select>
      </el-form-item>
      <el-form-item label="允许凭证格式">
        <el-checkbox v-model="form.allowBearer">Bearer API Key</el-checkbox>
      </el-form-item>
      <el-form-item label="默认凭证格式">
        <el-select v-model="form.credentialFormat" aria-label="默认凭证格式"><el-option label="Bearer API Key" value="Bearer API Key" /><el-option label="文本" value="文本" /></el-select>
      </el-form-item>
      <el-form-item label="上传方式">
        <el-select v-model="form.uploadMethod" aria-label="上传方式"><el-option label="文件" value="文件" /><el-option label="逐行文本" value="逐行文本" /><el-option label="字段表单" value="字段表单" /></el-select>
      </el-form-item>
      <el-form-item label="内容格式">
        <el-select v-model="form.contentFormat" aria-label="内容格式"><el-option label="原生 JSON" value="原生 JSON" /><el-option label="文本" value="文本" /><el-option label="结构化 JSON" value="结构化 JSON" /></el-select>
      </el-form-item>
      <el-form-item label="API 根地址"><el-input v-model="form.apiBase" aria-label="API 根地址" placeholder="仅 Mock，请勿填写真实凭据" /></el-form-item>
      <el-form-item label="死亡报错关键字"><el-input v-model="form.deathKeywords" aria-label="死亡报错关键字" /></el-form-item>
      <el-form-item label="死亡状态码"><el-input v-model="form.deathCodes" aria-label="死亡状态码" /></el-form-item>
      <el-form-item label="允许买断"><el-switch v-model="form.allowBuyout" aria-label="允许买断" /></el-form-item>
      <el-form-item label="上传时是否需要预检"><el-switch v-model="form.uploadPrecheck" aria-label="上传时是否需要预检" /></el-form-item>
      <el-form-item label="预检默认使用代理"><el-input v-model="form.proxyDefault" aria-label="预检默认使用代理" /></el-form-item>
      <el-form-item label="默认检测模型"><el-input v-model="form.defaultModel" aria-label="默认检测模型" /></el-form-item>
      <el-form-item label="等级划分"><el-input v-model="form.grade" aria-label="等级划分" /></el-form-item>
      <el-form-item label="模型列表"><el-input v-model="form.models" aria-label="模型列表" placeholder="多个模型以逗号分隔" /></el-form-item>
      <el-form-item label="排序"><el-input v-model="form.sort" type="number" aria-label="排序" /></el-form-item>
      <el-form-item label="启用"><el-switch v-model="form.enabled" aria-label="启用" /></el-form-item>
    </FormDialog>

    <FormDialog v-model="deleteOpen" title="删除密钥类型" submit-label="确认删除" @submit="confirmDelete">
      <p>确认删除本地密钥类型 {{ deleteCode }}？仅删除本地 Mock 配置。</p>
    </FormDialog>
  </div>
</template>

<style scoped>
.type-toolbar{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px}
.type-dialog-tools{display:flex;gap:8px;margin-bottom:10px}
.hint{color:var(--el-text-color-secondary);font-size:12px}
</style>
