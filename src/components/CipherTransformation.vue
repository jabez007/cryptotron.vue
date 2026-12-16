<script setup lang="ts">
import { computed, ref, watch, onMounted } from 'vue'
import { playfair } from '@jabez007/cryptotron.js/lite'

const props = defineProps<{
  type: string
  config: Record<string, unknown>
  plain: string
  encoded: string
  reverse: boolean
}>()
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
// Uppercasing first would turn an untouched ß into two extra steps.
const letters = (text: string) =>
  ['caesar', 'affine', 'vigenere'].includes(props.type)
    ? text.replace(/[^a-zA-Z]/g, '').toUpperCase()
    : text.toUpperCase().replace(/[^A-Z]/g, '')
const keyword = computed(() => letters(String(props.config.keyword || '')))
const square = computed(() => [...new Set((keyword.value + alphabet).replace(/J/g, 'I'))].join(''))
const coords = computed(() => String(props.config.cipherChars || '12345'))
const position = ref(0)
const visual = ref<HTMLElement>()
const expanded = ref(false)
const tableau = computed(() =>
  expanded.value
    ? Array.from({ length: 26 }, (_, i) => i)
    : [25, 0, 1].map((i) => (offset.value + i) % 26),
)
function revealStep() {
  const cell = visual.value?.querySelector<HTMLElement>(
    '.selected .encoded, .rails .active, .letters .active',
  )
  const region = cell?.closest<HTMLElement>('.strip,.rails')
  if (!cell || !region) return
  const target = cell.getBoundingClientRect()
  const bounds = region.getBoundingClientRect()
  if (target.right > bounds.right || target.left < bounds.left)
    region.scrollLeft += target.left - bounds.left - bounds.width / 2
  if (
    target.bottom > bounds.bottom ||
    target.top < bounds.top + (expanded.value ? target.height : 0)
  )
    region.scrollTop += target.top - bounds.top - bounds.height / 2
}
onMounted(revealStep)
watch([position, expanded], revealStep, { flush: 'post' })
const rails = computed(() => Number(props.config.rails))
function rail(i: number) {
  const last = rails.value - 1
  return last - Math.abs(last - (i % (2 * last)))
}
const source = computed<string[]>(() => {
  if (props.type === 'playfair') {
    // Inspect the actual prepared digraphs, including generated fillers.
    const padded = playfair.decrypt(
      { keyword: keyword.value },
      { preserveFillers: true },
    )(props.encoded)
    return padded.match(/../g) ?? []
  }
  if (props.type === 'rail-fence') return Array.from(props.plain)
  const values = letters(props.plain)
  return Array.from(props.type === 'polybius' ? values.replace(/J/g, 'I') : values)
})
const current = computed(() => source.value[position.value] || '')
const keyLetter = computed(() => keyword.value[position.value % keyword.value.length])
const offset = computed(() =>
  props.type === 'vigenere' ? alphabet.indexOf(keyLetter.value) : Number(props.config.shift),
)
const output = computed(() => {
  if (props.type === 'playfair')
    return letters(props.encoded).slice(position.value * 2, position.value * 2 + 2)
  if (props.type === 'polybius') {
    const cell = square.value.indexOf(current.value)
    return coords.value[Math.floor(cell / 5)] + coords.value[cell % 5]
  }
  if (props.type === 'caesar' && !props.encoded)
    return mapped.value[alphabet.indexOf(current.value)]
  return letters(props.encoded)[position.value]
})
const mapped = computed(() =>
  Array.from(alphabet, (_, i) => {
    const value =
      props.type === 'affine'
        ? Number(props.config.alpha) * i + Number(props.config.beta)
        : i + offset.value
    return alphabet[value % 26]
  }),
)
const explanation = computed(() => {
  const i = alphabet.indexOf(current.value)
  if (props.type === 'affine')
    return `(${props.config.alpha} × ${i} + ${props.config.beta}) mod 26 = ${alphabet.indexOf(output.value)}`
  if (props.type === 'vigenere') return 'Key ' + keyLetter.value + ' · shift +' + offset.value
  if (props.type === 'caesar') return 'Shift +' + offset.value
  if (props.type === 'rail-fence')
    return 'Rail ' + (rail(position.value) + 1) + ' of ' + rails.value + ' · read row by row'
  if (props.type === 'polybius') return 'Row ' + output.value[0] + ' · column ' + output.value[1]
  const [a, b] = Array.from(current.value, (letter) => square.value.indexOf(letter))
  if (a % 5 === b % 5) return 'Same column · move down'
  if (Math.floor(a / 5) === Math.floor(b / 5)) return 'Same row · move right'
  return 'Rectangle · exchange columns'
})
// Trace the edge of each cell so that the path leaves the letters readable.
function point(letter: string) {
  const index = square.value.indexOf(letter)
  return [(index % 5) + 1.82, Math.floor(index / 5) + 1.82]
}
const paths = computed(() =>
  Array.from(
    current.value,
    (letter, i) => 'M' + point(letter).join(' ') + ' L' + point(output.value[i]).join(' '),
  ),
)
const rectangle = computed(() => {
  const [x, y] = point(current.value[0])
  const [right, bottom] = point(current.value[1])
  return {
    x: Math.min(x, right),
    y: Math.min(y, bottom),
    width: Math.abs(x - right),
    height: Math.abs(y - bottom),
  }
})
const limit = computed(() => source.value.length)
watch(source, () => (position.value = 0))
function step(delta: number) {
  if (limit.value) position.value = (position.value + delta + limit.value) % limit.value
}
defineExpose({ step })
const railWindow = computed(() => Math.max(0, position.value - 16))
</script>
<template>
  <section ref="visual" class="pane visual" v-if="current">
    <div class="toolbar">
      <strong>{{
        reverse ? 'Recovered text · forward mapping' : encoded ? 'Transformation' : 'Preview'
      }}</strong>
      <span v-if="type !== 'rail-fence'" class="pair" :key="position"
        >{{ current }} → {{ output }}</span
      >
      <span>{{ explanation }}</span>
      <button
        v-if="type === 'vigenere'"
        class="tool"
        aria-label="Full tableau"
        :aria-pressed="expanded"
        @click="expanded = !expanded"
      >
        Full tableau
      </button>
      <div>
        <button class="tool" @click="step(-1)" aria-label="‹ p Previous step" aria-keyshortcuts="p">
          ‹ p
        </button>
        {{ position + 1 }} / {{ limit }}
        <button class="tool" @click="step(1)" aria-label="n › Next step" aria-keyshortcuts="n">
          n ›
        </button>
      </div>
    </div>
    <div class="matrix" v-if="type === 'polybius' || type === 'playfair'">
      <div class="square">
        <span></span><small v-for="c in coords" :key="c">{{ c }}</small>
        <template v-for="row in 5" :key="row">
          <small>{{ coords[row - 1] }}</small>
          <span
            v-for="c in square.slice((row - 1) * 5, row * 5)"
            :key="c"
            :class="{
              active: current.includes(c),
              encoded: type === 'playfair' && output.includes(c),
            }"
            >{{ c }}</span
          >
        </template>
        <svg v-if="type === 'playfair'" :key="position" aria-hidden="true" viewBox="0 0 6 6">
          <rect v-if="rectangle.width && rectangle.height" v-bind="rectangle" />
          <path v-for="(path, i) in paths" :key="i" :d="path" pathLength="1" />
        </svg>
      </div>
      <p>
        {{
          type === 'playfair'
            ? 'Pairs include X or Q spacers. The highlighted corners show where each letter moves.'
            : 'Read the row first, then the column. I and J share a cell.'
        }}
      </p>
    </div>
    <div v-else-if="type === 'rail-fence'" class="rails">
      <button
        v-for="(c, i) in source.slice(railWindow, railWindow + 34)"
        :key="i + railWindow"
        :aria-pressed="i + railWindow === position"
        :aria-label="
          (c === ' ' ? 'Space' : c) +
          ', position ' +
          (i + railWindow + 1) +
          ' on rail ' +
          (rail(i + railWindow) + 1)
        "
        :class="{ active: i + railWindow === position }"
        :style="{ gridRow: rail(i + railWindow) + 1, gridColumn: i + 1 }"
        @click="position = i + railWindow"
      >
        {{ c === ' ' ? '␣' : c }}
      </button>
      <span
        aria-hidden="true"
        class="traveller"
        :style="{
          transform:
            'translate(' + (position - railWindow) * 100 + '%,' + rail(position) * 100 + '%)',
        }"
        >{{ current === ' ' ? '␣' : current }}</span
      >
    </div>
    <div
      v-else
      class="strip"
      tabindex="0"
      role="region"
      :aria-label="type === 'vigenere' ? 'Vigenère tableau' : 'Alphabet mapping'"
    >
      <div v-if="type === 'vigenere'" class="tableau">
        <header v-if="expanded">
          <span>×</span>
          <span v-for="letter in alphabet" :key="letter" :class="{ active: letter === current }">{{
            letter
          }}</span>
        </header>
        <div v-for="row in tableau" :key="row" :class="{ selected: row === offset }">
          <kbd>{{ alphabet[row] }}</kbd>
          <span
            v-for="(letter, i) in alphabet"
            :key="i"
            :class="{ active: current === letter, encoded: row === offset && current === letter }"
            >{{ alphabet[(i + row) % 26] }}</span
          >
        </div>
      </div>
      <div v-else-if="type === 'caesar'" class="caesar">
        <div class="letters">
          <span v-for="letter in alphabet" :key="letter" :class="{ active: current === letter }"
            >{{ letter }}<small>↓</small></span
          >
        </div>
        <div
          class="letters rotor"
          :style="{ transform: 'translateX(' + (-offset * 100) / 52 + '%)' }"
        >
          <b
            v-for="(letter, i) in alphabet.repeat(2)"
            :key="i"
            :class="{ encoded: i === alphabet.indexOf(current) + offset }"
            >{{ letter }}</b
          >
        </div>
      </div>
      <div v-else class="letters">
        <span v-for="(letter, i) in alphabet" :key="letter" :class="{ active: current === letter }"
          >{{ letter }}<small>↓</small><b>{{ mapped[i] }}</b></span
        >
      </div>
    </div>
    <input
      aria-label="Transformation step"
      type="range"
      min="0"
      :max="limit - 1"
      v-model.number="position"
    />
  </section>
