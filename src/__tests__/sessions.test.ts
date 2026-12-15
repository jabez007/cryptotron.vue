import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { markRaw, nextTick, reactive } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from '@/App.vue'
import Caesar from '@/views/CaesarView.vue'
import Intercepts from '@/views/InterceptView.vue'
import { createWorkspace, readDrafts, saveDrafts, sessionKey, type Session } from '@/workspace'
import { library, matches, movement } from '@/library'
import { resolveId, useCommands } from '@/commands'
import routes from '@/router/routes'

function makeSession(): Session {
  return reactive({
    id: 'caesar',
    label: 'Caesar',
    view: markRaw(Caesar),
    mode: '',
    hints: '',
    draft: {},
    run: () => {},
  })
}
beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
})
afterEach(() => {
  localStorage.clear()
  vi.unstubAllGlobals()
})

describe('workstation', () => {
  it('uses the same editor validation for commands and the shift field', async () => {
    const session = makeSession()
    const view = mount(Caesar, { global: { provide: { [sessionKey as symbol]: session } } })
    session.run('set', 'shift=3')
    await nextTick()
    expect(view.get<HTMLInputElement>('input[type=number]').element.value).toBe('3')
    expect(() => session.run('set', 'shift=99')).toThrow('Must be between')
    await view.get('textarea').setValue('HELLO')
    session.run('encrypt')
    await nextTick()
    expect(view.get('.terminal-text').text()).toBe('KHOOR')
    expect(view.get('.visual').text()).toContain('H → K')
    await view.get('.cipher-content').trigger('keydown', { key: 'n' })
    expect(view.get('.visual').text()).toContain('E → H')
    view.unmount()
  })
  it('persists only opted-in drafts and removes them on opt-out', () => {
    const workspace = createWorkspace()
    const session = makeSession()
    session.draft = { encrypt: 'HELLO', tab: 'encrypt', key: { shift: 3 } }
    workspace.sessions.push(session)
    saveDrafts(workspace)
    expect(readDrafts()).toBeNull()
    workspace.remember = true
    saveDrafts(workspace)
    expect(readDrafts()).toEqual({ caesar: session.draft })
    workspace.remember = false
    saveDrafts(workspace)
    expect(readDrafts()).toBeNull()
  })
  it('routes split, zoom and theme commands and keeps command history in memory', async () => {
    const workspace = createWorkspace()
    workspace.active = 'caesar'
    const commands = useCommands(workspace, async (id) => (workspace.active = id), vi.fn(), vi.fn())
    commands.show('command')
    await commands.execute('split vigenere')
    expect(workspace.active).toBe('vigenere')
    expect(workspace.split).toBe('caesar')
    expect(commands.history.value).toEqual(['split vigenere'])
    await commands.execute('zoom')
    expect(workspace.zoom).toBe(true)
    await commands.execute('theme amber')
    expect(workspace.theme).toBe('amber')
  })
  it('restores an open cipher and its state through the router', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes: routes() })
    await router.push('/caesar')
    const app = mount(App, { attachTo: document.body, global: { plugins: [router] } })
    await app.get('.cipher-content').trigger('keydown', { key: '2' })
    await app.get('textarea').setValue('HELLO')
    await router.push('/vigenere')
    await nextTick()
    expect(app.get('.session-pane.current').text()).toContain('Vigenère')
    await router.push('/caesar')
    await nextTick()
    expect(app.get<HTMLTextAreaElement>('.current textarea').element.value).toBe('HELLO')
    expect(app.get('.nav-overlay').attributes('inert')).toBeDefined()
    app.unmount()
  })
  it('looks up labels and moves through the full library', () => {
    expect(resolveId('Vigenère')).toBe('vigenere')
    expect(matches('Polybius', 'plbs')).toBe(true)
    const move = movement()
    expect(move('G', 0, 13)).toBe(12)
    expect(move('g', 12, 13)).toBe(12)
    expect(move('g', 12, 13)).toBe(0)
    expect(library.find((item) => item.id === 'caesar')?.preview('HELLO')).toBe('URYYB')
  })
  it('checks the recovered message for each transmission', async () => {
    const view = mount(Intercepts)
    for (const [i, answer] of [
      'the eagle has landed',
      'meet at the north gate',
      'signal lost at midnight',
    ].entries()) {
      await view.findAll('.button-group button')[i].trigger('click')
      await view.get('input').setValue(answer)
      await view.get('form').trigger('submit')
      expect(view.text()).toContain('Transmission recovered.')
    }
    view.unmount()
  })
})

it.each([
  ['affine', 'E → F', '(1 × 4 + 1) mod 26 = 5'],
  ['vigenere', 'E → S', 'Key O'],
  ['polybius', 'E → AE', 'Row A · column E'],
  ['playfair', 'LX → SU', 'Rectangle'],
  ['rail-fence', 'Rail 2 of 3', 'read row by row'],
])('steps through the real %s transformation', async (id, pair, description) => {
  const route = routes().find((item) => item.name === 'cryptotron-' + id)!
  const { default: View } = await route.component()
  const session = makeSession()
  session.id = id
  const view = mount(View, { global: { provide: { [sessionKey as symbol]: session } } })
  await view.get('textarea').setValue('HELLO')
  session.run('encrypt')
  await nextTick()
  await view.get('.cipher-content').trigger('keydown', { key: 'n' })
  const visual = view.get('.visual').text()
  expect(visual).toContain(pair)
  expect(visual).toContain(description)
  view.unmount()
})
