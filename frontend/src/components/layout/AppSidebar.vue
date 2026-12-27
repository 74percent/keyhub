<script setup lang="ts">
import {computed, nextTick, ref} from 'vue'
import {useRoute} from 'vue-router'
import {menuGroups, menuPages, type MenuPage} from '../../navigation'

const emit = defineEmits<{ navigate: [] }>()
const route = useRoute()
const query = ref('')
const folded = ref(new Set<string>())
const listEl = ref<HTMLElement>()
const searchEl = ref<HTMLInputElement>()

// Section icons carried over from the prototype.
const sectionIcons = [
  'M3 5h18v14H3z M7 10h10 M7 14h6',
  'M4 20V7l8-4 8 4v13z M9 11h6 M9 15h6',
  'M4 4v16h17 M8 16v-4 M13 16V8 M18 16v-6',
  'M4 7h16 M4 17h16 M9 4v6 M15 14v6',
]

interface DisplayBranch { key: string; title: string; named: boolean; pages: MenuPage[] }
const visibleGroups = computed(() => {
  const q = query.value.trim().toLowerCase()
  return menuGroups
    .map((g, icon) => ({
      title: g.title,
      icon,
      branches: g.branches
        .map((b, bi) => {
          const title = b.title
          const pages = b.pages.filter(p => !q || `${p.title} ${title}`.toLowerCase().includes(q))
          return { key: `${g.title}/${title || '#' + bi}`, title, named: !!title, pages }
        })
        .filter(b => b.pages.length),
    }))
    .filter(g => g.branches.length)
})
const namedBranches = menuGroups.flatMap(g => g.branches.filter(b => b.title).map(b => `${g.title}/${b.title}`))
const hasOpenBranch = computed(() => namedBranches.some(key => !folded.value.has(key)))

function isBranchOpen(b: DisplayBranch) {
  if (query.value.trim()) return true
  return !folded.value.has(b.key)
}
function toggleBranch(key: string) {
  if (query.value.trim()) return
  const next = new Set(folded.value)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  folded.value = next
}
function showAll() {
  query.value = ''
  folded.value = new Set()
  nextTick(() => { if (listEl.value) listEl.value.scrollTop = 0 })
}
function toggleAll() {
  query.value = ''
  folded.value = hasOpenBranch.value ? new Set(namedBranches) : new Set()
}
function focusSearch() {
  searchEl.value?.focus()
}
defineExpose({ focusSearch })
</script>

<template>
  <aside id="kh-side" aria-label="主菜单">
    <div class="refside-heading"><b>业务导航</b><small class="refside-count">{{ menuPages.length }}</small></div>
    <input id="kh-side-search" ref="searchEl" v-model="query" type="search" placeholder="搜索菜单" aria-label="搜索菜单" />
    <div class="refside-tools">
      <button type="button" @click="showAll">全部菜单</button>
      <button type="button" @click="toggleAll">{{ hasOpenBranch ? '收起分组' : '展开分组' }}</button>
    </div>
    <nav ref="listEl" class="refside-scroll" aria-label="主菜单分组">
      <section v-for="g in visibleGroups" :key="g.title" class="refside-section">
        <h4 class="refside-section-title">{{ g.title }}</h4>
        <template v-for="b in g.branches" :key="b.key">
          <template v-if="!b.named">
            <RouterLink
              v-for="p in b.pages"
              :key="p.path"
              :to="p.path"
              class="refside-item"
              :aria-current="route.path === p.path ? 'page' : undefined"
              @click="emit('navigate')"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path :d="sectionIcons[g.icon]" /></svg>
              <span>{{ p.title }}</span>
            </RouterLink>
          </template>
          <div v-else class="refside-group">
            <button type="button" class="refside-item parent" :aria-expanded="isBranchOpen(b)" @click="toggleBranch(b.key)">
              <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path :d="sectionIcons[g.icon]" /></svg>
              <span>{{ b.title }}</span>
              <span class="refside-arrow">⌄</span>
            </button>
            <div v-if="isBranchOpen(b)" class="refside-children">
              <RouterLink
                v-for="p in b.pages"
                :key="p.path"
                :to="p.path"
                class="refside-item child"
                :aria-current="route.path === p.path ? 'page' : undefined"
                @click="emit('navigate')"
              >
                <span class="refside-dot"></span>
                <span>{{ p.title }}</span>
              </RouterLink>
            </div>
          </div>
        </template>
      </section>
    </nav>
  </aside>
</template>
