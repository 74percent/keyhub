<script setup lang="ts">
import {computed, ref} from 'vue'
import {ElMessage} from 'element-plus'
import PageHeader from '../components/PageHeader.vue'

interface GapRow { platform: string; channelType: string; model: string; rpm: number; tpm: number }
const platforms = ['AIMoney', 'TokenBNB']
const platform = ref('AIMoney')
const source = ref<GapRow[]>([
  {platform: 'AIMoney', channelType: 'VertexGemini', model: 'gemini-4-carbon', rpm: 120, tpm: 2400},
  {platform: 'AIMoney', channelType: 'ClaudeSmall', model: 'claude-small-demo', rpm: 60, tpm: 600},
  {platform: 'TokenBNB', channelType: 'AiStudio', model: 'mock-aistudio', rpm: 40, tpm: 800},
  {platform: 'TokenBNB', channelType: 'OpenRouter', model: 'mock-router', rpm: 30, tpm: 300},
  {platform: 'TokenBNB', channelType: 'DigitalOcean', model: 'mock-do', rpm: 20, tpm: 200},
])
const rows = computed(() => source.value.filter(row => row.platform === platform.value))
const totalRpm = computed(() => rows.value.reduce((sum, row) => sum + row.rpm, 0))
const totalTpm = computed(() => rows.value.reduce((sum, row) => sum + row.tpm, 0))
function update() {
  ElMessage.success('已更新本地 Mock 缺口数据，未访问远端平台')
}
</script>

<template>
  <div class="work model-gaps">
    <PageHeader title="模型缺口" />
    <section class="panel">
      <div class="gap-tools">
        <el-select v-model="platform" aria-label="平台" style="width:min(220px,100%)">
          <el-option v-for="p in platforms" :key="p" :label="p" :value="p" />
        </el-select>
        <el-button type="primary" @click="update">更新</el-button>
        <span class="hint">当前平台共 {{ rows.length }} 条缺口</span>
      </div>
      <el-table :data="rows" row-key="model" empty-text="暂无数据">
        <el-table-column prop="channelType" label="渠道类型" min-width="150" />
        <el-table-column prop="model" label="模型名" min-width="170" />
        <el-table-column prop="rpm" label="缺口 RPM" min-width="120" />
        <el-table-column prop="tpm" label="预估缺口 TPM" min-width="140" />
      </el-table>
      <p class="gap-summary">缺口 RPM 合计：{{ totalRpm }}　预估缺口 TPM 合计：{{ totalTpm }}</p>
      <p class="hint">仅展示本地 Mock 缺口数据；线上缺口定义与计算口径未试操作核验。</p>
    </section>
  </div>
</template>

<style scoped>
.gap-tools{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px}
.gap-summary{margin:12px 0 0;font-size:13px;color:var(--el-text-color-regular)}
.hint{color:var(--el-text-color-secondary);font-size:12px;margin:4px 0 0}
</style>
