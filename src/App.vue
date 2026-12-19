<template>
  <div class="cryptotron-app" :data-theme="workspace.theme">
    <div v-if="isCrtEnabled && workspace.theme !== 'ghost'" class="crt-overlay"></div>
    <div v-if="isCrtEnabled && workspace.theme !== 'ghost'" class="scanlines"></div>
    <header>
      <button
        class="logo"
        aria-label="CryptoTron home"
        @click="router.push({ name: 'cryptotron-home' })"
      >
        <img alt="" src="@/assets/logo.png" width="50" height="50" />
        CryptoTron
      </button>
      <div class="windows" ref="sessionBar" v-if="workspace.windows.length">
        <button
          v-for="(item, index) in workspace.windows"
          :key="item.id"
          :aria-pressed="workspace.active === item.id"
          :class="{ grouped: workspace.splitIds.includes(item.id) }"
          @click="open(item.id)"
        >
          <kbd>{{ index + 1 }}</kbd> {{ item.label }}
        </button>
      </div>

      <div class="header-actions">
        <button class="tool" aria-label="Keyboard help" @click="show('help')">?</button>
        <button
          class="crt-toggle-btn"
          :disabled="workspace.theme === 'ghost'"
          @click="toggleCrt"
          :title="
            isCrtEnabled ? 'Disable CRT Effects (Clean Mode)' : 'Enable CRT Effects (Cyber Mode)'
          "
          :aria-label="isCrtEnabled ? 'Disable CRT Effects' : 'Enable CRT Effects'"
          :aria-pressed="isCrtEnabled"
        >
          <CyberIcon :type="isCrtEnabled ? 'display' : 'display-off'" size="24" />
        </button>

        <button
          @click="toggleMenu"
          :class="['hamburger-button', { active: menuOpen }]"
          aria-label="Toggle navigation menu"
          :aria-expanded="menuOpen"
        >
          <span class="hamburger-line"></span>
          <span class="hamburger-line"></span>
          <span class="hamburger-line"></span>
        </button>
      </div>
    </header>

    <!-- Navigation Overlay -->
    <div :class="['nav-overlay-bg', { active: menuOpen }]" @click="closeMenu"></div>
    <nav :inert="!menuOpen || undefined" :class="['nav-overlay', { active: menuOpen }]">
      <template v-for="(item, index) in menuItems" :key="'name' in item ? item.name : item.path">
        <div
          v-if="
            'category' in item &&
            item.category &&
            (index === 0 || menuItems[index - 1].category !== item.category)
          "
          class="nav-category"
        >
          {{ item.category }}
        </div>
        <RouterLink
          v-if="'isRoot' in item"
          :to="item.path"
          class="nav-root-link"
          :class="{ 'keyboard-selected': menuOpen && menuSelectedIndex === index }"
          @click="menuOpen && closeMenu()"
        >
          <span v-if="menuOpen && menuSelectedIndex === index" class="menu-selection-indicator"
            >&gt;</span
          >
          <IconDocumentation />
        </RouterLink>
        <RouterLink
          v-else
          :to="{ name: item.name }"
          :class="{ 'keyboard-selected': menuOpen && menuSelectedIndex === index }"
          @click="menuOpen && closeMenu()"
        >
          <span v-if="menuOpen && menuSelectedIndex === index" class="menu-selection-indicator"
            >&gt;</span
          >
          {{ item.label }}
        </RouterLink>
      </template>
    </nav>

    <div
      id="app-content"
      ref="paneGrid"
      :class="{ split: workspace.split && !workspace.zoom }"
      :inert="menuOpen || undefined"
    >
      <SessionPane
        v-for="item in workspace.sessions"
        :key="item.id"
        :session="item"
        :active="item.id === workspace.active"
        v-show="
          item.id === workspace.active ||
          (workspace.split && !workspace.zoom && workspace.splitIds.includes(item.id))
        "
        @focusin="activate(item.id)"
        @pointerdown="activate(item.id)"
      />
    </div>
    <footer class="app-footer">
      <button class="mode" @click="show('leader')">{{ active?.mode || 'Normal' }}</button>
      <span class="context">{{ active?.label }}</span>
      <span class="hints" role="status">{{ workspace.notice || active?.hints }}</span>
      <button class="tool" @click="show('command')"><kbd>:</kbd> Commands</button>
      <button class="tool prefix" @click="show('leader')">Space</button>
      <button
        class="bug-report-btn"
        aria-label="Report a bug or issue"
        title="Report a bug or issue"
        @click="openIssues"
      >
        <IconBug />
      </button>
    </footer>
    <CommandDeck
      v-if="deck"
      :page="deck"
      :workspace="workspace"
      :history="history"
      @close="closeDeck"
      @execute="execute"
      @discard="closeSession"
      @switch="switchWindow"
      @remember="workspace.remember = $event"
    />
    <LabDialog
      v-if="pendingClose"
      class="close-session"
      :label="'Close ' + pendingClose.label + '?'"
      @close="pendingClose = undefined"
      @keydown="handleCloseKey"
    >
      <section>
        <h2>Close {{ pendingClose.label }}?</h2>
        <p>This will discard your work in this session and remove any saved draft.</p>
        <div>
          <button class="tool" autofocus @click="pendingClose = undefined">
            <kbd>n</kbd> Cancel
          </button>
          <button class="tool danger" @click="confirmClose"><kbd>y</kbd> Discard</button>
        </div>
      </section>
    </LabDialog>
  </div>
