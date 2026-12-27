<script setup lang="ts">
import {computed, reactive, ref} from 'vue'
import {ElMessage} from 'element-plus'
import PageHeader from '../components/PageHeader.vue'
import FormDialog from '../components/FormDialog.vue'
import BaseDialog from '../components/BaseDialog.vue'
import ViewTabs from '../components/ViewTabs.vue'
import {announcements, announcementScopes, saveAnnouncement, publishAnnouncement, deleteAnnouncement, type Announcement} from '../services/announcements'

const emptyQuery = () => ({keyword: '', status: '', scope: ''})
const query = reactive(emptyQuery())
const applied = ref(emptyQuery())
const statusOptions = ['草稿', '已发布']
const rows = computed(() => {
  const q = applied.value, term = q.keyword.trim().toLowerCase()
  return announcements.value.filter(a => {
    if (term && ![a.title, a.body].some(v => v.toLowerCase().includes(term))) return false
    if (q.status && a.status !== q.status) return false
    if (q.scope && a.scope !== q.scope) return false
    return true
  })
})
function search() { applied.value = {...query, keyword: query.keyword.trim()} }
function resetFilters() { Object.assign(query, emptyQuery()); applied.value = emptyQuery() }

const langTabs = [{key: 'zh', label: '中文'}, {key: 'en', label: 'English'}]
const langTab = ref('zh')
const dialogOpen = ref(false), error = ref(''), editingId = ref<string | null>(null)
const form = reactive({title: '', body: '', titleEn: '', bodyEn: '', scope: '全部客户', effectiveAt: '', expireAt: ''})
function openCreate() { editingId.value = null; langTab.value = 'zh'; Object.assign(form, {title: '', body: '', titleEn: '', bodyEn: '', scope: '全部客户', effectiveAt: '', expireAt: ''}); error.value = ''; dialogOpen.value = true }
function openEdit(row: Announcement) { editingId.value = row.id; langTab.value = 'zh'; Object.assign(form, {title: row.title, body: row.body, titleEn: row.titleEn ?? '', bodyEn: row.bodyEn ?? '', scope: row.scope, effectiveAt: row.effectiveAt, expireAt: row.expireAt}); error.value = ''; dialogOpen.value = true }
function submit(status: '草稿' | '已发布' = '草稿') {
  error.value = ''
  try { saveAnnouncement({...form}, editingId.value ?? undefined, status); dialogOpen.value = false; ElMessage.success(status === '已发布' ? '公告已发布到本地 Mock' : (editingId.value ? '公告草稿已保存到本地' : '公告草稿已创建（本地 Mock）')) }
  catch (err) { error.value = err instanceof Error ? err.message : '保存失败' }
}
const viewRow = ref<Announcement | null>(null)
const viewOpen = computed({get: () => viewRow.value !== null, set: value => { if (!value) viewRow.value = null }})
function publish(row: Announcement) {
  try { publishAnnouncement(row.id); ElMessage.success('公告已发布到本地 Mock') }
  catch (err) { ElMessage.warning(err instanceof Error ? err.message : '发布失败') }
}
const deleteOpen = ref(false), deleteRow = ref<Announcement | null>(null)
function openDelete(row: Announcement) { deleteRow.value = row; deleteOpen.value = true }
function confirmDelete() {
  if (deleteRow.value) deleteAnnouncement(deleteRow.value.id)
  deleteOpen.value = false; ElMessage.success('公告已在本地 Mock 删除')
}
</script>

