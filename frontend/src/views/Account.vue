<script setup lang="ts">
import {ref} from 'vue'
import {ElMessage} from 'element-plus'
import PageHeader from '../components/PageHeader.vue'

const oldPassword = ref(''), newPassword = ref(''), confirmPassword = ref('')
const error = ref('')
function save() {
  error.value = ''
  try {
    if (!oldPassword.value || !newPassword.value || !confirmPassword.value) throw Error('请填写完整的密码信息')
    if (newPassword.value.length < 8) throw Error('新密码至少 8 位（仅本地演示校验）')
    if (newPassword.value !== confirmPassword.value) throw Error('两次输入的新密码不一致')
    if (newPassword.value === oldPassword.value) throw Error('新密码不能与原密码相同')
    oldPassword.value = ''; newPassword.value = ''; confirmPassword.value = ''
    ElMessage.success('仅本地演示：未提交、未修改、未保存任何密码')
  } catch (err) { error.value = err instanceof Error ? err.message : '校验失败' }
}
</script>

<template>
  <div class="work account-page">
    <PageHeader title="个人设置" />
    <section class="panel account-panel">
      <h2>个人设置 — 修改密码</h2>
      <form class="account-form" @submit.prevent="save">
        <label>原密码<input v-model="oldPassword" class="mock-password" type="password" aria-label="原密码" autocomplete="current-password" /></label>
        <label>新密码<input v-model="newPassword" class="mock-password" type="password" aria-label="新密码" autocomplete="new-password" /></label>
        <label>确认新密码<input v-model="confirmPassword" class="mock-password" type="password" aria-label="确认新密码" autocomplete="new-password" /></label>
        <p v-if="error" role="alert">{{ error }}</p>
        <div class="account-actions"><el-button type="primary" native-type="submit">保存</el-button></div>
        <p class="hint">本地 Mock 仅做前端校验，不提交、不保存、不修改真实密码；请勿输入真实凭据。</p>
      </form>
    </section>
  </div>
</template>

<style scoped>
.account-panel{max-width:560px}
.account-panel h2{font-size:16px;margin:0 0 16px}
.account-form{display:grid;gap:12px}
.account-form label{display:grid;gap:6px;color:var(--el-text-color-regular);font-size:13px}
.mock-password{box-sizing:border-box;width:100%;height:34px;padding:0 11px;border:1px solid var(--el-border-color);border-radius:var(--el-border-radius-base);background:var(--el-fill-color-blank);color:var(--el-text-color-regular);font:inherit}
.mock-password:focus-visible{outline:1px solid var(--el-color-primary)}
.account-actions{margin-top:4px}
.hint{color:var(--el-text-color-secondary);font-size:12px;margin:0}
</style>
