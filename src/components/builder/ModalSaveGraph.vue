<template>
  <LabDialog v-if="props.isOpen" @close="closeModal" label="Save cipher">
    <div class="modal-content">
      <div class="modal-header">
        <h3>Save Cipher</h3>
        <button class="modal-close" aria-label="Close" @click="closeModal">
          <CyberIcon type="close" size="20" />
        </button>
      </div>

      <div class="modal-body">
        <div class="form-group">
          <label :for="nameId">Cipher Name:</label>
          <input
            :id="nameId"
            v-model="cipherName"
            type="text"
            class="modal-input"
            aria-label="Cipher name"
            placeholder="Enter cipher name..."
            @keyup.enter="handleSaveGraph"
            autofocus
          />
        </div>
      </div>

      <div class="modal-footer">
        <button class="modal-button modal-button-cancel" @click="closeModal">Cancel</button>
        <button class="cipher-button" @click="handleSaveGraph">Save</button>
      </div>
    </div>
  </LabDialog>
</template>

<script setup lang="ts">
import { ref, useId } from 'vue'
import LabDialog from '../LabDialog.vue'
import CyberIcon from '../icons/CyberIcon.vue'

interface Props {
  isOpen: boolean
}

interface Emits {
  (e: 'close'): void
  (e: 'save-graph', name: string): void
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()

const nameId = useId()
const cipherName = ref('')
const handleSaveGraph = () => {
  if (!cipherName.value.trim()) {
    alert('Please enter a name for your cipher')
    return
  }

  emit('save-graph', cipherName.value.trim())
  closeModal()
}

const closeModal = () => {
  cipherName.value = ''
  emit('close')
}
</script>

<style scoped>
@import '@/assets/modal.css';
</style>
