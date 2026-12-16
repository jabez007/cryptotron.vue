<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, type Ref } from 'vue'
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
const keyComponent = shallowRef(null)

const hasKeyComponent = computed(() => keyComponent.value !== null)

onMounted(async () => {
  // Load the cipher key component if it exists
  if (props.node.data?.cipherKeyComponent) {
    try {
      const component = await props.node.data.cipherKeyComponent()
      keyComponent.value = component.default || component
    } catch (error) {
      console.error('Failed to load cipher key component:', error)
      keyComponent.value = null
    }
  }
})

const handleSave = () => {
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
        <!-- Use the cipher's dedicated key component if available -->
        <div v-if="hasKeyComponent">
          <component :is="keyComponent" v-model:cipherKey="localNode.data.cipherKey" />
        </div>

        <!-- Fallback for nodes without key components -->
        <div v-else>
          <label class="modal-label">Cipher Key:</label>
          <textarea
            v-model="localNode.data.cipherKey"
            class="modal-textarea"
            placeholder="Enter cipher key configuration"
          ></textarea>
          <small class="modal-help">This cipher doesn't have a dedicated key editor</small>
        </div>
      </div>

      <div class="modal-footer">
        <button class="modal-button modal-button-cancel" @click="handleClose">Cancel</button>
        <button class="cipher-button" @click="handleSave">Save Changes</button>
      </div>
    </div>
  </LabDialog>
</template>

<style scoped>
@import '@/assets/modal.css';
</style>