</template>

<script setup lang="ts">
import IconBug from '@/components/icons/IconBug.vue'
import IconDocumentation from '@/components/icons/IconDocumentation.vue'
import CyberIcon from '@/components/icons/CyberIcon.vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { computed, markRaw, nextTick, onMounted, onUnmounted, provide, ref, watch } from 'vue'
import {
  adjacent,
  createWorkspace,
  readDrafts,
  readSetting,
  saveDrafts,
  type Session,
  writeSetting,
  workspaceKey,
  technique,
  windowRoute,
} from '@/workspace'
import { destinations, library, movement } from '@/library'
import SessionPane from './components/SessionPane.vue'
import CommandDeck from './components/CommandDeck.vue'
import LabDialog from './components/LabDialog.vue'
import { themes, useCommands } from './commands'

const router = useRouter()
const route = useRoute()
const workspace = createWorkspace()
provide(workspaceKey, workspace)
const savedTheme = readSetting('cryptotron.theme')
if (savedTheme && themes.includes(savedTheme)) workspace.theme = savedTheme
watch(
  () => workspace.theme,
  (name) => writeSetting(workspace, 'cryptotron.theme', name),
)
const drafts = readDrafts()
workspace.remember = !!drafts
const draftsSaved = ref(!!drafts)
for (const [id, { label, ...draft }] of Object.entries(drafts ?? {})) {
  // Older drafts included a timestamp for the former Recent list.
  delete draft.lastUsed
  const entry = destinations.find((item) => item.name === 'cryptotron-' + technique(id))
  if (entry && technique(id) !== 'home' && /^[a-z-]+(~[1-9]\d*)?$/.test(id))
    workspace.sessions.push({
      id,
      label: label || entry.label,
      view: null,
      draft,
      mode: 'Normal',
      hints: '? Help',
      run: () => {},
    })
}
watch(
  () =>
    workspace.remember ? workspace.sessions.map((item) => [item.id, item.label, item.draft]) : null,
  () => {
    draftsSaved.value = saveDrafts(workspace) && workspace.remember
  },
  { deep: true },
)
function warnBeforeUnload(event: BeforeUnloadEvent) {
  event.preventDefault()
  event.returnValue = true
}
function hasDraft({ draft }: Session) {
  return Boolean(draft.encrypt || draft.decrypt || draft.key || draft.graph)
}
watch(
  () =>
    workspace.windows.some(
      (session) => session.hasUnsavedWork || (!draftsSaved.value && hasDraft(session)),
    ),
  (unsaved, _, onCleanup) => {
    if (!unsaved) return
    window.addEventListener('beforeunload', warnBeforeUnload)
    onCleanup(() => window.removeEventListener('beforeunload', warnBeforeUnload))
  },
)
const active = computed(() => workspace.sessions.find((item) => item.id === workspace.active))
const sessionBar = ref<HTMLElement>()
const paneGrid = ref<HTMLElement>()
watch(
  [active, () => workspace.splitIds, () => workspace.zoom],
  () => {
    const bar = sessionBar.value
    const grid = paneGrid.value
    if (bar && bar.scrollWidth > bar.clientWidth)
      bar
        .querySelector('[aria-pressed=true]')
        ?.scrollIntoView({ inline: 'nearest', block: 'nearest' })
    if (grid && grid.scrollHeight > grid.clientHeight)
      grid.querySelector('.session-pane.current')?.scrollIntoView({ block: 'nearest' })
  },
  { flush: 'post' },
)
const isCrtEnabled = ref(readSetting('crt-enabled') !== 'false')
function toggleCrt() {
  isCrtEnabled.value = !isCrtEnabled.value
  writeSetting(workspace, 'crt-enabled', String(isCrtEnabled.value))
}
const menuOpen = ref(false)
const menuSelectedIndex = ref(0)
const menuItems = computed(() =>
  router.resolve('/').name === 'cryptotron-home'
    ? destinations
    : [{ path: '/', label: 'Back to parent', isRoot: true, category: '' }, ...destinations],
)
const move = movement()
function focusPane() {
  nextTick(() => {
    const pane = paneGrid.value?.querySelector<HTMLElement>('.session-pane.current')
    const target = pane?.querySelector<HTMLElement>('[data-autofocus],[data-vim-mode]')
    ;(target ?? pane)?.focus({ preventScroll: true })
  })
}
function toggleMenu() {
  if (menuOpen.value) return closeMenu()
  menuSelectedIndex.value = Math.max(
    0,
    menuItems.value.findIndex((item) => 'name' in item && item.name === route.name),
  )
  menuOpen.value = true
}
function closeMenu() {
  if (!menuOpen.value) return
  menuOpen.value = false
  focusPane()
}
watch([menuSelectedIndex, menuOpen], () => {
  if (menuOpen.value)
    nextTick(() => {
      const link = document.querySelector<HTMLElement>('nav.nav-overlay a.keyboard-selected')
      link?.focus({ preventScroll: true })
      link?.scrollIntoView({ block: 'nearest' })
    })
})
function open(id: string) {
  closeMenu()
  return router.push(windowRoute(id))
}
async function switchWindow(id: string) {
  // Let the native dialog return focus before the new pane becomes active.
  closeDeck()
  await nextTick()
  await open(id)
}
function windowLabel(base: string) {
  let label = base
  let suffix = 2
  while (workspace.sessions.some((item) => item.label.toLowerCase() === label.toLowerCase()))
    label = base + ' (' + suffix++ + ')'
  return label
}
function activate(id: string) {
  if (workspace.active !== id && workspace.splitIds.includes(id)) open(id)
}
watch(
  [() => route.name, () => route.query.window],
  ([name, number]) => {
    const entry = destinations.find((item) => item.name === name)
    const view = route.matched[route.matched.length - 1]?.components?.default
    if (!entry || !view) return
    const type = entry.name.slice('cryptotron-'.length)
    const extra =
      typeof number === 'string' &&
      /^[1-9]\d{0,7}$/.test(number) &&
      library.some((item) => item.id === type)
    const id = extra ? type + '~' + number : type
    const existing = workspace.sessions.find((item) => item.id === id)
    if (existing) existing.view = markRaw(view)
    else {
      workspace.sessions.push({
        id,
        label: extra ? windowLabel(entry.label + ' ' + number) : entry.label,
        view: markRaw(view),
        draft: {},
        mode: 'Normal',
        hints: '? Help',
        run: () => {},
      })
    }
    workspace.zoom = false
    workspace.active = id
    closeMenu()
  },
  { immediate: true },
)
const pendingClose = ref<Session>()
function handleCloseKey(e: KeyboardEvent) {
  if (e.isComposing || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
  if (e.key === 'y') confirmClose()
  else if (e.key === 'n') pendingClose.value = undefined
  else return
  e.preventDefault()
}
function confirmClose() {
  if (pendingClose.value) closeSession(pendingClose.value.id, true)
  pendingClose.value = undefined
}
async function closeSession(id: string, force = false) {
  const session = workspace.windows.find((item) => item.id === id)
  if (!session) return
  if (!force && (hasDraft(session) || session.hasUnsavedWork)) {
    pendingClose.value = session
    return
  }
  if (workspace.active === id) {
    const next = adjacent(workspace.panes, id, 1) ?? adjacent(workspace.windows, id, 1)
    await switchWindow(next?.id ?? 'home')
    if (workspace.active === id) return
  }
  workspace.splitIds = workspace.splitIds.filter((pane) => pane !== id)
  if (workspace.splitIds.length < 2) {
    workspace.splitIds = []
    workspace.zoom = false
  }
  workspace.sessions = workspace.sessions.filter((item) => item.id !== id)
}
const { deck, show, closeDeck, history, execute, shortcut } = useCommands(
  workspace,
  open,
  toggleCrt,
  focusPane,
  closeSession,
)
function handleMenuKey(e: KeyboardEvent) {
  if (e.key === 'Escape' || (e.altKey && e.key === 'm')) closeMenu()
  else if (e.key === 'Enter')
    document.querySelector<HTMLElement>('nav.nav-overlay a.keyboard-selected')?.click()
  else {
    const key = e.key === 'Tab' ? (e.shiftKey ? 'k' : 'j') : e.key
    menuSelectedIndex.value = move(key, menuSelectedIndex.value, menuItems.value.length)
  }
}
function handleGlobalKeydown(e: KeyboardEvent) {
  if (
    e.defaultPrevented ||
    e.ctrlKey ||
    e.metaKey ||
    !(e.target instanceof HTMLElement) ||
    e.isComposing ||
    document.querySelector('dialog[open]')
  )
    return
  if (menuOpen.value) handleMenuKey(e)
  else if (e.target.matches('input,select,textarea,[contenteditable=true]')) return
  else if (e.key === ' ' && e.target.closest('button,summary')) return
  else if (e.altKey && e.key === 'm') toggleMenu()
  else if (!shortcut(e)) return
  e.preventDefault()
  e.stopImmediatePropagation()
}
onMounted(() => window.addEventListener('keydown', handleGlobalKeydown, true))
onUnmounted(() => window.removeEventListener('keydown', handleGlobalKeydown, true))

/* Bug report functionality */
const openIssues = () => {
  // Replace with your actual GitHub repo URL
  const githubIssuesUrl = 'https://github.com/jabez007/cryptotron.vue/issues'
  window.open(githubIssuesUrl, '_blank', 'noopener,noreferrer')
}
</script>

<style>
@import '@/assets/base.css';
@import '@/assets/ui-elements.css';
@import '@/assets/workstation.css';

/* Accessibility: Respect OS-level reduced motion preference */
@media (prefers-reduced-motion: reduce) {
  /* CRT effects */
  .cryptotron-app .crt-overlay,
  .cryptotron-app .scanlines,
  .cryptotron-app .crt-overlay::after {
    display: none !important;
  }

  /* Glitch text */
  .cryptotron-app .glitch-text::before,
  .cryptotron-app .glitch-text::after {
    display: none !important;
  }

  /* Global animations and transitions - Scoped to cryptotron-app */
  .cryptotron-app,
  .cryptotron-app *,
  .cryptotron-app *::before,
  .cryptotron-app *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }

  /* Specific theme elements */
  .cryptotron-app .logo,
  .cryptotron-app .nav-overlay,
  .cryptotron-app .cipher-button::before,
  .cryptotron-app .tab-panel.active {
    animation: none !important;
    transition: none !important;
  }
}
</style>

