<script setup lang="ts">
import { provide, ref, watch, nextTick } from 'vue'
import { sessionKey, type Session } from '@/workspace'
const props = defineProps<{ session: Session; active: boolean }>()
provide(sessionKey, props.session)
const root = ref<HTMLElement>()
watch(
  () => props.active,
  async (active) => {
    if (!active) return
    await nextTick()
    const pane = root.value
    if (!pane || pane.contains(document.activeElement)) return
    const target = pane.querySelector<HTMLElement>('[data-autofocus], [data-vim-mode]')
    ;(target ?? pane).focus({ preventScroll: true })
  },
  { immediate: true },
)
</script>
<template>
  <section
    class="session-pane"
    ref="root"
    tabindex="-1"
    :aria-label="session.label"
    :class="{ current: active }"
  >
    <component v-if="session.view" :is="session.view" />
  </section>
</template>
<style scoped>
.session-pane {
  width: 100%;
  min-width: 0;
  min-height: 0;
  overflow: auto;
  outline: none;
  padding: clamp(0.8rem, 2vw, 1.8rem);
  container-type: inline-size;
}
.session-pane > :deep(:first-child) {
  max-width: 1240px;
  margin-inline: auto;
}
</style>
