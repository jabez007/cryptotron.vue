<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch, watchEffect, type Ref } from 'vue'
import {
  useVueFlow,
  VueFlow,
  Handle,
  Position,
  type Node,
  type NodeChange,
  type Edge,
  type Connection,
} from '@vue-flow/core'
import { Background } from '@vue-flow/background'
import { Controls } from '@vue-flow/controls'
import { defaultEdges, defaultNodes } from '@/components/builder/constants'
import {
  serialize,
  deserialize,
  ordered,
  sequence,
  link,
  trace,
  makeNode,
  validateEdge,
  ChainError,
  type Graph,
  type Direction,
  type Step,
} from '@/components/builder/chain'
import { isSteganographyType } from '@/components/builder/utils'
import AddNodeModal from '@/components/builder/ModalAddNode.vue'
import EditNodeModal from '@/components/builder/ModalEditNode.vue'
import SaveGraphModal from '@/components/builder/ModalSaveGraph.vue'
import CipherOutput from '@/components/CipherOutput.vue'
import { useSession } from '@/workspace'
import { movement } from '@/library'

const session = useSession()
const root = ref<HTMLElement>()
const input = ref<HTMLTextAreaElement>()
const file = ref<HTMLInputElement>()
const error = shallowRef<Error>()
const graph = ref(
  deserialize(serialize({ nodes: defaultNodes, edges: defaultEdges })),
) as Ref<Graph>
const { fitView } = useVueFlow()

