import { inject, reactive, type InjectionKey, type Component } from 'vue'

export type Draft = {
  encrypt?: string
  decrypt?: string
  key?: Record<string, unknown>
  tab?: string
  graph?: string
}

export interface Session {
  id: string
  label: string
  lastUsed?: number
  view: Component | null
  mode: string
  hints: string
  draft: Draft
  run: (action: string, argument?: string) => void
}

export const sessionKey: InjectionKey<Session> = Symbol('session')
export const useSession = () => inject(sessionKey, null)
export const workspaceKey: InjectionKey<ReturnType<typeof createWorkspace>> = Symbol('workspace')

export function createWorkspace() {
  return reactive({
    sessions: [] as Session[],
    active: '',
    splitIds: [] as string[],
    get windows(): Session[] {
      return this.sessions.filter((item) => item.id !== 'home')
    },
    get split(): boolean {
      return this.splitIds.includes(this.active)
    },
    get panes(): Session[] {
      return this.split ? this.windows.filter((item) => this.splitIds.includes(item.id)) : []
    },
    zoom: false,
    notice: '',
    theme: 'cyber',
    remember: false,
  })
}

export function adjacent(items: Session[], active: string, delta: number) {
  const index = items.findIndex((item) => item.id === active)
  if (index < 0) return delta > 0 ? items[0] : items[items.length - 1]
  if (items.length > 1) return items[(index + delta + items.length) % items.length]
}

// Bare route IDs remain the original windows, including drafts saved before named sessions.
export function technique(id: string) {
  return id.split('~')[0]
}

export function windowRoute(id: string) {
  const [type, number] = id.split('~')
  return { name: 'cryptotron-' + type, query: number ? { window: number } : {} }
}

export function nextWindow(sessions: Session[], type: string) {
  let number = 2
  while (sessions.some((item) => item.id === type + '~' + number)) number++
  return type + '~' + number
}

type SavedDraft = Draft & { label?: string; lastUsed?: number }

const storageKey = 'cryptotron.sessions.v1'
export function readDrafts(): Record<string, SavedDraft> | null {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return null
    for (const draft of Object.values(saved) as SavedDraft[]) {
      if (
        !draft ||
        typeof draft !== 'object' ||
        (draft.label !== undefined && typeof draft.label !== 'string') ||
        (draft.lastUsed !== undefined && !Number.isFinite(draft.lastUsed)) ||
        [draft.encrypt, draft.decrypt, draft.graph].some(
          (value) => value !== undefined && typeof value !== 'string',
        )
      )
        return null
      if (draft.tab && !['theory', 'encrypt', 'decrypt'].includes(draft.tab)) return null
    }
    return saved
  } catch {
    return null
  }
}

export function saveDrafts(workspace: ReturnType<typeof createWorkspace>) {
  try {
    if (!workspace.remember) {
      localStorage.removeItem(storageKey)
      return
    }
    const drafts: Record<string, SavedDraft> = {}
    for (const session of workspace.sessions) {
      if (session.id !== 'home')
        drafts[session.id] = { ...session.draft, label: session.label, lastUsed: session.lastUsed }
    }
    localStorage.setItem(storageKey, JSON.stringify(drafts))
  } catch {
    workspace.notice = 'Browser storage unavailable. Changes are in memory only.'
  }
}
