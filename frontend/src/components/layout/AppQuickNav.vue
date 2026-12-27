<script setup lang="ts">
import {useRoute} from 'vue-router'
import {quickPages} from '../../navigation'

const route = useRoute()
const quickIcon = 'M3 4h7v7H3z M14 4h7v7h-7z M3 15h7v6H3z M14 15h7v6h-7z'
</script>

<template>
  <div id="kh-quick">
    <span id="kh-quick-label">
      <svg aria-hidden="true" viewBox="0 0 24 24" class="kh-svg"><path :d="quickIcon" /></svg>
      快捷导航
    </span>
    <nav id="nav" aria-label="快捷导航">
      <RouterLink
        v-for="p in quickPages"
        :key="p.path"
        :to="p.path"
        class="nav"
        :aria-current="route.path === p.path ? 'page' : undefined"
      >{{ p.title }}</RouterLink>
    </nav>
  </div>
</template>
