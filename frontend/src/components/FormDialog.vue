<script setup lang="ts">
withDefaults(defineProps<{
  modelValue: boolean
  title: string
  error?: string
  submitLabel?: string
  cancelLabel?: string
  width?: string
  confirmDisabled?: boolean
}>(), {
  error: '',
  submitLabel: '保存',
  cancelLabel: '取消',
  width: 'min(480px, 94vw)',
  confirmDisabled: false,
})
const emit = defineEmits<{ 'update:modelValue': [boolean]; submit: [] }>()
</script>

<template>
  <el-dialog
    :model-value="modelValue"
    :title="title"
    :width="width"
    destroy-on-close
    @update:model-value="emit('update:modelValue', $event)"
  >
    <el-form label-position="top" @submit.prevent="emit('submit')">
      <slot />
      <p v-if="error" role="alert">{{ error }}</p>
    </el-form>
    <template #footer>
      <slot name="footer">
        <el-button @click="emit('update:modelValue', false)">{{ cancelLabel }}</el-button>
        <el-button type="primary" :disabled="confirmDisabled" @click="emit('submit')">{{ submitLabel }}</el-button>
      </slot>
    </template>
  </el-dialog>
</template>
