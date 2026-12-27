<script setup lang="ts">
import {computed} from 'vue'
import {useRoute} from 'vue-router'
import {menuPages} from '../../navigation'
import {useTheme} from '../../composables/useTheme'

defineProps<{ sideVisible: boolean }>()
const emit = defineEmits<{
  toggleSide: []
  openPreview: [kind: 'reset' | 'monitor' | 'announcements']
}>()
const route = useRoute()
const { theme } = useTheme()

const panelOpenIcon = 'M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z M8 3v18 M12 8l4 4-4 4'
const panelCloseIcon = 'M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z M8 3v18 M16 8l-4 4 4 4'
const clockIcon = 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18z M12 7v5l3 2'

// Breadcrumb keeps the prototype's "group / page" form.
const crumbs = computed(() => {
  const page = menuPages.find(p => p.path === route.path)
  return [page?.trail[0] ?? '业务', page?.title ?? String(route.meta.title ?? '')]
})
</script>

<template>
  <header class="kh-header">
    <button
      id="kh-menu-btn"
      type="button"
      :aria-label="sideVisible ? '收起主菜单' : '展开主菜单'"
      :title="sideVisible ? '收起主菜单' : '展开主菜单'"
      aria-controls="kh-side"
      :aria-expanded="sideVisible"
      @click="emit('toggleSide')"
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" class="kh-svg"><path :d="sideVisible ? panelCloseIcon : panelOpenIcon" /></svg>
    </button>
    <strong id="crumb"><span class="kh-parent">{{ crumbs[0] }}</span><span class="kh-sep">/</span><span>{{ crumbs[1] }}</span></strong>
    <div class="grow"></div>
    <span class="kh-header-links">
      <button type="button" @click="emit('openPreview', 'monitor')">客户监控</button>
      <button type="button" @click="emit('openPreview', 'announcements')">公告</button>
    </span>
    <span class="kh-clock">
      <svg aria-hidden="true" viewBox="0 0 24 24" class="kh-svg"><path :d="clockIcon" /></svg>
      北京时间（UTC+8）
    </span>
    <label class="kh-theme">外观
      <select v-model="theme" aria-label="主题">
        <option value="system">跟随系统</option>
        <option value="light">浅色</option>
        <option value="dark">深色</option>
      </select>
    </label>
    <button type="button" class="kh-reset" @click="emit('openPreview', 'reset')">重置演示</button>
    <span class="kh-profile"><span class="kh-avatar">管</span><span>超级管理员</span></span>
  </header>
</template>
