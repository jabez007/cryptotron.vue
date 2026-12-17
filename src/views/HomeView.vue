<script setup lang="ts">
import { computed, inject, nextTick, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { library, matches, movement } from '@/library'
import { useSession, workspaceKey, windowRoute } from '@/workspace'

const router = useRouter()
const session = useSession()
const workspace = inject(workspaceKey, null)
const recent = computed(() =>
  workspace?.sessions
    .filter((item) => item.id !== 'home')
    .sort((a, b) => (b.lastUsed ?? 0) - (a.lastUsed ?? 0))
    .slice(0, 4),
)
const query = ref('')
const list = ref<HTMLElement>()
const search = ref<HTMLInputElement>()
const results = computed(() =>
  library.filter((item) => matches(item.label, query.value) || matches(item.category, query.value)),
)
const index = ref(0)
const current = computed(() => results.value[index.value])
const move = movement()
const example = ref('')
watch(current, (item) => (example.value = item?.example ?? ''), { immediate: true })
const output = computed(() => current.value?.preview(example.value) ?? '')

function select(i: number, focus = true) {
  index.value = i
  nextTick(() => {
    const row = list.value?.querySelector<HTMLButtonElement>('[aria-pressed=true]')
    if (focus) row?.focus({ preventScroll: true })
    row?.scrollIntoView?.({ block: 'nearest' })
  })
}
watch(query, () => select(0, false))
function onKey(event: KeyboardEvent) {
  if (event.altKey || event.metaKey || event.ctrlKey) return
  const target = event.target
  if (target instanceof HTMLInputElement && target !== search.value) {
    if (event.key === 'Escape') select(index.value)
    return
  }
  const typing = target === search.value
  if (typing && event.key === 'Escape') {
    event.preventDefault()
    query.value = ''
    select(0)
    return
  }
  if (typing && !['ArrowDown', 'ArrowUp', 'Enter'].includes(event.key)) return
  if (event.key === 'Enter' && current.value && (typing || target === event.currentTarget)) {
    event.preventDefault()
    router.push({ name: current.value.name })
    return
  }
  if (!results.value.length) return
  const next = move(event.key, index.value, results.value.length)
  if (next !== index.value) {
    event.preventDefault()
    select(next)
  }
}
if (session) {
  session.mode = 'Library'
  session.hints = 'j/k Move   Enter Open   / Search   b Builder'
  session.run = (action) => {
    if (action === 'search') {
      search.value?.focus()
      search.value?.select()
    }
  }
}
</script>
<template>
  <main class="library" tabindex="-1" data-autofocus @keydown="onKey">
    <div class="tools">
      <label
        ><kbd>/</kbd
        ><input
          type="search"
          v-model="query"
          ref="search"
          placeholder="Search ciphers or families"
          aria-label="Search ciphers"
      /></label>
      <button class="tool" @click="router.push({ name: 'cryptotron-builder' })">
        <kbd>b</kbd> Chain Builder
      </button>
      <button class="tool" @click="router.push({ name: 'cryptotron-intercepts' })">
        Intercepts
      </button>
    </div>
    <div v-if="recent?.length" class="recent">
      Sessions
      <button
        v-for="item in recent"
        :key="item.id"
        class="tool"
        @click="router.push(windowRoute(item.id))"
      >
        {{ item.label }}
      </button>
    </div>
    <div class="library-grid">
      <div class="catalog pane">
        <h1>
          Cipher library <small>{{ results.length.toString().padStart(2, '0') }}</small>
        </h1>
        <div ref="list" class="list">
          <button
            v-for="(item, i) in results"
            :key="item.id"
            :tabindex="i === index ? 0 : -1"
            :aria-pressed="i === index"
            @focus="index = i"
            @pointerenter="index = i"
            @click="router.push({ name: item.name })"
          >
            <kbd>{{ i === index ? '›' : (i + 1).toString().padStart(2, '0') }}</kbd>
            <strong>{{ item.label }}</strong
            ><small>{{ item.category }}</small>
          </button>
          <p v-if="!current">
            No matches. <button class="tool" @click="query = ''">Clear search</button>
          </p>
        </div>
      </div>
      <article v-if="current" class="pane preview" :key="current.id">
        <span class="family">{{ current.category }}</span>
        <h2>{{ current.label }}</h2>
        <div class="scope">
          <small>Sample input {{ current.key ? '· Key ' + current.key : '' }}</small>
          <input
            aria-label="Sample input"
            :value="example"
            maxlength="32"
            @input="example = ($event.target as HTMLInputElement).value"
          />
          <div class="signal" aria-hidden="true">
            <i
              v-for="(letter, i) in output.repeat(8).slice(0, 35)"
              :key="i"
              :style="{ height: 15 + ((letter.charCodeAt(0) * 13 + i * 7) % 80) + '%' }"
            ></i>
          </div>
          <small>{{
            current.id === 'emoji-smuggling' ? 'Carrier and hidden selectors' : 'Output'
          }}</small>
          <code aria-live="polite">{{ output || '…' }}</code>
        </div>
        <p>{{ current.description }}</p>
        <button class="cipher-button primary" @click="router.push({ name: current.name })">
          Open {{ current.label }} ↵
        </button>
      </article>
    </div>
  </main>
</template>
<style scoped>
.tools,
.tools label,
.recent,
h1,
.list button {
  display: flex;
  align-items: center;
  gap: 0.85rem;
}
.tools,
.recent {
  margin-bottom: 1rem;
  flex-wrap: wrap;
}
.recent button {
  max-width: 100%;
  overflow-wrap: anywhere;
}
.tools label {
  flex: 1;
  min-width: 15rem;
  padding: 0.5rem 1rem;
  border: 1px solid var(--line);
  background: var(--panel);
  border-radius: 5px;
}
.tools label:focus-within {
  border-color: var(--cryptotron-neon-cyan);
}
.tools input {
  width: 100%;
  background: transparent;
  color: inherit;
  font: inherit;
  border: none;
  outline: none;
}
.library-grid {
  display: grid;
  grid-template-columns: 1.15fr 1fr;
  gap: 1.25rem;
  align-items: start;
}
.catalog.pane {
  padding: 0.85rem 0;
}
h1 {
  padding: 0 1rem 0.8rem;
  font: 700 1.15rem var(--brand);
  justify-content: space-between;
}
h1 small,
.family {
  color: var(--cryptotron-neon-magenta);
  font: 0.86rem var(--mono);
}
.list {
  max-height: calc(100dvh - 300px);
  min-height: 210px;
  overflow: auto;
}
.list button {
  width: 100%;
  text-align: left;
  border: 0;
  border-left: 3px solid transparent;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
  padding: 0.52rem 1rem;
}
.list button[aria-pressed='true'] {
  color: var(--cryptotron-neon-cyan);
  border-color: currentColor;
  background: linear-gradient(90deg, var(--line), transparent);
}
.list button[aria-pressed='true'] kbd {
  color: var(--cryptotron-neon-magenta);
  font-size: 1.4rem;
  line-height: 1;
}
.list kbd {
  font-size: 0.76rem;
  min-width: 2ch;
}
.list small {
  margin-left: auto;
  color: var(--text-secondary);
  font-size: 0.78rem;
}
.list p {
  padding: 1rem;
}
.preview.pane {
  padding: clamp(1rem, 2.3cqw, 2rem);
  background: linear-gradient(145deg, var(--panel), var(--cryptotron-card-bg) 65%);
  border-top: 2px solid var(--cryptotron-neon-magenta);
}
h2 {
  font: 700 clamp(1.4rem, 3cqw, 2.3rem) var(--brand);
  margin: 0.35rem 0 1.25rem;
}
.scope {
  background: var(--cryptotron-darker-bg);
  border: 1px solid var(--line);
  border-radius: 4px;
  padding: 1rem;
}
.scope small {
  color: var(--text-secondary);
}
.scope input {
  background: none;
  border: 0;
  border-bottom: 1px dashed var(--line);
  width: 100%;
}
.scope input,
code {
  display: block;
  color: var(--cryptotron-neon-cyan);
  font: 700 1.25rem var(--mono);
  max-height: 12rem;
  overflow: auto;
  white-space: pre-line;
  overflow-wrap: anywhere;
}
code:last-child {
  color: var(--cryptotron-neon-green);
}
.signal {
  display: flex;
  gap: 4px;
  align-items: center;
  height: 42px;
  margin: 0.7rem 0;
}
.signal i {
  flex: 1;
  background: linear-gradient(var(--cryptotron-neon-cyan), var(--cryptotron-neon-magenta));
  opacity: 0.6;
}
.preview p {
  margin: 1rem 0 1.45rem;
  max-width: 46ch;
}
@container cryptotron-session (min-width: 1360px) and (min-height: 750px) {
  /* Keep search in place as filtering changes the number of rows. */
  .library {
    margin-block-start: clamp(0px, 24cqh - 158px, 11em);
  }
  .tools,
  .recent {
    margin-bottom: 1.2em;
  }
  .tools label {
    padding: 0.6em 1.1em;
  }
  .library-grid {
    gap: 1.4em;
    align-items: stretch;
  }
  h1 {
    font-size: 1.2em;
    padding: 0 1.1em 0.8em;
  }
  .family {
    font-size: 0.95em;
  }
  .list button {
    padding: clamp(0.52em, 1.5cqh - 4px, 1.05em) 1.2em;
    gap: 1.15em;
  }
  .list small,
  .list kbd {
    font-size: 0.88em;
  }
  .list button[aria-pressed='true'] kbd {
    font-size: 1.45em;
  }
  .preview.pane {
    display: flex;
    flex-direction: column;
    align-items: start;
    justify-content: center;
    padding: 2.2em;
  }
  h2 {
    font-size: 2.6em;
    margin: 0.3em 0 0.6em;
  }
  .scope {
    width: 100%;
    padding: 1.35em;
  }
  .scope input,
  code {
    font-size: 1.46em;
  }
  .signal {
    height: 4.2em;
    margin: 1em 0;
  }
  .preview p {
    margin: 1.35em 0 1.65em;
  }
}
@container (max-width:850px) {
  .list small {
    display: none;
  }
}
@container (max-width:660px) {
  .library-grid {
    grid-template-columns: 100%;
    gap: 0.8rem;
  }
  .list {
    max-height: 32dvh;
  }
  .tools {
    gap: 0.6rem;
  }
  .preview {
    grid-row: 2;
  }
}
</style>
