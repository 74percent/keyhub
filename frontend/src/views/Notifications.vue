<script setup lang="ts">
import {computed, reactive, ref} from 'vue'
import {ElMessage} from 'element-plus'
import PageHeader from '../components/PageHeader.vue'
import {notificationConfig, saveNotificationConfig, type NotificationHeader} from '../services/notifications'

const draft = reactive({
  enabled: notificationConfig.value.enabled,
  url: notificationConfig.value.url,
  method: notificationConfig.value.method,
  headers: notificationConfig.value.headers.map(h => ({...h})) as NotificationHeader[],
  body: notificationConfig.value.body,
})
const error = ref('')
const preview = computed(() => draft.body
  .replace(/\{\{key_id\}\}/g, 'demo-key-id')
  .replace(/\{\{created_at\}\}/g, '2026-07-02 10:00')
  .replace(/\{\{[^}]+\}\}/g, 'demo-value'))
function addHeader() { draft.headers.push({name: '', value: ''}) }
function removeHeader(index: number) { draft.headers.splice(index, 1) }
function save() {
  error.value = ''
  try {
    const saved = saveNotificationConfig({
      enabled: !!draft.enabled,
      url: draft.url,
      method: draft.method,
      headers: draft.headers.map(h => ({...h})),
      body: draft.body,
    })
    Object.assign(draft, {enabled: saved.enabled, url: saved.url, method: saved.method, headers: saved.headers.map(h => ({...h})), body: saved.body})
    ElMessage.success('通知设置已保存到本地（不会发送网络请求）')
  } catch (err) { error.value = err instanceof Error ? err.message : '保存失败' }
}
</script>

<template>
  <div class="work notifications-page">
    <PageHeader title="通知设置" />
    <section class="panel">
      <p class="hint">每分钟检查近 24 小时内新创建且未分配的密钥，并通过 HTTP 请求发送到指定地址。</p>
      <h2>开启新密钥上传通知</h2>
      <el-switch v-model="draft.enabled" aria-label="开启新密钥上传通知" active-text="开启" inactive-text="关闭" />
      <h2>请求信息</h2>
      <p class="hint">配置接收通知的接口，并在模板中决定通知正文的承载格式。</p>
      <el-form label-position="top" class="notify-form">
        <el-form-item label="请求地址"><el-input v-model="draft.url" aria-label="请求地址" placeholder="https://example.com/webhook" /></el-form-item>
        <el-form-item label="请求方式">
          <el-select v-model="draft.method" aria-label="请求方式"><el-option label="POST" value="POST" /><el-option label="PUT" value="PUT" /><el-option label="GET" value="GET" /></el-select>
        </el-form-item>
        <el-form-item label="Headers">
          <div class="header-rows">
            <div v-for="(header, index) in draft.headers" :key="index" class="header-row">
              <el-input v-model="header.name" :aria-label="`Header 名称 ${index + 1}`" placeholder="Header 名称" />
              <el-input v-model="header.value" :aria-label="`Header 值 ${index + 1}`" placeholder="Header 值" />
              <el-button @click="removeHeader(index)">移除</el-button>
            </div>
            <el-button @click="addHeader">添加 Header</el-button>
            <p class="hint">Header 按行编辑，保存时会转换为 JSON 对象。</p>
          </div>
        </el-form-item>
        <el-form-item label="Body 模板">
          <el-input v-model="draft.body" type="textarea" :rows="6" aria-label="Body 模板" />
        </el-form-item>
      </el-form>
      <p v-if="error" role="alert">{{ error }}</p>
      <el-button type="primary" @click="save">保存</el-button>
      <p class="hint">仅保存本地 Mock 配置，不会发起任何 HTTP 请求。请勿填写真实凭据。</p>
      <h2>Body 实时预览</h2>
      <pre class="preview">{{ preview }}</pre>
    </section>
  </div>
</template>

<style scoped>
h2{font-size:15px;margin:18px 0 8px}
.hint{color:var(--el-text-color-secondary);font-size:12px;margin:4px 0}
.notify-form{max-width:680px;margin-top:10px}
.header-rows{display:grid;gap:8px;width:100%}
.header-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) auto;gap:8px;align-items:center}
.preview{background:var(--el-fill-color-light);border-radius:4px;padding:12px;font-size:12px;white-space:pre-wrap;overflow-wrap:anywhere;margin:8px 0 0;max-width:680px}
@media(max-width:600px){.header-row{grid-template-columns:minmax(0,1fr)}}
</style>