<template>
  <div class="work announcements-page">
    <PageHeader title="公告管理" />
    <section class="panel">
      <form class="ann-filters" @submit.prevent="search">
        <el-input v-model="query.keyword" aria-label="关键字" placeholder="关键字" clearable />
        <el-select v-model="query.status" aria-label="状态" placeholder="状态" clearable><el-option v-for="s in statusOptions" :key="s" :label="s" :value="s" /></el-select>
        <el-select v-model="query.scope" aria-label="发布范围" placeholder="发布范围" clearable><el-option v-for="s in announcementScopes" :key="s" :label="s" :value="s" /></el-select>
        <div class="filter-actions"><el-button type="primary" native-type="submit">搜索</el-button><el-button @click="resetFilters">重置</el-button><el-button @click="ElMessage.success('已刷新本地 Mock 公告')">刷新</el-button></div>
      </form>
      <div class="ann-toolbar"><el-button type="primary" @click="openCreate">新建公告</el-button><span class="hint">共 {{ rows.length }} 条</span></div>
      <el-table :data="rows" row-key="id" empty-text="暂无数据">
        <el-table-column prop="id" label="ID" min-width="100" />
        <el-table-column prop="title" label="中文标题" min-width="190" />
        <el-table-column label="状态" width="100"><template #default="{row}"><el-tag :type="row.status === '已发布' ? 'success' : 'info'">{{ row.status }}</el-tag></template></el-table-column>
        <el-table-column prop="scope" label="发布范围" min-width="110" />
        <el-table-column prop="effectiveAt" label="生效时间" min-width="110" />
        <el-table-column prop="expireAt" label="失效时间" min-width="110" />
        <el-table-column prop="updatedAt" label="修改时间" min-width="150" />
        <el-table-column label="操作" min-width="230">
          <template #default="{row}">
            <el-button link type="primary" @click="viewRow = row">查看</el-button>
            <el-button link type="primary" @click="openEdit(row)">编辑</el-button>
            <el-button v-if="row.status === '草稿'" link type="primary" @click="publish(row)">发布</el-button>
            <el-button link type="danger" @click="openDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </section>

    <FormDialog v-model="dialogOpen" :title="editingId ? '编辑公告' : '新建公告'" :error="error" width="min(640px, 96vw)" @submit="submit('草稿')">
      <ViewTabs :tabs="langTabs" :model-value="langTab" @update:model-value="langTab = $event" />
      <template v-if="langTab === 'zh'">
        <el-form-item label="发布范围"><el-select v-model="form.scope" aria-label="发布范围"><el-option v-for="s in announcementScopes" :key="s" :label="s" :value="s" /></el-select></el-form-item>
        <el-form-item label="中文标题"><el-input v-model="form.title" aria-label="中文标题" maxlength="120" /></el-form-item>
        <el-form-item label="中文正文"><el-input v-model="form.body" aria-label="中文正文" type="textarea" :rows="5" /></el-form-item>
        <el-form-item label="生效时间"><el-input v-model="form.effectiveAt" aria-label="生效时间" type="date" /></el-form-item>
        <el-form-item label="失效时间"><el-input v-model="form.expireAt" aria-label="失效时间" type="date" /></el-form-item>
      </template>
      <template v-else>
        <el-form-item label="English title"><el-input v-model="form.titleEn" aria-label="英文标题" maxlength="120" /></el-form-item>
        <el-form-item label="English body"><el-input v-model="form.bodyEn" aria-label="英文正文" type="textarea" :rows="5" /></el-form-item>
      </template>
      <template #footer>
        <el-button @click="dialogOpen = false">取消</el-button>
        <el-button @click="submit('草稿')">保存草稿</el-button>
        <el-button type="primary" @click="submit('已发布')">发布</el-button>
      </template>
    </FormDialog>

    <BaseDialog v-model="viewOpen" :title="viewRow ? `公告 · ${viewRow.title}` : '公告'">
      <template v-if="viewRow">
        <p><strong>发布范围：</strong>{{ viewRow.scope }}</p>
        <p><strong>生效／失效：</strong>{{ viewRow.effectiveAt || '—' }} / {{ viewRow.expireAt || '—' }}</p>
        <p class="ann-body">{{ viewRow.body }}</p>
        <p class="hint">本地 Mock 公告内容，不代表线上公告。</p>
      </template>
    </BaseDialog>

    <FormDialog v-model="deleteOpen" title="删除公告" submit-label="确认删除" @submit="confirmDelete">
      <p>确认删除公告「{{ deleteRow?.title }}」？仅删除本地 Mock 记录。</p>
    </FormDialog>
  </div>
</template>

<style scoped>
.ann-filters{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px 12px;margin-bottom:10px}
.ann-filters>*{min-width:0}
.filter-actions{display:flex;gap:8px;align-items:center}
.ann-toolbar{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px}
.ann-body{white-space:pre-wrap;margin:12px 0}
.hint{color:var(--el-text-color-secondary);font-size:12px;margin:4px 0 0}
@media(max-width:700px){.ann-filters{grid-template-columns:minmax(0,1fr)}}
</style>
