<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref, watch} from 'vue'
import {useRoute} from 'vue-router'
import AppHeader from './components/layout/AppHeader.vue'
import AppQuickNav from './components/layout/AppQuickNav.vue'
import AppSidebar from './components/layout/AppSidebar.vue'
import BaseDialog from './components/BaseDialog.vue'
import {useMediaQuery} from './composables/useMediaQuery'
import {useTheme} from './composables/useTheme'
import {assignments, customers} from './services/key-allocation'

// Install the theme listeners once; the header selector shares this state.
useTheme()

const route = useRoute()
watch(() => route.meta.title, title => {
  document.title = `${title ?? ''} · KeyHub`
}, {immediate: true})

// Desktop starts with the sidebar expanded; narrow screens open it on demand.
const isMobile = useMediaQuery('(max-width: 700px)')
const desktopOpen = ref(true)
const mobileOpen = ref(false)
const sidebarEl = ref<InstanceType<typeof AppSidebar>>()
const sideVisible = computed(() => (isMobile.value ? mobileOpen.value : desktopOpen.value))

function toggleSide() {
  if (isMobile.value) {
    mobileOpen.value = !mobileOpen.value
    if (mobileOpen.value) sidebarEl.value?.focusSearch()
  } else {
    desktopOpen.value = !desktopOpen.value
    if (desktopOpen.value) sidebarEl.value?.focusSearch()
  }
}
function onNavigate() {
  if (isMobile.value) mobileOpen.value = false
}

// Shell dialogs (reset demo, local previews).
type Modal = null | 'reset' | 'monitor' | 'announcements'
const modal = ref<Modal>(null)
const resetError = ref('')
const dialogOpen = computed({
  get: () => modal.value !== null,
  set: open => { if (!open) modal.value = null },
})
const dialogTitle = computed(() => modal.value === 'reset'
  ? '重置演示数据'
  : modal.value === 'monitor' ? '客户监控 · 本地预览' : '公告 · 本地预览')
const monitorRows = computed(() => customers.map(c => ({
  name: c.name,
  pending: assignments.value.filter(a => a.customerId === c.id && a.status === '待交付').length,
})))

function openModal(kind: Exclude<Modal, null>) {
  resetError.value = ''
  modal.value = kind
}
function closeModal() {
  modal.value = null
}
function resetDemo() {
  try {
    // Clear every Vue-stage mock record (including the new domain stores); keep the theme preference.
    const keys: string[] = []
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index)
      if (key && key.startsWith('keyhub.vue.') && key !== 'keyhub.vue.theme.v1') keys.push(key)
    }
    for (const key of keys) localStorage.removeItem(key)
  } catch {
    resetError.value = '浏览器未允许清除本地记录，请检查存储权限后重试。'
    return
  }
  closeModal()
  window.location.reload()
}
function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && modal.value === null && sideVisible.value) {
    if (isMobile.value) mobileOpen.value = false
    else desktopOpen.value = false
  }
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <div class="kh-layout" :class="{ 'side-open': sideVisible }">
    <AppSidebar v-show="sideVisible" ref="sidebarEl" @navigate="onNavigate" />
    <AppHeader :side-visible="sideVisible" @toggle-side="toggleSide" @open-preview="openModal" />
    <AppQuickNav />
    <main id="app"><RouterView /></main>

    <BaseDialog v-model="dialogOpen" :title="dialogTitle">
      <template v-if="modal === 'reset'">
        <p>恢复 Vue 本地 Mock 的初始数据，清除新增的用户、角色授权和库存分配记录；外观设置保持不变。</p>
        <p v-if="resetError" role="alert">{{ resetError }}</p>
      </template>
      <template v-else-if="modal === 'monitor'">
        <p class="info">仅显示本地 Mock 分配记录，不代表远端渠道状态。</p>
        <table>
          <thead><tr><th>客户</th><th>待交付分配</th></tr></thead>
          <tbody>
            <tr v-for="row in monitorRows" :key="row.name"><td>{{ row.name }}</td><td>{{ row.pending }}</td></tr>
          </tbody>
        </table>
      </template>
      <template v-else>
        <p class="info">暂无演示公告</p>
      </template>
      <template #footer>
        <template v-if="modal === 'reset'">
          <button type="button" class="btn" @click="closeModal">取消</button>
          <button type="button" class="btn primary" @click="resetDemo">确认重置</button>
        </template>
        <button v-else type="button" class="btn" @click="closeModal">关闭</button>
      </template>
    </BaseDialog>
  </div>
</template>
