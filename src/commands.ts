import { nextTick, ref } from 'vue'
import { destinations, library, normalize } from './library'
import { adjacent, type createWorkspace, nextWindow, technique } from './workspace'

export type Deck = 'help' | 'leader' | 'window' | 'sessions' | 'command' | 'search'
interface LeaderChoice {
  keys: string[]
  command: string
  label: string
  target?: string
}

export function leader({ active, panes, zoom }: ReturnType<typeof createWorkspace>) {
  const choices: LeaderChoice[] = [
    { keys: ['p'], command: 'previous', label: 'Previous session' },
    { keys: ['n'], command: 'next', label: 'Next session' },
    { keys: ['s'], command: 'sessions', label: 'Pick session' },
    { keys: ['w'], command: 'window', label: 'Window' },
    { keys: ['c', '/'], command: 'search', label: 'Find cipher' },
    { keys: ['b'], command: 'builder', label: 'Chain builder' },
    { keys: ['t'], command: 'crt', label: 'Toggle CRT' },
    { keys: ['?'], command: 'help', label: 'Keyboard help' },
  ]
  const previous = adjacent(panes, active, -1)
  const next = adjacent(panes, active, 1)
  if (previous && next) {
    if (previous === next)
      choices.unshift({
        keys: ['h', 'l'],
        command: 'next-pane',
        label: 'Switch panes',
        target: next.label,
      })
    else
      choices.unshift(
        { keys: ['h'], command: 'previous-pane', label: 'Previous pane', target: previous.label },
        { keys: ['l'], command: 'next-pane', label: 'Next pane', target: next.label },
      )
    choices.push({ keys: ['z'], command: 'zoom', label: zoom ? 'Restore split' : 'Zoom pane' })
  }
  return choices
}

export function windowChoices({
  active,
  split,
}: ReturnType<typeof createWorkspace>): LeaderChoice[] {
  if (!split && library.some((item) => item.id === technique(active))) {
    return [
      { keys: ['h'], command: 'focus input', label: 'Input' },
      { keys: ['j', 'l'], command: 'focus result', label: 'Result' },
      { keys: ['k'], command: 'focus key', label: 'Key summary' },
    ]
  }
  return [
    {
      keys: ['h', 'k'],
      command: split ? 'previous-pane' : 'previous',
      label: split ? 'Previous pane' : 'Previous session',
    },
    {
      keys: ['j', 'l'],
      command: split ? 'next-pane' : 'next',
      label: split ? 'Next pane' : 'Next session',
    },
  ]
}
export const themes = ['cyber', 'phosphor', 'amber', 'ice', 'ghost']

export function resolveId(name: string) {
  const query = normalize(name)
  if (query === 'ceasar') return 'caesar'
  const match = destinations.find((item) =>
    [item.name.slice(11), item.label].some((label) => normalize(label) === query),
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
  function cycle(delta: number, panes: boolean) {
    const items = panes ? workspace.panes : workspace.windows
    const target = adjacent(items, workspace.active, delta)
    if (target) return open(target.id)
    notify(panes ? 'Add a pane with :split caesar' : 'Open another session with /')
  }
  function resolveWindow(value: string) {
    return (
      workspace.sessions.find((item) => item.label.toLowerCase() === value.toLowerCase())?.id ??
      resolveId(value)
    )
  }
  function windowId(action: string, arg: string) {
    const id = action === 'new' ? (arg ? resolveId(arg) : workspace.active) : resolveWindow(arg)
    if (action !== 'new' && !(action === 'split' && workspace.active === id)) return id
    const type = technique(id)
    if (!library.some((item) => item.id === type)) throw Error('Choose a cipher for a new session')
    return nextWindow(workspace.sessions, type)
  }
  async function openWindow(action: string, arg: string) {
    const original = workspace.active
    const id = windowId(action, arg)
    const group = workspace.split ? workspace.splitIds : [original]
    await open(id)
    if (action === 'split' && workspace.active === id && original !== 'home' && id !== 'home') {
      workspace.splitIds = [...new Set([...group, id])]
    }
    focusPane()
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
  function runSession(id: string, action: string, arg: string) {
    const session = workspace.sessions.find((item) => item.id === id)
    if (!session || ['home', 'about', 'intercepts'].includes(id)) throw Error('Open a cipher first')
    session.run(action, arg)
    if (action !== 'focus') focusPane()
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
      else if (['open', 'split', 'new'].includes(action)) await openWindow(action, arg)
      else if (action === 'chain') {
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
      } else if (['next', 'previous', 'next-pane', 'previous-pane'].includes(action))
        await cycle(action.startsWith('next') ? 1 : -1, action.endsWith('-pane'))
      else if (
        action === 'window' ||
        action === 'help' ||
        action === 'sessions' ||
        action === 'search'
      )
        show(action)
      else if (['focus', 'set', 'encrypt', 'decrypt', 'crack', 'clear', 'yank'].includes(action))
        runSession(original, action, arg)
      else throw Error('Unknown command. Press ? for help.')
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Command failed')
    }
  }
  function shortcut(e: KeyboardEvent) {
    if (e.metaKey || e.ctrlKey) return false
    const key = e.key
    if (e.altKey) {
      if (key === 'h') open('home')
      else if (key === 'b') open('builder')
      else if (key === 't') toggleCrt()
      else return false
    } else if (key === 'Escape') {
      if (workspace.zoom) workspace.zoom = false
      else if (workspace.split) workspace.splitIds = []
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
