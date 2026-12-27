<script setup lang="ts">
import {reactive, ref} from 'vue'
import {ElMessage} from 'element-plus'
import PageHeader from '../components/PageHeader.vue'
import NumberStepper from '../components/NumberStepper.vue'
import {autoAssignStore, saveAutoAssignSettings, type AutoAssignSettings} from '../services/auto-assign'

const draft = reactive<AutoAssignSettings>({...autoAssignStore.value.settings})
const error = ref('')
function save() {
  error.value = ''
  try {
    saveAutoAssignSettings({
      on: !!draft.on,
      batch: Number(draft.batch),
      scanSeconds: Number(draft.scanSeconds),
      retentionDays: Number(draft.retentionDays),
      batchInterval: Number(draft.batchInterval),
    })
    ElMessage.success('分配设置已保存到本地')
  } catch (err) { error.value = err instanceof Error ? err.message : '保存失败' }
}
</script>

<template>
  <div class="work auto-settings">
    <PageHeader title="分配设置" />
    <section class="panel">
      <p class="settings-desc">控制自动分配任务的全局开关、扫描频率与历史记录保留时长。</p>
      <div class="settings-form">
        <div class="settings-row">
          <label>全局开关</label>
          <div><el-switch v-model="draft.on" aria-label="全局开关" /></div>
        </div>
        <div class="settings-row">
          <label>扫描间隔</label>
          <div><NumberStepper v-model="draft.scanSeconds" label="扫描间隔" :min="1" /><span class="settings-unit">秒</span></div>
        </div>
        <div class="settings-row">
          <label>保留天数</label>
          <div>
            <NumberStepper v-model="draft.retentionDays" label="保留天数" :min="1" /><span class="settings-unit">天</span>
            <p class="settings-note">每小时清理超过保留天数的已结束任务；正在分配或补偿发布的任务会保留。</p>
          </div>
        </div>
        <h2>全局密钥推送策略</h2>
        <p class="settings-info">客户未单独配置密钥推送策略时，将使用此配置。</p>
        <div class="settings-row">
          <label>每批推送任务数</label>
          <div><NumberStepper v-model="draft.batch" label="每批推送任务数" :min="1" /></div>
        </div>
        <div class="settings-row">
          <label>批次推送间隔</label>
          <div><NumberStepper v-model="draft.batchInterval" label="批次推送间隔" :min="0" /><span class="settings-unit">秒</span></div>
        </div>
      </div>
      <p v-if="error" role="alert">{{ error }}</p>
      <el-button type="primary" @click="save">保存</el-button>
    </section>
  </div>
</template>

<style scoped>
.settings-desc{color:var(--el-text-color-secondary);font-size:13px;line-height:20px;margin:0 0 22px}
.settings-form{display:grid;grid-template-columns:minmax(0,200px) minmax(0,340px);gap:18px 0;max-width:560px;align-items:start}
.settings-form>h2{grid-column:1/-1;font-size:15px;margin:12px 0 0}
.settings-info{grid-column:1/-1;margin:-10px 0 0;padding:9px 14px;background:var(--el-color-primary-light-9);color:var(--el-text-color-secondary);font-size:13px;border-radius:4px}
.settings-row{display:grid;grid-column:1/-1;grid-template-columns:minmax(0,200px) minmax(0,340px);align-items:start}
.settings-row>label{display:flex;align-items:center;justify-content:flex-end;text-align:right;min-height:34px;padding-right:12px;color:var(--el-text-color-regular);font-size:14px}
.settings-row>div{display:flex;align-items:center;flex-wrap:wrap;min-height:34px;min-width:0}
.settings-unit{margin-left:8px;color:var(--el-text-color-secondary);font-size:12px}
.settings-note{flex-basis:100%;margin:6px 0 0;color:var(--el-text-color-secondary);font-size:12px;line-height:19px}
.settings-form+.el-button{margin-top:20px}
@media(max-width:560px){.settings-form,.settings-row{grid-template-columns:minmax(0,1fr);gap:4px}.settings-row>label{justify-content:flex-start;text-align:left;padding-right:0;min-height:26px}}
</style>
