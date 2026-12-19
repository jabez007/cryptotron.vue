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
  view: Component | null
  mode: string
  hints: string
  draft: Draft
  /** Work that would be lost even if the draft were saved. */
  hasUnsavedWork?: boolean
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

// Accept lastUsed from older drafts so App.vue can restore them and discard the timestamp.
type SavedDraft = Draft & { label?: string; lastUsed?: number }

const storageKey = 'cryptotron.sessions.v1'
export function readSetting(name: string) {
  try {
    return localStorage.getItem(name)
  } catch {
    return null
  }
}

function reportSaveFailure(workspace: ReturnType<typeof createWorkspace>) {
  workspace.notice = 'Browser storage unavailable. Changes are in memory only.'
  return false
}

export function writeSetting(
  workspace: ReturnType<typeof createWorkspace>,
  name: string,
  value: string | null,
) {
  try {
    if (value === null) localStorage.removeItem(name)
    else localStorage.setItem(name, value)
    return true
  } catch {
    return reportSaveFailure(workspace)
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isDraft(value: unknown): value is SavedDraft {
  if (!isRecord(value)) return false
  const { key, tab, lastUsed, label, encrypt, decrypt, graph } = value
  return (
    (key === undefined || isRecord(key)) &&
    (tab === undefined || tab === 'theory' || tab === 'encrypt' || tab === 'decrypt') &&
    (lastUsed === undefined || Number.isFinite(lastUsed)) &&
    [label, encrypt, decrypt, graph].every(
      (field) => field === undefined || typeof field === 'string',
    )
  )
}

function isDraftMap(value: unknown): value is Record<string, SavedDraft> {
  return isRecord(value) && Object.values(value).every(isDraft)
}

export function readDrafts(): Record<string, SavedDraft> | null {
  try {
    const saved: unknown = JSON.parse(readSetting(storageKey) ?? 'null')
    return isDraftMap(saved) ? saved : null
  } catch {
    return null
  }
}

export function saveDrafts(workspace: ReturnType<typeof createWorkspace>) {
  if (!workspace.remember) return writeSetting(workspace, storageKey, null)
  const drafts: Record<string, SavedDraft> = {}
  for (const session of workspace.windows) {
    drafts[session.id] = { ...session.draft, label: session.label }
  }
  try {
    return writeSetting(workspace, storageKey, JSON.stringify(drafts))
  } catch {
    return reportSaveFailure(workspace)
  }
}
