<script setup lang="ts">
defineProps<{ title: string; description?: string }>()
</script>

<template>
  <div class="heading page-heading">
    <div class="page-heading-text">
      <h1>{{ title }}</h1>
      <p v-if="description" class="page-description">{{ description }}</p>
      <slot />
    </div>
    <div class="page-actions"><slot name="actions" /></div>
  </div>
</template>