<style scoped>
@import '@/assets/main.css';

.close-session section {
  padding: 1.2rem;
  background: var(--cryptotron-card-bg);
  border: 1px solid var(--error);
  border-radius: 6px;
  overflow-wrap: anywhere;
}
.close-session h2 {
  font: 700 1.1rem var(--brand);
}
.close-session p {
  margin: 1rem 0;
}
.close-session section div {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 0.75rem;
}

/* CRT Screen Effects (Scoped) */
.crt-overlay {
  position: fixed;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  background:
    radial-gradient(circle, rgba(18, 16, 16, 0) 40%, rgba(0, 0, 0, 0.4) 100%),
    linear-gradient(rgba(18, 16, 16, 0) 50%, rgba(0, 0, 0, 0.2) 50%),
    linear-gradient(90deg, rgba(255, 0, 0, 0.05), rgba(0, 255, 0, 0.02), rgba(0, 0, 255, 0.05));
  background-size:
    100% 100%,
    100% 4px,
    3px 100%;
  pointer-events: none;
  z-index: 9999;
  animation: crt-flicker 0.12s infinite;
}

.scanlines {
  position: fixed;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  background: linear-gradient(rgba(18, 16, 16, 0) 50%, rgba(0, 0, 0, 0.15) 50%);
  background-size: 100% 8px;
  pointer-events: none;
  z-index: 9998;
}

