<script setup lang="ts">
import { onMounted, ref, shallowRef, type Component, type Ref } from 'vue'
import type { Node } from '@vue-flow/core'
import LabDialog from '../LabDialog.vue'
import CyberIcon from '../icons/CyberIcon.vue'

const props = defineProps<{
  isOpen: boolean
  node: Node
}>()

const emit = defineEmits<{
  close: []
  'update-node': [node: Node]
}>()

// Cast instead of ref<Node>: unwrapping vue-flow's Node type trips TS2589 on newer Vue 3.5 releases.
const localNode = ref({
  ...props.node,
  data: { ...props.node.data, cipherKey: { ...props.node.data.cipherKey } },
}) as Ref<Node>
const keyComponent = shallowRef<Component>()
const loading = ref(true)

onMounted(async () => {
  try {
    const component = await props.node.data.cipherKeyComponent?.()
    keyComponent.value = component?.default ?? component
  } catch {
    keyComponent.value = undefined
  } finally {
    loading.value = false
  }
})

const handleSave = () => {
  if (!keyComponent.value) return
  emit('update-node', localNode.value)
  handleClose()
}

const handleClose = () => {
  emit('close')
}
</script>

<template>
  <LabDialog v-if="props.isOpen" @close="handleClose" label="Edit key">
    <div class="modal-content">
      <div class="modal-header">
        <h3>Edit {{ localNode.label }} Key</h3>
        <button class="modal-close" @click="handleClose" aria-label="Close dialog">
          <CyberIcon type="close" size="20" />
        </button>
      </div>

      <div class="modal-body">
        <div v-if="keyComponent">
          <component :is="keyComponent" v-model:cipherKey="localNode.data.cipherKey" />
        </div>
        <p v-else-if="loading" role="status">Loading key editor…</p>
        <p v-else role="alert">Key editor unavailable. Close and reopen to try again.</p>
      </div>

      <div class="modal-footer">
        <button class="modal-button modal-button-cancel" @click="handleClose">Cancel</button>
        <button class="cipher-button" :disabled="!keyComponent" @click="handleSave">
          Save Changes
        </button>
      </div>
    </div>
  </LabDialog>
</template>

<style scoped>
@import '@/assets/modal.css';
</style>
