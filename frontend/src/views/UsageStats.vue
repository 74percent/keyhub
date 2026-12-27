<script setup lang="ts">
import {computed, reactive, ref} from 'vue'
import {useRoute} from 'vue-router'
import PageHeader from '../components/PageHeader.vue'
import {usageStats, statTypeOptions, type StatDimension} from '../services/usage-stats'

const route = useRoute()
const types = statTypeOptions()
const dimension = computed<StatDimension>(() => route.path === '/stats/supplier' ? 'supplier' : route.path === '/stats/member' ? 'member' : 'customer')
const pageTitle = computed(() => dimension.value === 'supplier' ? '供应商管理统计' : dimension.value === 'member' ? '供应商成员统计' : '客户统计')
const firstColumn = computed(() => dimension.value === 'supplier' ? '供应商' : dimension.value === 'member' ? '成员' : '客户')

const query = reactive({from: '', to: ''})
const applied = ref({from: '', to: ''})
const sortDesc = ref(true)
const error = ref('')
const rows = computed(() => {
  const result = usageStats(dimension.value, applied.value.from, applied.value.to)
  return [...result].sort((a, b) => sortDesc.value ? b.total - a.total : a.total - b.total)
})
function search() {
  if (query.from && query.to && query.from > query.to) { error.value = '开始时间不能晚于结束时间'; return }
  error.value = ''
  applied.value = {...query}
}
function reset() {
  query.from = ''; query.to = ''
  applied.value = {from: '', to: ''}
  error.value = ''
  sortDesc.value = true
}
function toggleSort() { sortDesc.value = !sortDesc.value }
const fmt = (value: number) => value.toFixed(2)
</script>

<template>
  <div class="work usage-stats">
    <PageHeader :title="pageTitle" />
    <section class="panel">
      <form class="stats-filters" @submit.prevent="search">
        <el-input v-model="query.from" aria-label="开始时间" placeholder="开始时间" type="date" />
        <el-input v-model="query.to" aria-label="结束时间" placeholder="结束时间" type="date" />
        <el-button type="primary" native-type="submit">查询</el-button>
        <el-button @click="reset">重置</el-button>
        <el-button :aria-pressed="sortDesc" @click="toggleSort">按 总跑量 排序</el-button>
      </form>
      <p v-if="error" role="alert">{{ error }}</p>
      <p class="count">共 {{ rows.length }} 条</p>
      <el-table :data="rows" row-key="id" empty-text="暂无数据">
        <el-table-column prop="name" :label="firstColumn" min-width="140" fixed />
        <el-table-column v-for="type in types" :key="type" :label="`${type}跑量`" min-width="120">
          <template #default="{row}">{{ fmt(row.values[type] ?? 0) }}</template>
        </el-table-column>
        <el-table-column label="总跑量" min-width="120">
          <template #default="{row}">{{ fmt(row.total) }}</template>
        </el-table-column>
      </el-table>
    </section>
  </div>
</template>

<style scoped>
.stats-filters{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;margin-bottom:10px}
.stats-filters>*{min-width:0}
.stats-filters .el-input{width:min(180px,100%)}
.count{color:var(--el-text-color-secondary);font-size:12px;margin:0 0 8px}
</style>
