<script setup lang="ts">
import {ref} from 'vue'
import PageHeader from '../components/PageHeader.vue'
import PermissionTree from '../components/PermissionTree.vue'

const version = ref(0)
</script>

<template>
  <div class="work">
    <PageHeader title="菜单管理">
      <template #actions><el-button @click="version++">刷新菜单</el-button></template>
    </PageHeader>
    <PermissionTree :key="version" />
  </div>
</template>