const selected = ref('')
const editing = shallowRef<Node>()
const adding = ref(false)
const saving = ref(false)
const showGraph = ref(!window.matchMedia?.('(max-width:680px)').matches)
watch(showGraph, () => nextTick(() => fitView({ padding: 0.25 })))
const past = ref<string[]>([])
const future = ref<string[]>([])
const message = ref(session?.draft.encrypt ?? '')
const steps = ref<Step[]>([])
const direction = ref<Direction>('encrypt')
const move = movement()
const inspection = computed(() => {
  try {
    return { chain: ordered(graph.value) }
  } catch (e) {
    return { chain: graph.value.nodes, error: e as Error }
  }
})
const chain = computed(() => inspection.value.chain)
const disconnected = computed(() => graph.value.nodes.length > 0 && !!inspection.value.error)
const issue = computed(() => error.value ?? inspection.value.error)
function affected(id: string) {
  return issue.value instanceof ChainError && issue.value.nodeIds.includes(id)
}
const edgeOptions = {
  class: (edge: Edge) =>
    issue.value instanceof ChainError && issue.value.edgeId === edge.id ? 'conflict' : '',
}
const current = computed(() => chain.value.find((n) => n.id === selected.value) ?? chain.value[0])
const step = computed(() => steps.value.find((item) => item.id === current.value?.id))
const index = computed(() => chain.value.indexOf(current.value))
function reset() {
  steps.value = []
  error.value = undefined
}
function remember(snapshot = serialize(graph.value)) {
  past.value.push(snapshot)
  if (past.value.length > 50) past.value.shift()
  future.value = []
}
function rememberNudge(changes: NodeChange[]) {
  // Vue Flow sends a position without dragging for keyboard moves. Drag end has no position.
  const before = new Map<string, Node['position']>()
  for (const change of changes) {
    if (change.type === 'position' && change.position && change.dragging === false)
      before.set(change.id, change.from)
  }
  if (!before.size) return
  const nodes = graph.value.nodes.map((node) => ({
    ...node,
    position: before.get(node.id) ?? node.position,
  }))
  remember(serialize({ nodes, edges: graph.value.edges }))
}
function replace(value: Graph, record = true) {
  if (record) remember()
  editing.value = undefined
  graph.value = value
  reset()
  nextTick(() => requestAnimationFrame(() => fitView({ padding: 0.25 })))
}
function undo(redo = false) {
  const [source, target] = redo ? [future, past] : [past, future]
  const saved = source.value.pop()
  if (!saved) return
  target.value.push(serialize(graph.value))
  replace(deserialize(saved), false)
}
function attempt(operation: () => void) {
  error.value = undefined
  try {
    operation()
  } catch (e) {
    error.value = e instanceof Error ? e : new Error('Unable to change the chain.')
  }
}
function add({ type, label }: { type: string; label: string }) {
  if (disconnected.value) return
  attempt(() => {
    const node = makeNode(type, 'node-' + Date.now(), label)
    const list = [...chain.value]
    const last = list[list.length - 1]
    if (last && isSteganographyType(last.data.type)) list.splice(-1, 0, node)
    else list.push(node)
    replace(sequence(list))
    selected.value = node.id
  })
}
function remove() {
  const node = current.value
  if (!node) return
  const nodes = chain.value.filter((item) => item.id !== node.id)
  if (disconnected.value) {
    const edges = graph.value.edges.filter(
      (edge) => edge.source !== node.id && edge.target !== node.id,
    )
    replace({ nodes, edges })
  } else replace(sequence(nodes))
  selected.value = ''
}
function reorder(by: number) {
  if (disconnected.value) return
  const list = [...chain.value]
  const from = index.value
  if (!list[from + by]) return
  const [item] = list.splice(from, 1)
  list.splice(from + by, 0, item)
  attempt(() => {
    replace(sequence(list))
    selected.value = item.id
  })
}
function edit(node?: Node) {
  if (!node) return
  selected.value = node.id
  editing.value = node
}
function update(node: Node) {
  replace({
    ...graph.value,
    nodes: graph.value.nodes.map((item) =>
      item.id === node.id ? { ...item, data: node.data } : item,
    ),
  })
}
function connect(connection: Connection, previous?: Edge) {
  const edges = graph.value.edges.filter((edge) => edge.id !== previous?.id)
  const edge = link(connection.source, connection.target)
  attempt(() => {
    validateEdge({ nodes: graph.value.nodes, edges }, edge)
    replace({ ...graph.value, edges: [...edges, edge] })
  })
}
function disconnect(edge: Edge) {
  replace({ ...graph.value, edges: graph.value.edges.filter((item) => item.id !== edge.id) })
}
function run(action: string, arg?: string) {
  if (action === 'chain' && arg) {
    replace(sequence(arg.split('|').map((type, i) => makeNode(type, String(i + 1)))))
    selected.value = ''
  } else if (action === 'clear') message.value = ''
  else if (action === 'encrypt' || action === 'decrypt') {
    reset()
    attempt(() => {
      if (!message.value) throw Error('Enter a message to run the chain.')
      direction.value = action
      steps.value = trace(graph.value, action, message.value)
      selected.value = steps.value[steps.value.length - 1].id
    })
  } else if (action === 'yank')
    root.value?.querySelector<HTMLButtonElement>('.copy-button')?.click()
  else throw Error('Choose Encrypt, Decrypt or Clear in the builder.')
}
function advance(delta: number) {
  const order = steps.value.length ? steps.value : chain.value
  const next = order.findIndex((item) => item.id === current.value?.id) + delta
  if (order.length) selected.value = order[(next + order.length) % order.length].id
}
let lastDelete = 0
const actions: Record<string, () => void> = {
  a: () => {
    if (!disconnected.value) adding.value = true
  },
  Enter: () => edit(current.value),
  i: () => input.value?.focus(),
  e: () => run('encrypt'),
  x: () => run('clear'),
  y: () => run('yank'),
  n: () => advance(1),
  p: () => advance(-1),
  u: () => undo(),
  d: () => {
    if (Date.now() - lastDelete < 500) {
      remove()
      lastDelete = 0
    } else lastDelete = Date.now()
  },
}
function keyboard(e: KeyboardEvent) {
  if (!(e.target instanceof HTMLElement) || e.target.closest('dialog') || e.altKey || e.metaKey)
    return
  if (e.target === input.value) {
    if (e.key === 'Escape') root.value?.focus()
    return
  }
  if (e.key === 'd' && e.repeat) return
  if (e.key !== 'd') lastDelete = 0
  if (e.ctrlKey && e.key === 'r') undo(true)
  else if (e.ctrlKey || (e.key === 'Enter' && e.target.closest('button'))) return
  else if (actions[e.key]) actions[e.key]()
  else {
    const to = move(e.key, index.value, chain.value.length)
    // Let move clear a pending g even when the arrow only scrolls the output.
    if (e.key.startsWith('Arrow') && e.target.closest('.output-area')) return
    if (to === index.value || !chain.value[to]) return
    selected.value = chain.value[to].id
    nextTick(() => root.value?.querySelector<HTMLElement>('.chain [aria-pressed=true]')?.focus())
  }
  e.preventDefault()
}
function save(name: string) {
  const url = URL.createObjectURL(new Blob([serialize(graph.value)], { type: 'application/json' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name + '.json'
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
async function load(source?: File) {
  if (!source) return
  try {
    if (!/\.(txt|json|cipher)$/i.test(source.name))
      throw Error('Use a .txt, .json or .cipher file.')
    replace(deserialize(await source.text()))
  } catch (e) {
    error.value = new Error(e instanceof Error ? e.message : 'Could not read the graph.')
  }
  if (file.value) file.value.value = ''
}
watch(message, reset)
function inputMode(editing: boolean) {
  if (session) session.mode = editing ? 'Insert' : 'Builder'
}
if (session) {
  session.run = run
  session.mode = 'Builder'
  watchEffect(() => {
    session.hints =
      session.mode === 'Insert'
        ? 'Esc  Finish input'
        : [
            'a Add',
            current.value && 'j/k Move   ↵ Edit   dd Delete',
            past.value.length && 'u Undo',
            future.value.length && 'Ctrl+r Redo',
            steps.value.length && 'n/p Step',
          ]
            .filter(Boolean)
            .join('   ')
  })
  const defaultGraph = serialize(graph.value)
  if (session.draft.graph) attempt(() => replace(deserialize(session.draft.graph!), false))
  watch(
    [message, () => serialize(graph.value)],
    ([encrypt, graph]) => {
      session.draft = { encrypt, graph: encrypt || graph !== defaultGraph ? graph : undefined }
    },
    { immediate: true },
  )
}
</script>
<template>
  <main
    ref="root"
    data-autofocus
    tabindex="-1"
    @keydown="keyboard"
    @dragover.prevent
    @drop.prevent="load($event.dataTransfer?.files[0])"
  >
    <div class="controls">
      <h1>Chain Builder</h1>
      <button class="tool" :disabled="disconnected" @click="actions.a()">+ Add node</button>
      <button class="tool" :disabled="!past.length" @click="undo()">Undo</button>
      <button class="tool" :disabled="!future.length" @click="undo(true)">Redo</button>
      <button class="tool" @click="saving = true">Save</button>
      <button class="tool" @click="file?.click()">Load</button>
      <button class="tool" :aria-pressed="showGraph" @click="showGraph = !showGraph">Graph</button>
      <input
        type="file"
        hidden
        ref="file"
        accept=".txt,.json,.cipher"
        @change="load(file?.files?.[0])"
      />
    </div>
    <div class="pipeline" :class="{ compact: !showGraph }">
      <div class="pane chain">
        <strong>{{
          steps.length && direction === 'decrypt' ? 'Output ↑ Input' : 'Input ↓ Output'
        }}</strong>
        <button
          v-for="(node, i) in chain"
          :key="node.id"
          class="tool"
          :aria-pressed="current === node"
          :aria-invalid="affected(node.id)"
          @keydown.enter.prevent.stop="edit(node)"
          @click="selected = node.id"
          @dblclick="edit(node)"
        >
          <kbd>{{ i + 1 }}</kbd> {{ node.label }} <strong v-if="affected(node.id)">!</strong>
        </button>
      </div>
      <div class="canvas" v-show="showGraph">
        <VueFlow
          v-model:nodes="graph.nodes"
          v-model:edges="graph.edges"
          :default-edge-options="edgeOptions"
          :delete-key-code="null"
          fit-view-on-init
          @node-click="selected = $event.node.id"
          @node-double-click="edit($event.node)"
          @node-drag-start="remember()"
          @nodes-change="rememberNudge"
          @nodes-initialized="fitView({ padding: 0.25 })"
          @connect="connect"
          @edge-update="connect($event.connection, $event.edge)"
          @edge-double-click="disconnect($event.edge)"
        >
          <Background />
          <Controls position="bottom-left">
            <template #icon-zoom-in><span role="img" aria-label="Zoom in">+</span></template>
            <template #icon-zoom-out><span role="img" aria-label="Zoom out">−</span></template>
            <template #icon-fit-view
              ><span role="img" aria-label="Fit chain in view">⛶</span></template
            >
            <template #icon-unlock><span role="img" aria-label="Lock graph">🔓</span></template>
            <template #icon-lock><span role="img" aria-label="Unlock graph">🔒</span></template>
          </Controls>
          <template #node-default="{ id, label }"
            ><Handle type="target" :position="Position.Left" /><span
              class="node"
              :class="{ lit: current?.id === id, conflict: affected(id) }"
              ><strong v-if="affected(id)">! </strong>{{ label }}</span
            ><Handle type="source" :position="Position.Right"
          /></template>
        </VueFlow>
      </div>
    </div>
    <div class="controls" v-if="current">
      <span>{{ current.label }}</span>
      <button class="tool" @click="edit(current)">Edit key</button>
      <button class="tool" :disabled="disconnected || index <= 0" @click="reorder(-1)">
        ↑ Earlier
      </button>
      <button
        class="tool"
        :disabled="disconnected || index >= chain.length - 1"
        @click="reorder(1)"
      >
        ↓ Later
      </button>
      <button class="tool danger" @click="remove">Delete node</button>
    </div>
    <p role="alert" v-if="issue">{{ issue.message }}</p>
    <div class="readout">
      <div class="pane">
        <label
          ><span class="control-label">Input</span
          ><textarea
            ref="input"
            @focus="inputMode(true)"
            @blur="inputMode(false)"
            class="cipher-textarea"
            v-model="message"
            placeholder="Enter a message…"
          ></textarea>
        </label>
        <div class="button-group">
          <button class="cipher-button primary" @click="run('encrypt')">Encrypt</button>
          <button class="cipher-button" @click="run('decrypt')">Decrypt</button>
          <button class="tool" @click="run('clear')">Clear</button>
        </div>
      </div>
      <div class="pane">
        <CipherOutput
          :label="
            step
              ? (direction === 'encrypt' ? '→ Encrypt' : '← Decrypt') +
                ' · ' +
                (steps.indexOf(step) + 1) +
                '/' +
                steps.length +
                ' · ' +
                step.label
              : 'Output'
          "
          :text="step?.text ?? ''"
        />
        <div class="controls" v-if="steps.length">
          <button class="tool" @click="advance(-1)">p Previous</button
          ><button class="tool" @click="advance(1)">n Next</button>
          <button class="tool" @click="selected = steps[steps.length - 1].id">Final output</button>
        </div>
      </div>
    </div>
    <AddNodeModal :is-open="adding" @close="adding = false" @add-node="add" />
    <EditNodeModal
      v-if="editing"
      :is-open="true"
      :node="editing"
      @close="editing = undefined"
      @update-node="update"
    />
    <SaveGraphModal :is-open="saving" @close="saving = false" @save-graph="save" />
  </main>
</template>
<style>
@import '@vue-flow/core/dist/style.css';
@import '@vue-flow/core/dist/theme-default.css';
@import '@vue-flow/controls/dist/style.css';
</style>
<style scoped>
main {
  outline: 0;
}
h1 {
  font: 700 1.45rem var(--brand);
  margin-right: auto;
}
.controls {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  flex-wrap: wrap;
  margin: 0.6rem 0;
}
.pipeline {
  display: grid;
  grid-template-columns: minmax(230px, 26%) 1fr;
  gap: 0.75rem;
}
.chain {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  max-height: 245px;
  overflow: auto;
}
.chain strong {
  color: var(--cryptotron-neon-green);
  font-size: 0.85rem;
}
.chain button {
  text-align: left;
  overflow-wrap: anywhere;
}
.chain kbd {
  margin-right: 0.6rem;
  color: var(--cryptotron-neon-magenta);
}
.canvas {
  height: 245px;
  min-width: 0;
  border: 1px solid var(--line);
  background: var(--cryptotron-darker-bg);
}
.canvas :deep(.vue-flow__node-default) {
  color: inherit;
  border: 1px solid var(--line);
  background: var(--cryptotron-card-bg);
  padding: 0;
}
.canvas [role='img'] {
  color: var(--cryptotron-text-primary);
  font: 1rem var(--mono);
}
.node {
  display: block;
  padding: 0.75rem;
  overflow-wrap: anywhere;
}
.node.lit {
  outline: 1px solid var(--cryptotron-neon-cyan);
  box-shadow: 0 0 14px var(--line);
  color: var(--cryptotron-neon-cyan);
}
.canvas :deep(.conflict .vue-flow__edge-path) {
  stroke: var(--error);
  stroke-width: 3;
  stroke-dasharray: 5 3;
}
.node.conflict,
.chain .tool[aria-invalid='true'] {
  outline: 2px dashed var(--error);
  outline-offset: -2px;
  color: var(--error);
}
[role='alert'] {
  color: var(--amber);
  padding: 0.6rem 0;
}
.compact {
  grid-template-columns: 100%;
}
@container (max-width:680px) {
  .pipeline {
    grid-template-columns: 100%;
  }
  .canvas {
    height: 185px;
  }
}
</style>
