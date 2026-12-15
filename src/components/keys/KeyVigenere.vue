<template>
  <div class="form-control">
    <label :for="inputId" class="control-label">Keyword:</label>
    <input :id="inputId" class="cipher-input" type="text" v-model.lazy.trim="keyword.value" />
    <div v-if="keyword.hasError" class="error-messages">
      <p v-for="error in keyword.errors" :key="error">{{ error }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useId } from 'vue'
import { useCipherKey, validationRules } from './mixin'

const inputId = useId()

interface VigenereCipherKey {
  keyword: string
}

interface Props {
  cipherKey: VigenereCipherKey
}

const props = withDefaults(defineProps<Props>(), {
  cipherKey: () => ({
    keyword: 'mockraven',
  }),
})

const emit = defineEmits<{
  'update:cipherKey': [cipherKey: VigenereCipherKey]
}>()

const { createPropertyComputed } = useCipherKey(props, emit, {
  keyword: [validationRules.required, validationRules.minLength(1)],
})
const keyword = createPropertyComputed('keyword')
</script>

<style scoped>
@import '@/assets/cipher-key.css';
</style>
