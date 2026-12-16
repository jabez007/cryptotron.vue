<script setup lang="ts">
import { ref, useId } from 'vue'
import { availableCiphers } from './constants'
import LabDialog from '../LabDialog.vue'
import CyberIcon from '../icons/CyberIcon.vue'

const props = defineProps<{
  isOpen: boolean
}>()

const emit = defineEmits<{
  close: []
  'add-node': [data: { label: string; type: string }]
}>()

const typeId = useId()
const labelId = useId()
const newNodeData = ref({
  label: '',
  type: 'caesar',
})

const handleAddNode = () => {
  emit('add-node', { ...newNodeData.value })
  closeModal()
}

const closeModal = () => {
  newNodeData.value = {
    label: '',
    type: 'caesar',
  }
  emit('close')
}
</script>

<template>
  <LabDialog v-if="props.isOpen" @close="closeModal" label="Add node">
    <div class="modal-content">
      <div class="modal-header">
        <h3>Add New Cipher Node</h3>
        <button class="modal-close" @click="closeModal" aria-label="Close">
          <CyberIcon type="close" size="20" />
        </button>
      </div>

      <div class="modal-body">
        <div class="form-group">
          <label class="modal-label" :for="typeId">Cipher Type:</label>
          <select
            :id="typeId"
            v-model="newNodeData.type"
            class="modal-select"
            autofocus
            aria-label="Cipher type"
          >
            <option v-for="cipher in availableCiphers" :key="cipher.type" :value="cipher.type">
              {{ cipher.label }}
            </option>
          </select>
        </div>

        <div class="form-group">
          <label class="modal-label" :for="labelId">Custom Label (optional):</label>
          <input
            :id="labelId"
            type="text"
            v-model="newNodeData.label"
            class="modal-input"
            aria-label="Custom label"
            :placeholder="`Default: ${availableCiphers.find((c) => c.type === newNodeData.type)?.label || ''}`"
          />
          <small class="modal-help">Leave empty to use the default cipher name</small>
        </div>
      </div>

      <div class="modal-footer">
        <button class="modal-button modal-button-cancel" @click="closeModal">Cancel</button>
        <button class="cipher-button" @click="handleAddNode">Add Node</button>
      </div>
    </div>
  </LabDialog>
</template>

<style scoped>
@import '@/assets/modal.css';
</style>
