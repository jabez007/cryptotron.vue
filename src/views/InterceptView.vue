<script setup lang="ts">
import { computed, ref, watch, watchEffect } from 'vue'
import { caesar, railFence, vigenere } from '@jabez007/cryptotron.js'
import { useSession } from '@/workspace'

const missions = [
  {
    answer: 'THE EAGLE HAS LANDED',
    type: 'Caesar',
    encode: caesar.encrypt({ shift: 3 }),
    hint: 'The alphabet moved three places forward.',
  },
  {
    answer: 'MEET AT THE NORTH GATE',
    type: 'Rail-Fence',
    encode: railFence.encrypt({ rails: 3 }),
    hint: 'The operator wrote across three rails. Spaces count.',
  },
  {
    answer: 'SIGNAL LOST AT MIDNIGHT',
    type: 'Vigenère',
    encode: vigenere.encrypt({ keyword: 'NEON' }),
    hint: 'The repeating keyword is NEON.',
  },
]
const selected = ref(0)
const mission = computed(() => missions[selected.value])
const signal = computed(() => mission.value.encode(mission.value.answer))
const counts = computed(() => {
  const table = new Map<string, number>()
  for (const c of signal.value.replace(/ /g, '')) table.set(c, (table.get(c) ?? 0) + 1)
  return [...table].sort((a, b) => b[1] - a[1])
})
const guess = ref('')
const answer = ref('')
const result = ref('')
const correct = computed(() => mission.value.type === guess.value)
const session = useSession()
if (session) {
  session.mode = 'Intercept'
  session.hints = 'Inspect frequencies · Identify the cipher · Recover the message'
  watchEffect(() => {
    session.hasUnsavedAnswer = Boolean(guess.value || answer.value)
  })
}
watch(selected, () => {
  guess.value = ''
  answer.value = ''
  result.value = ''
})
function check() {
  result.value =
    answer.value.toUpperCase().replace(/\s+/g, '') === mission.value.answer.replace(/ /g, '')
      ? 'Transmission recovered.'
      : 'No match. Check the key and try again.'
}
</script>
<template>
  <main
    @keydown.esc="($event.currentTarget as HTMLElement).focus()"
    class="transmissions"
    data-autofocus
    tabindex="-1"
  >
    <h1>Intercepted transmissions</h1>
    <div class="button-group">
      <button
        class="tool"
        v-for="(_, i) in missions"
        :key="i"
        :aria-pressed="i === selected"
        @click="selected = i"
      >
        #00{{ 42 + i }}
      </button>
    </div>
    <div class="pane">
      <small>Intercept #00{{ 42 + selected }}</small>
      <pre>{{ signal }}</pre>
      <details>
        <summary>Letter frequencies</summary>
        <div class="frequencies">
          <span v-for="[letter, count] in counts" :key="letter">{{ letter }} × {{ count }}</span>
        </div>
      </details>
      <details>
        <summary>Hint</summary>
        {{ mission.hint }}
      </details>
    </div>
    <label
      >Identify the cipher
      <select class="cipher-select" v-model="guess">
        <option value="">Choose a technique</option>
        <option v-for="m in missions" :key="m.type">{{ m.type }}</option>
      </select></label
    >
    <p v-if="guess" role="status">
      {{ correct ? 'Cipher identified.' : 'Try a different technique.' }}
    </p>
    <p>
      Copy the intercept and open a cipher with <kbd>/</kbd>. Return with <kbd>Space s</kbd> to
      check your answer.
    </p>
    <form @submit.prevent="check">
      <label
        >Recovered message<input
          class="cipher-input"
          v-model="answer"
          @input="result = ''"
          required
      /></label>
      <button class="cipher-button primary">Check answer</button>
    </form>
    <p role="status">{{ result }}</p>
  </main>
</template>
<style scoped>
.transmissions {
  max-width: 760px;
  outline: 0;
}
h1 {
  font: 700 1.55rem var(--brand);
}
.pane,
p,
button {
  margin-block: 0.65rem;
}
pre {
  color: var(--cryptotron-neon-green);
  font: 700 1.35rem var(--mono);
  white-space: pre-wrap;
  margin: 0.65rem 0;
}
summary {
  color: var(--cryptotron-neon-cyan);
  cursor: pointer;
}
.frequencies {
  display: flex;
  gap: 1rem;
  flex-wrap: wrap;
}
</style>