/* Subtle Vignette */
.crt-overlay::after {
  content: ' ';
  display: block;
  position: absolute;
  top: 0;
  left: 0;
  bottom: 0;
  right: 0;
  background: rgba(18, 16, 16, 0.1);
  opacity: 0;
  z-index: 10000;
  pointer-events: none;
  animation: crt-pulse 5s infinite;
}

@keyframes crt-flicker {
  0% {
    opacity: 0.48;
  }

  50% {
    opacity: 0.55;
  }

  100% {
    opacity: 0.46;
  }
}

@keyframes crt-pulse {
  0% {
    opacity: 0.1;
  }

  50% {
    opacity: 0.15;
  }

  100% {
    opacity: 0.1;
  }
}

header {
  min-width: 100%;
  background: linear-gradient(135deg, var(--cryptotron-darker-bg) 0%, rgba(15, 15, 25, 0.95) 100%);
  border-bottom: 2px solid var(--cryptotron-neon-cyan);
  box-shadow: 0 0 20px rgba(0, 255, 255, 0.3);
  padding: 1rem 2rem;
  position: sticky;
  top: 0;
  z-index: 100;
  backdrop-filter: blur(10px);
  line-height: 1.5;
  /* header-content */
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 1.5rem;
}

.crt-toggle-btn {
  background: transparent;
  border: none;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 4px;
  transition: all 0.3s ease;
}

