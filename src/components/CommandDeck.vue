<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { destinations, library, matches, movement } from '@/library'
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
const leaderChoices = computed(() => leader(props.workspace))
const sessionList = ref<HTMLElement>()
watch(
  () => props.workspace.windows,
  (rows, previous) => {
    if (props.page !== 'sessions' || rows.length >= previous.length) return
    if (!rows.length) return emit('close')
    const removed = previous.findIndex((row, index) => row.id !== rows[index]?.id)
    const buttons = sessionList.value?.querySelectorAll<HTMLButtonElement>('[aria-pressed]')
    buttons?.[Math.min(removed, rows.length - 1)]?.focus()
  },
  { flush: 'post' },
)
const move = movement()
function moveSession(e: KeyboardEvent) {
  if (e.target instanceof HTMLInputElement) return false
  const buttons = sessionList.value?.querySelectorAll<HTMLButtonElement>('[aria-pressed]')
  if (!buttons?.length) return false
  const focused = Array.from(buttons).findIndex((button) =>
    button.parentElement?.contains(document.activeElement),
  )
  if (e.key === 'd' && focused >= 0) {
    if (!e.repeat) emit('discard', props.workspace.windows[focused].id)
    return true
  }
  const current = props.workspace.windows.findIndex((item) => item.id === props.workspace.active)
  const start = focused < 0 ? Math.max(0, current) : focused
  const next = move(e.key, start, buttons.length)
  if (next === start) return false
  buttons[next].focus()
  return true
}
function runLeader(key: string) {
  const choice = leaderChoices.value.find((item) => item.keys.includes(key))
  if (choice) emit('execute', choice.command)
  else if (/^[1-9]$/.test(key)) {
    const item = props.workspace.windows[Number(key) - 1]
    if (item) emit('switch', item.id)
  } else return false
  return true
}
const name = ref(active.value?.label ?? '')
const query = ref('')
const selected = ref(0)
const recall = ref(-1)
const list = ref<HTMLElement>()
const suggestions = computed(() => {
  // Never offer a forced discard through fuzzy completion.
  if (props.page === 'command' && query.value.trim().startsWith('q!')) return []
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
    'close',
    'q',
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
  if (e.isComposing || e.key === 'Escape' || e.ctrlKey || e.altKey || e.metaKey) return
  if (props.page === 'leader') {
    if (runLeader(e.key)) e.preventDefault()
  } else if (props.page === 'sessions') {
    if (moveSession(e)) e.preventDefault()
  } else handleInputKey(e)
}
function handleInputKey(e: KeyboardEvent) {
  if (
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
        <button
          v-for="choice in leaderChoices"
          :key="choice.command"
          class="tool"
          :class="{ switcher: choice.target }"
          @click="emit('execute', choice.command)"
        >
          <span class="keys">
            <template v-for="(key, index) in choice.keys" :key="key">
              <span v-if="index">or</span>
              <kbd>{{ key }}</kbd>
            </template>
          </span>
          <span
            >{{ choice.label }}<strong v-if="choice.target"> → {{ choice.target }}</strong></span
          >
        </button>
        <div class="jumps" v-if="workspace.windows.length">
          Jump to session
          <button
            v-for="(item, i) in workspace.windows.slice(0, 9)"
            :key="item.id"
            class="tool"
            :title="item.label"
            :aria-label="i + 1 + ' ' + item.label"
            :aria-pressed="workspace.active === item.id"
            @click="emit('switch', item.id)"
          >
            <kbd>{{ i + 1 }}</kbd>
          </button>
        </div>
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
          <p v-else-if="canCreate">
            <kbd>1 / 2 / 3</kbd> Theory / encrypt / decrypt · <kbd>Esc</kbd> Leave a field
          </p>
        </div>
        <p><kbd>Space</kbd> Prefix · <kbd>/</kbd> Search · <kbd>:</kbd> Commands</p>
        <p><kbd>Alt+h</kbd> Home · <kbd>Alt+m</kbd> Menu</p>
        <p><kbd>Alt+b</kbd> Builder · <kbd>Alt+t</kbd> Toggle CRT</p>
        <p>Each number is a session. A split shows several sessions as panes.</p>
        <p><kbd>Space h / l</kbd> Previous / next pane</p>
        <p><kbd>Space p / n</kbd> Previous / next session</p>
        <p><kbd>Space 1–9</kbd> Jump to session · <kbd>Space s</kbd> Pick session</p>
        <p><kbd>Space q</kbd>, <kbd>:q</kbd> or <kbd>:close</kbd> Close active session</p>
        <p><kbd>d</kbd> Close in picker · <kbd>:q!</kbd> Discard active session without asking</p>
        <p v-if="canCreate">
          <kbd>:new</kbd> Fresh session · <kbd>:rename</kbd> Name this experiment
        </p>
        <p v-if="workspace.split">
          <kbd>Space z</kbd> {{ workspace.zoom ? 'Restore split' : 'Zoom pane' }}
        </p>
        <p v-else><kbd>:split vigenere</kbd> Add a pane</p>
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
        <div ref="sessionList" v-if="workspace.windows.length">
          <p class="picker-hint">
            <kbd>j / k</kbd> Move · <kbd>Enter</kbd> Open · <kbd>d</kbd> Close
          </p>
          <div v-for="(item, index) in workspace.windows" :key="item.id" class="session">
            <button
              class="tool"
              :aria-pressed="item.id === workspace.active"
              :autofocus="
                item.id === workspace.active || (workspace.active === 'home' && index === 0)
              "
              @click="emit('switch', item.id)"
            >
              <kbd>{{ index + 1 }}</kbd> {{ item.label }}
            </button>
            <button
              class="tool danger"
              :aria-label="'Close ' + item.label"
              @click="emit('discard', item.id)"
            >
              Close
            </button>
          </div>
        </div>
        <p v-else>No open sessions.</p>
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
.picker-hint,
.jumps {
  font-size: 0.82rem;
  color: var(--text-secondary);
}
.picker-hint {
  margin: 1rem 0 0.6rem;
}
.session button[aria-pressed] {
  flex: 1;
  min-height: 44px;
}
.jumps {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.4rem;
}
.choices .tool,
.keys {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.choices .tool {
  min-height: 44px;
}
.choices .switcher {
  grid-column: 1 / -1;
  border-color: var(--cryptotron-neon-cyan);
  overflow-wrap: anywhere;
}
.keys {
  flex: none;
  color: var(--text-secondary);
  font-size: 0.75rem;
}
.keys kbd {
  min-width: 1.5rem;
  padding: 0.1rem;
  text-align: center;
  font-size: 0.9rem;
  border: 1px solid var(--line);
  border-radius: 3px;
}
@media (max-width: 520px) {
  .choices {
    grid-template-columns: 1fr;
  }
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
