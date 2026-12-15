<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { destinations, library, matches } from '@/library'
import { leader, themes, type Deck } from '@/commands'
import { type createWorkspace, technique } from '@/workspace'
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
  switch: [id: string]
  remember: [enabled: boolean]
}>()
const active = computed(() =>
  props.workspace.sessions.find((item) => item.id === props.workspace.active),
)
const canCreate = computed(() =>
  library.some((item) => item.id === technique(props.workspace.active)),
)
const name = ref(active.value?.label ?? '')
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
    ...library.map((item) => 'new ' + item.id),
    ...props.workspace.sessions
      .filter(
        (item) =>
          item.id.includes('~') ||
          item.label !== destinations.find((d) => d.name === 'cryptotron-' + item.id)?.label,
      )
      .flatMap((item) => ['open ' + item.label, 'split ' + item.label]),
    'chain caesar | rail-fence',
    'zoom',
    'crt',
    ...themes.map((name) => 'theme ' + name),
    ...names.map((name) => 'open ' + name),
    ...names.map((name) => 'split ' + name),
  ]
  const choices = props.page === 'search' ? names : commands
  const prefix = query.value.toLowerCase()
  function rank(choice: string) {
    const text = choice.toLowerCase()
    return text === prefix ? 2 : Number(text.startsWith(prefix))
  }
  return choices.filter((name) => matches(name, query.value)).sort((a, b) => rank(b) - rank(a))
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
      const typed = props.page === 'command' && (/^(set|chain|rename)\s/.test(raw) || raw === 'new')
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
        <div v-if="active" class="context">
          <strong>{{ active.label }} · {{ active.mode }}</strong>
          <p>{{ active.hints }}</p>
          <template v-if="active.id === 'builder'">
            <p><kbd>i</kbd> Input · <kbd>e</kbd> Encrypt</p>
            <p><kbd>:chain caesar | rail-fence</kbd> Replace the chain</p>
          </template>
          <p v-else-if="active.id === 'home'">
            <kbd>gg / G</kbd> First / last · <kbd>h j k l</kbd> Move
          </p>
          <p v-else-if="active.id === 'intercepts'">
            <kbd>Tab</kbd> Move between clues · <kbd>Enter</kbd> Submit your answer
          </p>
          <p v-else-if="active.id !== 'about'">
            <kbd>1 / 2 / 3</kbd> Theory / encrypt / decrypt · <kbd>Esc</kbd> Leave a field
          </p>
        </div>
        <p><kbd>Space</kbd> Prefix · <kbd>/</kbd> Search · <kbd>:</kbd> Commands</p>
        <p><kbd>Alt + H / M / B / T</kbd> Home / menu / builder / CRT</p>
        <p><kbd>Space h / l</kbd> Switch windows · <kbd>Space s</kbd> Sessions</p>
        <p v-if="canCreate">
          <kbd>:new</kbd> Fresh window · <kbd>:rename</kbd> Name this experiment
        </p>
        <p v-if="workspace.split">
          <kbd>Space z</kbd> {{ workspace.zoom ? 'Restore split' : 'Zoom pane' }}
        </p>
        <p v-else><kbd>:split vigenere</kbd> Open a second pane</p>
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
          Stores names, messages, keys and chains locally in plain text. Turn off to remove saved
          drafts.
        </p>
        <form
          v-if="active && active.id !== 'home'"
          class="session"
          @submit.prevent="emit('execute', 'rename ' + name.trim())"
        >
          <input aria-label="Active session name" v-model="name" maxlength="40" />
          <button class="tool" :disabled="!name.trim()">Rename</button>
          <button v-if="canCreate" class="tool" type="button" @click="emit('execute', 'new')">
            New
          </button>
        </form>
        <div v-for="item in workspace.sessions" :key="item.id" class="session">
          <button
            class="tool"
            :aria-pressed="item.id === workspace.active"
            @click="emit('switch', item.id)"
          >
            {{ item.label }}
          </button>
          <button
            v-if="item.id !== 'home'"
            class="tool danger"
            :aria-label="'Close ' + item.label"
            @click="emit('discard', item.id)"
          >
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
.session input {
  min-width: 0;
  flex: 1;
}
form.session {
  margin-top: 1rem;
  padding: 0.65rem 0;
  border-block: 1px solid var(--line);
}
form.session button,
.session .danger {
  flex: none;
  white-space: nowrap;
}
@media (max-width: 460px) {
  form.session {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }
  form.session input {
    grid-column: 1 / -1;
  }
  form.session button {
    text-align: center;
  }
}
.session button {
  overflow-wrap: anywhere;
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
.context {
  border-left: 2px solid var(--cryptotron-neon-cyan);
  background: var(--panel);
  padding: 0.7rem;
  margin-bottom: 0.6rem;
  overflow-wrap: anywhere;
}
.context strong {
  color: var(--cryptotron-neon-cyan);
}
.context p {
  white-space: pre-wrap;
}
.help p {
  padding: 0.35rem 0;
  font-size: 0.85rem;
}
</style>