.crt-toggle-btn:hover {
  transform: scale(1.1);
  filter: drop-shadow(0 0 5px var(--cryptotron-neon-cyan));
}

.logo {
  cursor: pointer;
  display: flex;
  align-items: center;
  font-family: 'Orbitron', monospace;
  font-size: 2rem;
  font-weight: 900;
  background: linear-gradient(45deg, var(--cryptotron-neon-cyan), var(--cryptotron-neon-magenta));
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  text-shadow: 0 0 20px rgba(0, 255, 255, 0.5);
  animation: glow 2s ease-in-out infinite alternate;
}

@keyframes glow {
  from {
    filter: drop-shadow(0 0 5px rgba(0, 255, 255, 0.5));
  }

  to {
    filter: drop-shadow(0 0 15px rgba(0, 255, 255, 0.8));
  }
}

.hamburger-button {
  display: flex;
  flex-direction: column;
  justify-content: space-around;
  width: 30px;
  height: 24px;
  background: transparent;
  border: none;
  cursor: pointer;
  z-index: 1001;
  position: relative;
}

.hamburger-line {
  width: 100%;
  height: 2px;
  background: var(--cryptotron-neon-cyan);
  transition: all 0.3s ease;
  transform-origin: center;
  box-shadow: 0 0 5px rgba(0, 255, 255, 0.5);
}