</template>
<style scoped>
.visual {
  color: var(--text-secondary);
  font-size: 0.88rem;
}
.toolbar,
.matrix {
  display: flex;
  align-items: center;
  gap: 1rem;
  flex-wrap: wrap;
}
.toolbar div {
  margin-left: auto;
  white-space: nowrap;
}
strong {
  font: 700 0.96rem var(--brand);
  color: var(--cryptotron-neon-cyan);
}
.pair {
  color: var(--cryptotron-neon-green);
  font-size: 1.1rem;
  animation: flash 0.16s ease-out;
}
@keyframes flash {
  from {
    filter: brightness(2);
    transform: translateY(-4px);
  }
}
.letters,
.tableau :is(div, header) {
  display: grid;
  grid-template-columns: repeat(26, 1fr);
  text-align: center;
  min-width: 32rem;
}
.caesar {
  min-width: 32rem;
  overflow: hidden;
}
.rotor {
  width: 200%;
  grid-template-columns: repeat(52, 1fr);
  transition: transform 180ms ease-out;
}
.tableau :is(div, header) {
  grid-template-columns: repeat(27, 1fr);
}
.tableau header {
  position: sticky;
  top: 0;
  background: var(--cryptotron-darker-bg);
  color: var(--cryptotron-neon-cyan);
  z-index: 1;
}
.strip:focus-visible {
  outline: 2px solid var(--cryptotron-neon-magenta);
}
.letters small,
.letters b {
  display: block;
}
.letters b,
.selected {
  color: var(--cryptotron-neon-green);
}
.strip,
.rails {
  overflow: auto;
  max-height: 16rem;
  margin: 0.65rem 0;
}
.rails {
  display: grid;
  grid-auto-columns: minmax(1.65rem, 1fr);
  grid-auto-rows: 1.65rem;
  max-height: 14rem;
  min-height: 4rem;
}
.traveller {
  grid-area: 1 / 1;
  pointer-events: none;
  display: grid;
  place-content: center;
  background: var(--cryptotron-neon-green);
  color: #041323;
  transition: transform 200ms ease-in-out;
  z-index: 1;
}
.rails button {
  color: inherit;
  font: inherit;
  border: 0;
  background: var(--panel);
  cursor: pointer;
}
.square {
  position: relative;
  grid-auto-rows: 2rem;
  line-height: 2rem;
  display: grid;
  grid-template-columns: repeat(6, 2rem);
  text-align: center;
}
.square svg {
  position: absolute;
  inset: 0;
  width: 100%;
  pointer-events: none;
  fill: none;
  stroke: var(--cryptotron-neon-cyan);
  stroke-width: 0.045;
}
.square rect {
  stroke-dasharray: 0.12 0.08;
}
.square path {
  stroke: var(--cryptotron-neon-green);
  stroke-width: 0.085;
  stroke-dasharray: 1;
  animation: trace 400ms ease-out;
}
@keyframes trace {
  from {
    stroke-dashoffset: 1;
  }
}
.square small {
  color: var(--cryptotron-neon-cyan);
}
.matrix p {
  max-width: 34ch;
}
.visual .active {
  color: var(--cryptotron-neon-magenta);
  background: var(--line);
  outline: 1px solid currentColor;
  outline-offset: -1px;
}
.visual .encoded {
  background: var(--cryptotron-neon-green);
  color: #041323;
}
input {
  width: 100%;
  accent-color: var(--cryptotron-neon-cyan);
  cursor: pointer;
}
</style>
