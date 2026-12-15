<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { destinations, matches } from '@/library'
import { leader, themes, type Deck } from '@/commands'
import type { createWorkspace } from '@/workspace'
import LabDialog from './LabDialog.vue'

const props = defineProps<{
  page: Deck
  workspace: ReturnType<typeof createWorkspace>
  history: string[]
}>()
const emit = defineEmits<{
  close: []
  execute: [line: string]
  discard: [id: string]
  remember: [enabled: boolean]
}>()
const query = ref('')
const selected = ref(0)
const recall = ref(-1)
const list = ref<HTMLElement>()
const suggestions = computed(() => {
  const names = destinations.map((item) => item.name.slice(11))
  const commands = [
    'search',
    'builder',
    'next',
    'previous',
    'help',
    'sessions',
    'encrypt',
    'decrypt',
    'crack',
    'clear',
    'yank',
    'set shift=13',
    'chain caesar | rail-fence',
    'zoom',
    'crt',
    ...themes.map((name) => 'theme ' + name),
    ...names.map((name) => 'open ' + name),
    ...names.map((name) => 'split ' + name),
  ]
  const choices = props.page === 'search' ? names : commands
  return choices
    .filter((name) => matches(name, query.value))
    .sort((a, b) => Number(b.startsWith(query.value)) - Number(a.startsWith(query.value)))
})
watch(query, () => {
  selected.value = 0
})
watch(selected, () => list.value?.children[selected.value]?.scrollIntoView({ block: 'nearest' }), {
  flush: 'post',
})
function run(text: string) {
  if (text) emit('execute', props.page === 'search' ? 'open ' + text : text)
}
function handleKey(e: KeyboardEvent) {
  if (e.key === 'Escape' || e.ctrlKey || e.altKey || e.metaKey) return
  if (props.page === 'leader' && Object.prototype.hasOwnProperty.call(leader, e.key))
    emit('execute', leader[e.key])
  else if (
    (props.page === 'command' || props.page === 'search') &&
    e.target instanceof HTMLInputElement
  ) {
    if (
      e.key === 'Tab' &&
      suggestions.value.length &&
      !e.shiftKey &&
      query.value !== suggestions.value[selected.value]
    )
      query.value = suggestions.value[selected.value]
    else if (e.key === 'Enter') {
      const raw = query.value.trim()
      const typed = props.page === 'command' && /^(set|chain)\s/.test(raw)
      run(
        typed && !selected.value && !suggestions.value.includes(raw)
          ? raw
          : suggestions.value[selected.value] || raw,
      )
    } else if (['ArrowUp', 'ArrowDown'].includes(e.key)) {
      const delta = e.key === 'ArrowDown' ? 1 : -1
      if (props.page === 'command' && props.history.length && (!query.value || recall.value >= 0)) {
        recall.value = Math.min(props.history.length - 1, Math.max(-1, recall.value - delta))
        query.value = props.history[recall.value] || ''
      } else if (suggestions.value.length)
        selected.value =
          (selected.value + delta + suggestions.value.length) % suggestions.value.length
    } else return
  } else return
  e.preventDefault()
}
</script>
<template>
  <LabDialog class="deck" :label="page" @close="emit('close')" @keydown="handleKey">
    <section>
      <header>
        <h2>{{ page === 'leader' ? 'Space' : page }}</h2>
        <button class="tool" @click="emit('close')">Esc</button>
      </header>
      <div v-if="page === 'leader'" class="choices">
        <button v-for="(cmd, key) in leader" :key="key" class="tool" @click="emit('execute', cmd)">
          <kbd>{{ key }}</kbd> {{ cmd }}
        </button>
      </div>
      <div v-else-if="page === 'help'" class="help">
        <p><kbd>Space</kbd> Prefix · <kbd>/</kbd> Search · <kbd>:</kbd> Commands</p>
        <p><kbd>Alt + H / M / B / T</kbd> Home / menu / builder / CRT</p>
        <p><kbd>hjkl</kbd> Move · <kbd>gg / G</kbd> First / last · <kbd>↵</kbd> Open</p>
        <p><kbd>1 / 2 / 3</kbd> Theory / encrypt / decrypt</p>
        <p><kbd>i</kbd> Input · <kbd>k</kbd> Key · <kbd>Esc</kbd> Exit mode</p>
        <p><kbd>e / d / c</kbd> Encrypt / decrypt / crack</p>
        <p><kbd>y</kbd> Copy · <kbd>x</kbd> Clear · <kbd>n / p</kbd> Step</p>
        <p><kbd>Space h / l</kbd> Switch windows · <kbd>Space z</kbd> Zoom</p>
        <p><kbd>Builder</kbd> a Add · Enter Edit · dd Delete · u Undo · Ctrl+r Redo</p>
        <p><kbd>:split vigenere</kbd> · <kbd>:chain caesar | rail-fence</kbd></p>
        <p>Use Tab to complete a command and ↑ to recall it.</p>
      </div>
      <div v-else-if="page === 'sessions'">
        <label
          ><input
            type="checkbox"
            :checked="workspace.remember"
            @change="emit('remember', ($event.target as HTMLInputElement).checked)"
          />Restore open sessions on this browser</label
        >
        <p>
          Stores messages, keys and chains locally in plain text. Turn off to remove saved drafts.
        </p>
        <div v-for="item in workspace.sessions" :key="item.id" class="session">
          <button class="tool" @click="emit('execute', 'open ' + item.id)">{{ item.label }}</button>
          <button v-if="item.id !== 'home'" class="tool danger" @click="emit('discard', item.id)">
            Close
          </button>
        </div>
      </div>
      <template v-else>
        <label
          ><kbd>{{ page === 'search' ? '/' : ':' }}</kbd>
          <input
            autofocus
            v-model="query"
            @input="recall = -1"
            :aria-label="page"
            autocomplete="off"
            :placeholder="page === 'search' ? 'Find a cipher' : 'Enter command…'"
        /></label>
        <div class="results" ref="list">
          <button
            v-for="(name, i) in suggestions"
            :key="name"
            :aria-pressed="selected === i"
            @mousedown.prevent
            @click="run(name)"
            tabindex="-1"
          >
            {{ name }}
          </button>
          <p v-if="!suggestions.length">{{ page === 'search' ? 'No matches' : 'Enter to run' }}</p>
        </div>
      </template>
    </section>
  </LabDialog>
</template>
<style scoped>
.deck {
  width: min(540px, 94vw);
}
section {
  padding: 1.2rem;
  background: var(--cryptotron-card-bg);
  border: 1px solid var(--cryptotron-neon-cyan);
  border-radius: 6px;
  max-height: 82dvh;
  overflow: auto;
}
header,
.session,
label {
  display: flex;
  justify-content: space-between;
  gap: 0.6rem;
  align-items: center;
  margin-bottom: 0.65rem;
}
h2 {
  font: 700 1.2rem var(--brand);
  text-transform: capitalize;
}
.choices {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.65rem;
}
button {
  text-align: left;
}
input,
.results button {
  display: block;
  font: inherit;
  width: 100%;
  padding: 0.45rem;
  color: inherit;
  cursor: pointer;
  border: 0;
  background: none;
}
input[type='checkbox'] {
  width: auto;
  cursor: pointer;
}
input {
  cursor: text;
  background: var(--cryptotron-darker-bg);
}
.results button[aria-pressed='true'],
.results button:hover {
  background: var(--line);
}
.results {
  max-height: 40vh;
  overflow: auto;
}
.help p {
  padding: 0.35rem 0;
  font-size: 0.85rem;
}
</style>
