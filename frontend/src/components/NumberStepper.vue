<script setup lang="ts">
const props = withDefaults(defineProps<{ modelValue: number; label: string; min?: number }>(), { min: 0 })
const emit = defineEmits<{ 'update:modelValue': [number] }>()
function set(value: number) { emit('update:modelValue', Number.isFinite(value) ? value : 0) }
</script>

<template>
  <span class="number-stepper">
    <button type="button" :aria-label="`减少${props.label}`" @click="set(Math.max(props.min, props.modelValue - 1))">−</button>
    <input
      type="number"
      :aria-label="props.label"
      :value="props.modelValue"
      :min="props.min"
      step="1"
      @input="set(Number(($event.target as HTMLInputElement).value))"
    />
    <button type="button" :aria-label="`增加${props.label}`" @click="set(props.modelValue + 1)">＋</button>
  </span>
</template>

<style scoped>
.number-stepper{display:inline-grid;vertical-align:top;grid-template-columns:41px 66px 41px;box-sizing:border-box;height:34px;border:1px solid var(--el-border-color);border-radius:4px;overflow:hidden}
.number-stepper button,.number-stepper input{box-sizing:border-box;margin:0;border:0;border-radius:0;width:100%;min-width:0;height:32px;text-align:center;padding:0;font:inherit;color:var(--el-text-color-regular);background:var(--el-fill-color-blank)}
.number-stepper button{cursor:pointer;background:var(--el-fill-color-light)}
.number-stepper button:hover{color:var(--el-color-primary)}
.number-stepper input::-webkit-inner-spin-button,.number-stepper input::-webkit-outer-spin-button{appearance:none}
</style>
