<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { playfair } from '@jabez007/cryptotron.js/lite'

const props = defineProps<{
  type: string
  config: Record<string, unknown>
  plain: string
  encoded: string
  reverse: boolean
}>()
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const letters = (text: string) => text.toUpperCase().replace(/[^A-Z]/g, '')
const keyword = computed(() => letters(String(props.config.keyword || '')))
const square = computed(() => [...new Set((keyword.value + alphabet).replace(/J/g, 'I'))].join(''))
const coords = computed(() => String(props.config.cipherChars || '12345'))
const position = ref(0)
const visual = ref<HTMLElement>()
watch(
  position,
  () => {
    const cell = visual.value?.querySelector<HTMLElement>('.active')
    const region = cell?.closest<HTMLElement>('.strip,.rails')
    if (!cell || !region) return
    const target = cell.getBoundingClientRect()
    const bounds = region.getBoundingClientRect()
    if (target.right > bounds.right || target.left < bounds.left)
      region.scrollLeft += target.left - bounds.left - bounds.width / 2
    if (target.bottom > bounds.bottom || target.top < bounds.top)
      region.scrollTop += target.top - bounds.top - bounds.height / 2
  },
  { flush: 'post' },
)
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
      <strong>{{ reverse ? 'Recovered text · forward mapping' : 'Transformation' }}</strong>
      <span v-if="type !== 'rail-fence'" class="pair" :key="position"
        >{{ current }} → {{ output }}</span
      >
      <span>{{ explanation }}</span>
      <div>
        <button class="tool" @click="step(-1)" aria-label="Previous step">‹ p</button>
        {{ position + 1 }} / {{ limit }}
        <button class="tool" @click="step(1)" aria-label="Next step">n ›</button>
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
        :key="i"
        :class="{ active: i + railWindow === position }"
        :style="{ gridRow: rail(i + railWindow) + 1, gridColumn: i + 1 }"
        @click="position = i + railWindow"
      >
        {{ c === ' ' ? '␣' : c }}
      </button>
    </div>
    <div v-else class="strip">
      <div v-if="type === 'vigenere'" class="tableau">
        <div v-for="row in [25, 0, 1]" :key="row" :class="{ selected: row === 0 }">
          <kbd>{{ alphabet[(offset + row) % 26] }}</kbd>
          <span
            v-for="(letter, i) in alphabet"
            :key="i"
            :class="{ active: current === letter, encoded: row === 0 && current === letter }"
            >{{ alphabet[(i + offset + row) % 26] }}</span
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
.tableau div {
  display: grid;
  grid-template-columns: repeat(26, 1fr);
  text-align: center;
  min-width: 32rem;
}
.tableau div {
  grid-template-columns: repeat(27, 1fr);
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
  margin: 0.65rem 0;
}
.rails {
  display: grid;
  grid-auto-columns: minmax(1.65rem, 1fr);
  grid-auto-rows: 1.65rem;
  max-height: 14rem;
  min-height: 4rem;
}
.rails button.active {
  animation: flash 0.15s ease-out;
}
.rails button {
  color: inherit;
  font: inherit;
  border: 0;
  background: var(--panel);
  cursor: pointer;
}
.square {
  display: grid;
  grid-template-columns: repeat(6, 2rem);
  text-align: center;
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
