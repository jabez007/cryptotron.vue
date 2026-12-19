<template>
  <div
    ref="root"
    class="cipher-content"
    tabindex="-1"
    @keydown="handleKeydown"
    @focusin="syncMode($event.target)"
    @focusout="syncMode($event.relatedTarget)"
    :data-vim-mode="isKeyMode ? 'key' : isInsertMode ? 'insert' : 'normal'"
  >
    <h1 class="page-title">{{ title }}</h1>
    <div class="cipher-container">
      <nav class="tab-navigation" aria-label="Cipher section">
        <button
          v-for="(tab, i) in tabs"
          :key="tab"
          :aria-pressed="cipherActiveTab === tab"
          class="tab-button"
          @click="switchTab(tab)"
        >
          <kbd>{{ i + 1 }}</kbd> {{ tab }}
        </button>
      </nav>
      <div class="tab-content">
        <div
          ref="theoryPanel"
          class="tab-panel"
          :class="{ active: cipherActiveTab === 'theory' }"
          :inert="cipherActiveTab !== 'theory' || undefined"
          v-show="cipherActiveTab === 'theory'"
        >
          <ScanLine />
          <div class="cipher-theory cyber-panel animated-border">
            <h2 class="section-title">Theory & History</h2>
            <div class="theory-content">
              <slot name="theory"></slot>
            </div>
          </div>
        </div>

        <div
          ref="encryptPanel"
          class="tab-panel"
          :class="{ active: cipherActiveTab === 'encrypt' }"
          :inert="cipherActiveTab !== 'encrypt' || undefined"
          v-show="cipherActiveTab === 'encrypt'"
        >
          <section class="workspace">
            <details class="pane configuration" open>
              <summary>Key</summary>
              <slot name="cipherKey" panel="encrypt"></slot>
            </details>
            <div class="readout">
              <div class="pane">
                <label
                  ><span class="control-label">Input · {{ encryptInput.length }} chars</span>
                  <textarea
                    ref="encryptInputField"
                    v-model="encryptInput"
                    placeholder="Enter text to encrypt..."
                    class="cipher-textarea"
                  ></textarea>
                </label>
                <div class="button-group">
                  <button @click="encrypt" class="cipher-button primary">Encrypt</button>
                  <button @click="clearEncrypt" class="cipher-button secondary">Clear</button>
                </div>

                <CipherFeedback
                  :text="
                    failedYank === 'encrypt' ? 'copy failed' : encryptError || props.encryptFeedback
                  "
                  :type="
                    failedYank === 'encrypt' || encryptError ? 'error' : props.encryptFeedbackType
                  "
                />
              </div>
              <div class="pane result" tabindex="-1" aria-label="Result">
                <slot name="encryptOutput" :text="encryptOutput" :label="'Output'">
                  <CipherOutput label="Output" :text="encryptOutput" />
                </slot>
              </div>
            </div>
          </section>
        </div>

        <div
          ref="decryptPanel"
          class="tab-panel"
          :class="{ active: cipherActiveTab === 'decrypt' }"
          :inert="cipherActiveTab !== 'decrypt' || undefined"
          v-show="cipherActiveTab === 'decrypt'"
        >
          <section class="workspace">
            <details v-if="showCipherKeyOnDecrypt" class="pane configuration" open>
              <summary>Key</summary>
              <slot name="cipherKey" panel="decrypt"></slot>
            </details>
            <div class="readout">
              <div class="pane">
                <label
                  ><span class="control-label">Input · {{ decryptInput.length }} chars</span>
                  <textarea
                    ref="decryptInputField"
                    v-model="decryptInput"
                    placeholder="Enter text to decrypt..."
                    class="cipher-textarea"
                  ></textarea>
                </label>
                <div class="button-group">
                  <button @click="decrypt" class="cipher-button primary">Decrypt</button>
                  <button @click="clearDecrypt" class="cipher-button secondary">Clear</button>
                  <button
                    v-if="crackAlgorithm"
                    @click="crack"
                    class="cipher-button crack"
                    :disabled="isCracking || !decryptInput"
                  >
                    <span v-if="isCracking" class="glitch-text" data-text="Cracking...">
                      <CyberIcon type="crack" size="18" class="button-icon pulse" />
                      Cracking...
                    </span>
                    <span v-else class="button-content">
                      <CyberIcon type="crack" size="18" class="button-icon" />
                      Crack
                    </span>
                  </button>
                </div>

                <CipherFeedback
                  :text="
                    failedYank === 'decrypt' ? 'copy failed' : decryptError || props.decryptFeedback
                  "
                  :type="
                    failedYank === 'decrypt' || decryptError ? 'error' : props.decryptFeedbackType
                  "
                />
              </div>
              <div class="pane result" tabindex="-1" aria-label="Result">
                <span v-if="recovered" role="status" class="recovered"
                  >Candidate key recovered</span
                >
                <slot name="decryptOutput" :text="decryptOutput" :label="'Output'">
                  <CipherOutput label="Output" :text="decryptOutput" />
                </slot>
              </div>
            </div>
          </section>
        </div>
      </div>
      <CipherTransformation
        v-if="
          visual &&
          cipher &&
          cipherActiveTab !== 'theory' &&
          (cipherActiveTab === 'encrypt'
            ? encryptOutput || (cipher === 'caesar' && encryptInput)
            : decryptOutput)
        "
        ref="diagram"
        :type="cipher"
        :config="cipherKey"
        :reverse="cipherActiveTab === 'decrypt'"
        :plain="cipherActiveTab === 'encrypt' ? encryptInput : decryptOutput"
        :encoded="cipherActiveTab === 'encrypt' ? encryptOutput : decryptInput"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { provide, watchEffect, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import type { PropType } from 'vue'
import { copyText } from '@/utils/clipboard'
import CipherOutput from './CipherOutput.vue'
import CipherFeedback from './CipherFeedback.vue'
import ScanLine from './ScanLine.vue'
import CyberIcon from './icons/CyberIcon.vue'

import CipherTransformation from './CipherTransformation.vue'
import { registerKeyEditor, type SetKey } from './keys/mixin'
import { useSession, technique } from '@/workspace'
const session = useSession()
const cipher = session && technique(session.id)
const special: Record<string, string> = {
  bacon: 'm Format   g Cover',
  acrostic: 'm Position   g Generate',
  'emoji-smuggling': 'm Encoding   r Reveal',
}
const diagram = ref<InstanceType<typeof CipherTransformation>>()
const visual =
  cipher && ['caesar', 'affine', 'rail-fence', 'vigenere', 'polybius', 'playfair'].includes(cipher)
const tabs = ['theory', 'encrypt', 'decrypt']
const props = defineProps({
  title: {
    type: String,
    required: true,
  },
  encryptAlgorithm: {
    type: Function,
    required: true,
  },
  decryptAlgorithm: {
    type: Function,
    required: true,
  },
  cipherKey: {
    type: Object,
    required: true,
  },
  crackAlgorithm: {
    type: Function,
    required: false,
  },
  encryptOutputOverride: {
    type: Function as PropType<(() => string) | undefined>,
    required: false,
  },
  normalModeKeyHandler: {
    type: Function as PropType<((key: string, activeTab: string) => boolean) | undefined>,
    required: false,
  },
  showCipherKeyOnDecrypt: {
    type: Boolean,
    required: false,
    default: true,
  },
  onEncryptInputChange: {
    type: Function as PropType<((value: string) => void) | undefined>,
    required: false,
  },
  onEncryptClear: {
    type: Function as PropType<(() => void) | undefined>,
    required: false,
  },
  onDecryptClear: {
    type: Function as PropType<(() => void) | undefined>,
    required: false,
  },
  encryptFeedback: {
    type: String,
    default: '',
  },
  encryptFeedbackType: {
    type: String as PropType<'error' | 'warning' | 'info'>,
    default: 'error',
  },
  decryptFeedback: {
    type: String,
    default: '',
  },
  decryptFeedbackType: {
    type: String as PropType<'error' | 'warning' | 'info'>,
    default: 'error',
  },
})

const emit = defineEmits<{
  'update:cipherKey': [key: object]
}>()

const cipherActiveTab = ref(session?.draft.tab ?? 'theory')
const root = ref<HTMLElement | null>(null)
const theoryPanel = ref<HTMLElement | null>(null)
const encryptPanel = ref<HTMLElement | null>(null)
const decryptPanel = ref<HTMLElement | null>(null)
const encryptInputField = ref<HTMLTextAreaElement | null>(null)
const decryptInputField = ref<HTMLTextAreaElement | null>(null)

const getPanel = (tabId: string) => {
  if (tabId === 'theory') return theoryPanel.value
  if (tabId === 'encrypt') return encryptPanel.value
  if (tabId === 'decrypt') return decryptPanel.value
  return null
}

const switchTab = (tab: string) => {
  if (
    tab !== cipherActiveTab.value &&
    getPanel(cipherActiveTab.value)?.contains(document.activeElement)
  )
    root.value?.focus({ preventScroll: true })
  cipherActiveTab.value = tab
}

const syncMode = (target: EventTarget | null) => {
  isInsertMode.value =
    target instanceof HTMLElement &&
    !!root.value?.contains(target) &&
    target.matches('input,textarea,select,[contenteditable=true]') &&
    !target.closest('.visual')
  isKeyMode.value =
    isInsertMode.value && target !== encryptInputField.value && target !== decryptInputField.value
}

const isInsertMode = ref(false)
const isKeyMode = ref(false)

const handleKeydown = (e: KeyboardEvent) => {
  if (e.defaultPrevented) return

  // Ignore shortcuts if any modifier key is pressed
  if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return

  if (!(e.target instanceof HTMLElement)) return
  const target = e.target
  const isInput =
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable

  // Handle Escape to leave insert mode
  if (e.key === 'Escape') {
    if (isInput) {
      target.blur()
      // Return focus to the root so shortcuts continue to work
      nextTick(() => {
        root.value?.focus()
      })
    }
    isInsertMode.value = false
    isKeyMode.value = false
    return
  }

  if (isInput) return
  const key = e.key.toLowerCase()
  if (actions[key]) {
    e.preventDefault()
    actions[key]()
  } else if (props.normalModeKeyHandler?.(key, cipherActiveTab.value)) e.preventDefault()
}

function edit(key: boolean) {
  if (cipherActiveTab.value === 'theory') switchTab('encrypt')
  nextTick(() => {
    const panel = getPanel(cipherActiveTab.value)
    if (key) {
      const config = panel?.querySelector('details')
      if (config) config.open = true
      config?.querySelector<HTMLElement>('input, select, textarea')?.focus()
    } else
      (cipherActiveTab.value === 'encrypt' ? encryptInputField : decryptInputField).value?.focus()
  })
}

function focusRegion(region = '') {
  if (!['input', 'key', 'result'].includes(region)) throw Error('Choose input, key or result')
  if (cipherActiveTab.value === 'theory') switchTab('encrypt')
  const panel = getPanel(cipherActiveTab.value)
  const selector =
    region === 'key' ? 'summary' : region === 'input' ? '.cipher-textarea' : '.result'
  const target = panel?.querySelector<HTMLElement>(selector)
  if (!target) throw Error('This tab has no key controls')
  const output = region === 'result' ? target.querySelector<HTMLElement>('.output-area') : null
  nextTick(() => (output ?? target).focus())
}

onMounted(() => {
  if (encryptInput.value) props.onEncryptInputChange?.(encryptInput.value)
  if (session?.draft.key) emit('update:cipherKey', { ...props.cipherKey, ...session.draft.key })
})

onUnmounted(cancelCrack)

const encryptInput = ref(session?.draft.encrypt ?? '')
const encryptOutput = ref('')
const encryptError = ref('')

const encrypt = () => {
  if (encryptPanel.value?.querySelector('.error-messages')) {
    encryptError.value = 'Correct the key first.'
    encryptOutput.value = ''
    return
  }
  if (!encryptInput.value) {
    encryptError.value = 'Enter a message first.'
    return
  }
  encryptError.value = ''
  try {
    const transformer = props.encryptAlgorithm()
    encryptOutput.value = transformer(encryptInput.value)
  } catch (err) {
    console.error(err)
    encryptError.value = 'encryption failed'
    encryptOutput.value = ''
  }
}

const clearEncrypt = () => {
  encryptInput.value = ''
  encryptOutput.value = ''
  encryptError.value = ''
  props.onEncryptClear?.()
}

const decryptInput = ref(session?.draft.decrypt ?? '')
const decryptOutput = ref('')
const decryptError = ref('')

watch(encryptInput, (value) => {
  encryptOutput.value = ''
  encryptError.value = ''
  props.onEncryptInputChange?.(value)
})

watch(
  decryptInput,
  () => {
    cancelCrack()
    recovered.value = false
    decryptOutput.value = ''
    decryptError.value = ''
  },
  { flush: 'sync' },
)

watch(
  () => props.cipherKey,
  () => {
    encryptOutput.value = ''
    decryptOutput.value = ''
    recovered.value = false
    encryptError.value = ''
    decryptError.value = ''
  },
  { deep: true },
)

const decrypt = () => {
  cancelCrack()
  recovered.value = false
  if (decryptPanel.value?.querySelector('.error-messages')) {
    decryptError.value = 'Correct the key first.'
    decryptOutput.value = ''
    return
  }
  if (!decryptInput.value) {
    decryptError.value = 'Enter a message first.'
    return
  }
  decryptError.value = ''
  try {
    const transformer = props.decryptAlgorithm()
    decryptOutput.value = transformer(decryptInput.value)
  } catch (err) {
    console.error(err)
    decryptError.value = 'decryption failed'
    decryptOutput.value = ''
  }
}

const clearDecrypt = () => {
  decryptInput.value = ''
  decryptOutput.value = ''
  decryptError.value = ''
  props.onDecryptClear?.()
}

const isCracking = ref(false)
const recovered = ref(false)
const showYankedTooltip = ref(false)
let crackTimer: ReturnType<typeof setTimeout> | null = null

const failedYank = ref<string>()
let yankTimer: ReturnType<typeof setTimeout>
onUnmounted(() => clearTimeout(yankTimer))

const yankOutput = async () => {
  if (cipherActiveTab.value === 'theory') return
  const tab = cipherActiveTab.value
  const output =
    tab === 'encrypt'
      ? (props.encryptOutputOverride?.() ?? encryptOutput.value)
      : decryptOutput.value
  if (!output) return

  const copied = await copyText(output)
  clearTimeout(yankTimer)
  showYankedTooltip.value = copied
  failedYank.value = copied ? undefined : tab
  yankTimer = setTimeout(() => {
    showYankedTooltip.value = false
    failedYank.value = undefined
  }, 2000)
}

function cancelCrack() {
  if (crackTimer !== null) clearTimeout(crackTimer)
  crackTimer = null
  isCracking.value = false
}

const crack = () => {
  if (!props.crackAlgorithm || !decryptInput.value || isCracking.value) return

  const ciphertext = decryptInput.value
  isCracking.value = true
  decryptError.value = ''

  // Crack algorithms in the library are synchronous but might be heavy.
  // We yield to the event loop to allow the "Cracking..." UI to paint.
  const attempt = setTimeout(async () => {
    try {
      const result = props.crackAlgorithm!(ciphertext)
      if (crackTimer !== attempt) return
      if (!result?.key) {
        decryptError.value = 'no key found'
        return
      }
      if (typeof result.key !== 'object' || !Object.keys(result.key).length) {
        decryptError.value = 'invalid key recovered'
        return
      }
      emit('update:cipherKey', result.key)
      // The key watcher clears old results before this attempt can publish its plaintext.
      await nextTick()
      if (crackTimer !== attempt) return
      decryptOutput.value = result.plaintext
      recovered.value = true
    } catch (err) {
      console.error(err)
      decryptError.value = 'cracking failed'
    } finally {
      if (crackTimer === attempt) cancelCrack()
    }
  }, 0)
  crackTimer = attempt
}
const actions: Record<string, () => void> = {
  '1': () => switchTab('theory'),
  '2': () => switchTab('encrypt'),
  '3': () => switchTab('decrypt'),
  i: () => edit(false),
  k: () => edit(true),
  o: () => focusRegion('result'),
  e: () => {
    switchTab('encrypt')
    encrypt()
  },
  d: () => {
    switchTab('decrypt')
    decrypt()
  },
  c: () => {
    if (props.crackAlgorithm) {
      switchTab('decrypt')
      crack()
    }
  },
  x: () => {
    if (cipherActiveTab.value === 'encrypt') clearEncrypt()
    else if (cipherActiveTab.value === 'decrypt') clearDecrypt()
  },
  y: yankOutput,
  n: () => diagram.value?.step(1),
  p: () => diagram.value?.step(-1),
}
let setKey: SetKey | undefined
provide(registerKeyEditor, (handler) => {
  setKey = handler
})
function assignKey(arg = '') {
  if (!setKey) throw Error('Choose a key field in the editor')
  const separator = arg.indexOf('=')
  if (separator < 1) throw Error('Use :set name=value')
  setKey(arg.slice(0, separator), arg.slice(separator + 1))
  if (cipherActiveTab.value === 'theory') switchTab('encrypt')
}
if (session) {
  const defaultKey = { ...props.cipherKey }
  session.run = (action, arg) => {
    if (action === 'focus') return focusRegion(arg)
    if (action === 'set') return assignKey(arg)
    if (action === 'crack' && !props.crackAlgorithm)
      throw Error('This technique does not support cracking.')
    const shortcut: Record<string, string> = {
      encrypt: 'e',
      decrypt: 'd',
      crack: 'c',
      clear: 'x',
      yank: 'y',
    }
    actions[shortcut[action] ?? action]?.()
  }
  watchEffect(() => {
    session.mode = showYankedTooltip.value
      ? 'Yanked'
      : isKeyMode.value
        ? 'Key'
        : isInsertMode.value
          ? 'Insert'
          : 'Normal'
    session.hints = isInsertMode.value
      ? 'Esc  Normal'
      : cipherActiveTab.value === 'theory'
        ? '2 Encrypt   3 Decrypt   i Input   k Key   o Output'
        : [
            'i Input',
            cipherActiveTab.value === 'encrypt' || props.showCipherKeyOnDecrypt ? 'k Key' : '',
            cipherActiveTab.value === 'encrypt' ? 'e Encrypt' : 'd Decrypt',
            cipherActiveTab.value === 'decrypt' && props.crackAlgorithm ? 'c Crack' : '',
            'o Output',
            'x Clear',
            'y Yank',
            cipher && cipherActiveTab.value === 'encrypt' ? special[cipher] : '',
            diagram.value ? 'n/p Step' : '',
          ]
            .filter(Boolean)
            .join('   ')
  })
  watch(
    [cipherActiveTab, encryptInput, decryptInput, () => props.cipherKey],
    () => {
      const keyChanged = Object.keys(defaultKey).some(
        (name) => props.cipherKey[name] !== defaultKey[name],
      )
      session.draft = {
        tab: cipherActiveTab.value,
        encrypt: encryptInput.value,
        decrypt: decryptInput.value,
        key: keyChanged || encryptInput.value || decryptInput.value ? props.cipherKey : undefined,
      }
    },
    { deep: true },
  )
}
</script>

<style scoped>
@import '@/assets/cipher-card.css';

/* Slotted Style Overrides */
:slotted(.theory-content h3) {
  color: var(--cryptotron-neon-green);
  font-family: 'Orbitron', monospace;
  margin: 1.5rem 0 1rem 0;
  font-size: 1.2rem;
}

:slotted(.theory-content p) {
  margin-bottom: 1rem;
}

:slotted(.control-label) {
  display: block;
  color: var(--cryptotron-neon-green);
  font-weight: 700;
  margin-bottom: 0.5rem;
  text-transform: uppercase;
  letter-spacing: 1px;
  font-size: 0.9rem;
}

:slotted(.cipher-example) {
  background: rgba(0, 255, 255, 0.05);
  border: 1px solid rgba(0, 255, 255, 0.2);
  border-radius: 8px;
  padding: 1rem;
  margin: 1rem 0;
  font-family: 'Space Mono', monospace;
  font-size: 0.9rem;
}

:slotted(ul) {
  margin: 1rem 0;
  padding-left: 1.5rem;
  display: grid;
  gap: 0.5rem;
}

:slotted(li) {
  line-height: 1.6;
}

.cipher-content {
  outline: none;
  min-width: 0;
}
.page-title {
  font: 700 clamp(1.15rem, 3cqw, 1.8rem) var(--brand);
  color: var(--cryptotron-text-primary);
  margin: 0 0 1rem;
}
.tab-navigation {
  display: flex;
  border-bottom: 1px solid var(--line);
  margin-bottom: 1rem;
}
.tab-button {
  cursor: pointer;
  color: var(--text-secondary);
  background: none;
  border: none;
  border-bottom: 2px solid transparent;
  font: inherit;
  text-transform: capitalize;
  padding: 0.65rem 1.4rem;
}
.tab-button[aria-pressed='true'] {
  background: var(--panel);
  color: var(--cryptotron-neon-cyan);
  border-color: currentColor;
}
.tab-button kbd {
  color: var(--cryptotron-neon-magenta);
}
.tab-panel.active {
  animation: power-on 0.14s ease-out;
}
@keyframes power-on {
  from {
    opacity: 0.65;
    transform: translateY(3px);
  }
}
.workspace {
  display: grid;
  gap: 1rem;
  grid-template-columns: 100%;
}
.configuration {
  padding: 0.7rem 1rem;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: 1rem;
}
.configuration summary {
  color: var(--cryptotron-neon-cyan);
  cursor: pointer;
  font-weight: bold;
}
.configuration > :deep(.form-control) {
  flex-flow: row wrap;
  align-items: center;
  gap: 0.65rem;
}
.configuration > :deep(.form-control .cipher-input) {
  width: auto;
  min-width: 0;
  flex: 1 1 10rem;
}
.configuration > :deep(.control-group) {
  display: grid;
  gap: 0.75rem;
  margin-bottom: 0;
}
.configuration :deep(.control-label) {
  margin-bottom: 0;
}
.cipher-theory {
  max-width: 80ch;
  min-width: 0;
  margin: auto;
}
.cipher-theory :deep(p) {
  overflow-wrap: anywhere;
}
.cipher-theory :deep(pre) {
  overflow: auto;
}
.tab-panel {
  position: relative;
}
.visual {
  margin-top: 1rem;
}
.recovered {
  display: block;
  color: var(--cryptotron-neon-magenta);
  animation: lock 0.4s ease-out;
}
@keyframes lock {
  from {
    letter-spacing: 0.18em;
    filter: brightness(2);
  }
}
.result {
  overflow-wrap: anywhere;
}
@container cryptotron-session (min-width: 1360px) and (min-height: 750px) {
  /* Leave room for the transformation without moving the controls when it appears. */
  .cipher-content {
    margin-block-start: clamp(0px, 16cqh - 100px, 9em);
  }
  .page-title {
    font-size: 2.1em;
    margin-bottom: 0.6em;
  }
  .tab-navigation {
    margin-bottom: 1.2em;
  }
  .tab-button {
    padding: 0.72em 1.45em;
  }
  .workspace,
  .workspace .readout {
    gap: 1.25em;
  }
  .readout .pane {
    padding: 1.25em;
  }
  .workspace .configuration {
    padding: 0.92em 1.25em;
    gap: 1.4em;
  }
  /* Cover text needs a full editor alongside the message and live preview. */
  .workspace:has(.configuration[open] textarea) {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .workspace:has(.configuration[open] textarea) .readout {
    display: contents;
  }
  .configuration[open]:has(textarea) {
    display: block;
  }
  .configuration[open]:has(textarea) summary {
    margin-bottom: 0.8em;
  }
  .configuration :deep(:is(.cipher-select, .cipher-input)) {
    font-size: 1em;
  }
  .workspace :deep(.control-label) {
    font-size: 0.88em;
  }
  .readout :deep(:is(.cipher-textarea, .output-area)) {
    font-size: 1.05em;
    min-height: clamp(120px, 42cqh - 200px, 22em);
    padding: 1em;
  }
  .readout .cipher-textarea {
    transition-property: border-color, box-shadow;
  }
  .readout :deep(.output-area) {
    padding-right: 3em;
  }
  .readout .button-group {
    margin-top: 0.9em;
  }
}
@container (max-width:660px) {
  .configuration {
    display: block;
  }
  .configuration summary {
    margin-bottom: 0.35rem;
  }
  .tab-button {
    flex: 1;
    padding: 0.55rem 0.1rem;
    font-size: 0.85rem;
  }
  .workspace {
    gap: 0.65rem;
  }
}
</style>
