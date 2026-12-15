import { nextTick, ref } from 'vue'
import { destinations, library, normalize } from './library'
import { type createWorkspace, nextWindow, technique } from './workspace'

export type Deck = 'help' | 'leader' | 'sessions' | 'command' | 'search'
export const leader: Record<string, string> = {
  c: 'search',
  '/': 'search',
  b: 'builder',
  s: 'sessions',
  t: 'crt',
  w: 'next',
  z: 'zoom',
  '?': 'help',
  h: 'previous',
  l: 'next',
}
export const themes = ['cyber', 'phosphor', 'amber', 'ice', 'ghost']

export function resolveId(name: string) {
  const match = destinations.find((item) =>
    [item.name.slice(11), item.label].some((label) => normalize(label) === normalize(name)),
  )
  if (!match) throw Error('Unknown destination. Use / to search.')
  return match.name.slice(11)
}

export function useCommands(
  workspace: ReturnType<typeof createWorkspace>,
  open: (id: string) => Promise<unknown>,
  toggleCrt: () => void,
  focusPane: () => void,
) {
  const deck = ref<Deck>()
  const history = ref<string[]>([])
  const show = (page: Deck) => {
    deck.value = page
  }
  const closeDeck = () => {
    deck.value = undefined
    focusPane()
  }
  let timeout: ReturnType<typeof setTimeout>
  function notify(message: string) {
    workspace.notice = message
    clearTimeout(timeout)
    timeout = setTimeout(() => {
      workspace.notice = ''
    }, 3000)
  }
  function cycle(delta: number) {
    const items = workspace.split
      ? [workspace.split, workspace.active]
      : workspace.sessions.map((item) => item.id)
    const index = items.indexOf(workspace.active)
    if (items.length > 1) open(items[(index + delta + items.length) % items.length])
    else notify('Open another session with /')
  }
  function resolveWindow(value: string) {
    return (
      workspace.sessions.find((item) => item.label.toLowerCase() === value.toLowerCase())?.id ??
      resolveId(value)
    )
  }
  function rename(label: string) {
    const current = workspace.sessions.find((item) => item.id === workspace.active)
    if (!current || current.id === 'home') throw Error('Open a session to rename it')
    if (!label || label.length > 40) throw Error('Use a name between 1 and 40 characters')
    if (
      workspace.sessions.some(
        (item) => item !== current && item.label.toLowerCase() === label.toLowerCase(),
      ) ||
      destinations.some(
        (item) =>
          item.name !== 'cryptotron-' + current.id &&
          [item.label, item.name.slice(11)].some((name) => normalize(name) === normalize(label)),
      )
    )
      throw Error('Choose a unique session name')
    current.label = label
  }
  async function execute(line: string) {
    const text = line.trim().replace(/^:/, '')
    const [action, ...args] = text.split(/\s+/)
    const arg = args.join(' ')
    const original = workspace.active
    if (deck.value === 'command' && history.value[0] !== text)
      history.value = [text, ...history.value].slice(0, 50)
    closeDeck()
    await nextTick()
    try {
      if (action === 'rename') rename(arg.trim())
      else if (action === 'open' || action === 'split' || action === 'new') {
        let id =
          action === 'new' ? (arg ? resolveId(arg) : technique(original)) : resolveWindow(arg)
        if (action === 'new' || (action === 'split' && original === id)) {
          const type = technique(id)
          if (!library.some((item) => item.id === type))
            throw Error('Choose a cipher for a new window')
          id = nextWindow(workspace.sessions, type)
        }
        await open(id)
        if (action === 'split' && original !== id) workspace.split = original
        focusPane()
      } else if (action === 'chain') {
        const ids = arg.split('|').map(resolveId)
        await open('builder')
        await nextTick()
        workspace.sessions.find((s) => s.id === 'builder')?.run('chain', ids.join('|'))
      } else if (action === 'builder') await open('builder')
      else if (action === 'theme') {
        if (!themes.includes(arg)) throw Error('Choose ' + themes.join(', '))
        workspace.theme = arg
      } else if (action === 'crt') toggleCrt()
      else if (action === 'zoom') {
        if (!workspace.split) throw Error('Use :split caesar to open a second pane')
        workspace.zoom = !workspace.zoom
      } else if (action === 'next' || action === 'previous') cycle(action === 'next' ? 1 : -1)
      else if (action === 'help' || action === 'sessions' || action === 'search') show(action)
      else if (['set', 'encrypt', 'decrypt', 'crack', 'clear', 'yank'].includes(action)) {
        const session = workspace.sessions.find((s) => s.id === original)
        if (!session || ['home', 'about', 'intercepts'].includes(original))
          throw Error('Open a cipher first')
        session.run(action, arg)
        focusPane()
      } else throw Error('Unknown command. Press ? for help.')
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Command failed')
    }
  }
  let windowKey = 0
  function movePane(key: string) {
    const pane = document.querySelector('.session-pane.current .tab-panel.active')
    if (!pane || workspace.split) {
      cycle('hk'.includes(key) ? -1 : 1)
      return
    }
    const selectors: Record<string, string> = {
      h: '.cipher-textarea',
      j: '.result',
      k: 'summary',
      l: '.result',
    }
    pane.querySelector<HTMLElement>(selectors[key])?.focus()
  }
  function shortcut(e: KeyboardEvent) {
    if (e.metaKey) return false
    const key = e.key
    if (e.altKey) {
      if (key === 'h') open('home')
      else if (key === 'b') open('builder')
      else if (key === 't') toggleCrt()
      else return false
    } else if (e.ctrlKey) {
      if (key !== 'w') return false
      windowKey = Date.now() + 2500
      notify('Window · h j k l')
    } else if (windowKey > Date.now()) {
      windowKey = 0
      notify('')
      if ('hjkl'.includes(key)) movePane(key)
    } else if (key === 'Escape') {
      if (workspace.zoom) workspace.zoom = false
      else if (workspace.split) workspace.split = ''
      else open('home')
    } else if (key === ' ') show('leader')
    else if (key === '?') show('help')
    else if (key === ':') show('command')
    else if (key === '/') {
      if (workspace.active === 'home')
        workspace.sessions.find((s) => s.id === 'home')?.run('search')
      else show('search')
    } else if (key === 'b' && workspace.active === 'home') open('builder')
    else return false
    return true
  }
  return { deck, show, closeDeck, history, execute, shortcut }
}