.hamburger-button.active .hamburger-line:nth-child(1) {
  transform: rotate(45deg) translate(6px, 6px);
}

.hamburger-button.active .hamburger-line:nth-child(2) {
  opacity: 0;
}

.hamburger-button.active .hamburger-line:nth-child(3) {
  transform: rotate(-45deg) translate(6px, -6px);
}

.nav-overlay {
  position: fixed;
  top: 60px;
  right: -100%;
  width: min(350px, 100vw);
  height: calc(100dvh - 60px);
  background: linear-gradient(135deg, var(--cryptotron-darker-bg) 0%, rgba(15, 15, 25, 0.98) 100%);
  backdrop-filter: blur(20px);
  border-left: 2px solid var(--cryptotron-neon-cyan);
  box-shadow: -10px 0 30px rgba(0, 0, 0, 0.5);
  transition: right 0.15s cubic-bezier(0.25, 0.46, 0.45, 0.94);
  z-index: 1000;
  padding: 2rem;
  padding-bottom: 5rem;
  /* Standard bottom padding */
  overflow-y: auto;
  scroll-behavior: auto;
}

.nav-overlay.active {
  right: 0;
}

.nav-overlay-bg {
  position: fixed;
  top: 60px;
  left: 0;
  width: 100%;
  height: calc(100dvh - 60px);
  background: rgba(0, 0, 0, 0.7);
  opacity: 0;
  visibility: hidden;
  transition: all 0.4s ease;
  z-index: 999;
}

.nav-overlay-bg.active {
  opacity: 1;
  visibility: visible;
}

nav {
  font-size: 12px;
  text-align: center;
  margin-top: 2rem;
}

nav a {
  color: var(--cryptotron-text-primary);
  text-decoration: none;
  padding: 1rem 1.5rem;
  border: 1px solid transparent;
  border-radius: 8px;
  transition: all 0.3s ease;
  position: relative;
  overflow: hidden;
  display: block;
  margin-bottom: 0.5rem;
  font-family: 'Space Mono', monospace;
  text-transform: uppercase;
  letter-spacing: 1px;
  font-size: 0.9rem;
}

nav a:hover,
nav a.router-link-exact-active,
nav a.keyboard-selected {
  border-color: var(--cryptotron-neon-cyan);
  box-shadow: 0 0 20px rgba(0, 255, 255, 0.3);
  background: rgba(0, 255, 255, 0.1);
  transform: translateX(10px);
}

.menu-selection-indicator {
  position: absolute;
  left: 10px;
  color: var(--cryptotron-neon-magenta);
  font-weight: 900;
  animation: menu-pulse 1s infinite alternate;
}

@keyframes menu-pulse {
  from {
    opacity: 0.5;
  }

  to {
    opacity: 1;
  }
}

nav a::before {
  content: '';
  position: absolute;
  top: 0;
  left: -100%;
  width: 100%;
  height: 100%;
  background: linear-gradient(90deg, transparent, rgba(0, 255, 255, 0.2), transparent);
  transition: left 0.5s;
}

nav a:hover::before {
  left: 100%;
}

nav a.router-link-exact-active {
  background: linear-gradient(45deg, rgba(0, 255, 255, 0.2), rgba(255, 0, 255, 0.1));
  color: var(--cryptotron-color-text);
}

nav a.router-link-exact-active:hover {
  background-color: transparent;
}

.nav-root-link {
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 1rem;
  margin-bottom: 1.5rem;
  border-bottom: 1px solid rgba(0, 255, 255, 0.2);
  transition: all 0.3s ease;
  color: var(--cryptotron-neon-cyan);
}

.nav-root-link:hover {
  background: rgba(0, 255, 255, 0.1);
  box-shadow: 0 0 15px rgba(0, 255, 255, 0.2);
  border-bottom-color: var(--cryptotron-neon-cyan);
}

