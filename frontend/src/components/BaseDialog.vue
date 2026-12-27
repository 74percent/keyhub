<script setup lang="ts">
import {nextTick, ref, watch} from 'vue'

// Shared native <dialog> wrapper for shell dialogs, keeping prototype styling.
const props = defineProps<{ modelValue: boolean; title: string }>()
const emit = defineEmits<{ 'update:modelValue': [boolean] }>()
const el = ref<HTMLDialogElement>()

watch(() => props.modelValue, async open => {
  await nextTick()
  const dialog = el.value
  if (!dialog) return
  if (open && !dialog.open) dialog.showModal()
  else if (!open && dialog.open) dialog.close()
})

function close() {
  if (el.value?.open) el.value.close()
  emit('update:modelValue', false)
}
</script>

<template>
  <dialog ref="el" class="kh-dialog" @close="emit('update:modelValue', false)">
    <div class="dh">
      <b>{{ title }}</b>
      <div class="grow"></div>
      <button type="button" class="link" aria-label="关闭" @click="close">✕</button>
    </div>
    <div class="db"><slot /></div>
    <div class="foot">
      <slot name="footer">
        <button type="button" class="btn" @click="close">关闭</button>
      </slot>
    </div>
  </dialog>
</template>
