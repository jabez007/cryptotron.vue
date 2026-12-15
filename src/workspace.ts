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
  run: (action: string, argument?: string) => void
}

export const sessionKey: InjectionKey<Session> = Symbol('session')
export const useSession = () => inject(sessionKey, null)
export const workspaceKey: InjectionKey<ReturnType<typeof createWorkspace>> = Symbol('workspace')

export function createWorkspace() {
  return reactive({
    sessions: [] as Session[],
    active: '',
    split: '',
    zoom: false,
    notice: '',
  })
}
