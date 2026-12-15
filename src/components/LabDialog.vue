<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref } from 'vue'

defineProps<{ label: string }>()
defineEmits<{ close: [] }>()
const dialog = ref<HTMLDialogElement>()
onMounted(() => dialog.value?.showModal())
onBeforeUnmount(() => dialog.value?.close())
</script>
<template>
  <dialog
    ref="dialog"
    :aria-label="label"
    @cancel.prevent="$emit('close')"
    @click.self="$emit('close')"
  >
    <slot />
  </dialog>
</template>
<style scoped>
dialog {
  margin: auto;
  border: 0;
  background: transparent;
  padding: 0;
  width: min(92vw, 400px);
  color: inherit;
}
dialog::backdrop {
  background: #02040cbb;
  backdrop-filter: blur(5px);
}
</style>