.nav-category {
  font-family: 'Orbitron', monospace;
  font-size: 0.8rem;
  color: var(--cryptotron-neon-magenta);
  text-transform: uppercase;
  letter-spacing: 2px;
  margin: 2rem 0 1rem 0;
  padding: 0.5rem 0;
  border-bottom: 1px solid rgba(255, 0, 255, 0.3);
}

.nav-category:first-of-type {
  margin-top: 0;
}

.cryptotron-app {
  display: grid;
  grid-template-rows: 60px minmax(0, 1fr) auto;
  height: 100dvh;
  min-height: 0;
  grid-template-columns: minmax(0, 1fr);
}
header {
  padding: 0.35rem 1.1rem;
  gap: 1.3rem;
  border-width: 1px;
}
.header-actions {
  gap: 0.8rem;
}
.logo {
  border: 0;
  font-size: 1.4rem;
  animation: none;
}
.logo img {
  width: 40px;
  height: 40px;
}
.windows {
  display: flex;
  overflow-x: auto;
  flex: 1;
  gap: 0.55rem;
}
.windows button {
  color: var(--text-secondary);
  padding: 0.4rem 0.7rem;
  background: none;
  border: 0;
  white-space: nowrap;
  cursor: pointer;
  font: 0.85rem var(--mono);
}
.windows button.grouped {
  box-shadow: inset 0 -2px var(--line);
}
.windows kbd {
  display: inline-block;
  min-width: 1.5em;
  margin-right: 0.25rem;
  border: 1px solid var(--line);
  border-radius: 3px;
}
.windows button[aria-pressed='true'] {
  color: var(--cryptotron-neon-cyan);
  border-bottom: 2px solid currentColor;
  background: var(--panel);
}
#app-content {
  display: flex;
  min-height: 0;
  overflow: hidden;
}
#app-content.split {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(24rem, 100%), 1fr));
  grid-auto-rows: minmax(min(18rem, 100%), 1fr);
  overflow: auto;
}
#app-content.split .current {
  box-shadow: inset 0 0 0 1px var(--cryptotron-neon-cyan);
}
.app-footer {
  display: flex;
  align-items: center;
  gap: 1rem;
  border-top: 1px solid var(--line);
  background: var(--panel);
  padding: 0.35rem 0.85rem;
  font-size: 0.86rem;
}
.mode {
  font: 700 0.86rem var(--mono);
  letter-spacing: 0.06em;
  color: #050916;
  background: var(--cryptotron-neon-cyan);
  border: 0;
  text-transform: uppercase;
  padding: 0.4rem 0.8rem;
  cursor: pointer;
}
.context {
  max-width: 25%;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--cryptotron-neon-magenta);
}
.hints {
  white-space: pre;
  flex: 1;
  overflow: auto;
}
.bug-report-btn {
  background: none;
  cursor: pointer;
  border: 0;
  color: var(--cryptotron-neon-cyan);
  width: 24px;
  height: 24px;
}
@media (max-width: 900px) {
  .prefix,
  .context {
    display: none;
  }
  .app-footer {
    gap: 0.45rem;
    padding: 0.35rem;
  }
  .hints {
    font-size: 0.78rem;
  }
  .logo {
    font-size: 1.08rem;
    padding: 0;
  }
  .logo img {
    width: 31px;
    height: 31px;
  }
  header {
    padding: 0.4rem 0.65rem;
    gap: 0.35rem;
  }
  .header-actions {
    gap: 0.5rem;
  }
  .windows {
    gap: 0.25rem;
  }
  .windows button {
    padding: 0.4rem;
    font-size: 0.78rem;
  }
  .bug-report-btn {
    display: none;
  }
}
@media (max-width: 640px) {
  .cryptotron-app {
    grid-template-rows: minmax(60px, auto) minmax(0, 1fr) auto;
  }
  header {
    flex-wrap: wrap;
  }
  .windows {
    order: 1;
    flex-basis: 100%;
    min-width: 0;
  }
}
</style>
