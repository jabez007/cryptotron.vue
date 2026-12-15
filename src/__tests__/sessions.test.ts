import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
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
  it('prioritizes live shortcuts for the active session', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes: routes() })
    await router.push('/caesar')
    const app = mount(App, {
      attachTo: document.body,
      global: { plugins: [router], stubs: { LabDialog: { template: '<div><slot /></div>' } } },
    })
    await app.get('.cipher-content').trigger('keydown', { key: '2' })
    await app.get('[aria-label="Keyboard help"]').trigger('click')
    const help = app.get('.help').text()
    app.unmount()
    expect(help).toContain('Caesar')
    expect(help).toContain('e Encrypt')
    expect(help).not.toContain('dd Delete')
    expect(help).not.toContain('n/p Step')
  })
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
  it('keeps a live alphabet when a Caesar key change invalidates the result', async () => {
    const session = makeSession()
    const view = mount(Caesar, { global: { provide: { [sessionKey as symbol]: session } } })
    await view.get('.cipher-content').trigger('keydown', { key: '2' })
    await view.get('textarea').setValue('ABC')
    session.run('encrypt')
    await nextTick()
    session.run('set', 'shift=3')
    await nextTick()
    expect(view.get('.visual').text()).toContain('A → D')
    expect(view.get('.visual').text()).toContain('Preview')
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
    expect(readDrafts()).toEqual({ caesar: { ...session.draft, label: 'Caesar' } })
    workspace.remember = false
    saveDrafts(workspace)
    expect(readDrafts()).toBeNull()
  })
  it('restores drafts stored before windows had names', async () => {
    localStorage.setItem(
      'cryptotron.sessions.v1',
      JSON.stringify({ caesar: { tab: 'encrypt', encrypt: 'LEGACY' } }),
    )
    const router = createRouter({ history: createMemoryHistory(), routes: routes() })
    await router.push('/caesar')
    const app = mount(App, { global: { plugins: [router] } })
    expect(app.get<HTMLTextAreaElement>('.current textarea').element.value).toBe('LEGACY')
    expect(app.get('.current').attributes('aria-label')).toBe('Caesar')
    app.unmount()
  })
  it('keeps cipher addresses available after renaming a session', async () => {
    const workspace = createWorkspace()
    workspace.active = 'caesar'
    workspace.sessions.push(makeSession())
    const commands = useCommands(workspace, async (id) => (workspace.active = id), vi.fn(), vi.fn())
    await commands.execute('rename substitution')
    expect(workspace.sessions[0].label).toBe('Caesar')
    await commands.execute('rename Night shift')
    await commands.execute('new')
    expect(workspace.active).not.toBe('caesar')
    await commands.execute('open Night shift')
    expect(workspace.active).toBe('caesar')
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
  it('splits two Caesar experiments and restores their names, keys and messages independently', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes: routes() })
    await router.push('/caesar')
    const start = () =>
      mount(App, {
        attachTo: document.body,
        global: { plugins: [router], stubs: { LabDialog: { template: '<div><slot /></div>' } } },
      })
    let app = start()
    const execute = async (text: string) => {
      await app.get('footer .tool').trigger('click')
      const command = app.get('input[aria-label="command"]')
      await command.setValue(text)
      await command.trigger('keydown', { key: 'Enter' })
      await flushPromises()
    }
    await execute('set shift=3')
    await app.get('.current textarea').setValue('HELLO')
    await execute('split caesar')
    expect(app.findAll('.split .session-pane')).toHaveLength(2)
    await execute('rename Night shift')
    await execute('set shift=7')
    await app.get('.current textarea').setValue('WORLD')
    await execute('encrypt')
    expect(app.get('.current .visual').text()).toContain('W → D')
    await execute('sessions')
    await app.get('input[type=checkbox]').setValue(true)
    await flushPromises()
    app.unmount()
    app = start()
    await flushPromises()
    expect(app.get('.current').attributes('aria-label')).toBe('Night shift')
    expect(app.get<HTMLTextAreaElement>('.current textarea').element.value).toBe('WORLD')
    expect(app.get<HTMLInputElement>('.current input[type=number]').element.value).toBe('7')
    await router.push('/caesar')
    await flushPromises()
    expect(app.get<HTMLTextAreaElement>('.current textarea').element.value).toBe('HELLO')
    expect(app.get<HTMLInputElement>('.current input[type=number]').element.value).toBe('3')
    await router.push('/')
    await flushPromises()
    expect(app.findAll('.recent button').map((b) => b.text())).toEqual(['Caesar', 'Night shift'])
    app.unmount()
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
  it('encodes edits to every steganography sample', () => {
    const preview = (id: string, text: string) =>
      library.find((item) => item.id === id)?.preview(text)
    expect(preview('bacon', 'AB')).toBe('aaaaa aaaab')
    expect(
      preview('acrostic', 'LAB')
        ?.split('\n')
        .map((line) => line[0])
        .join(''),
    ).toBe('LAB')
    expect(preview('emoji-smuggling', 'A')).toContain('U+E0131')
    expect(preview('emoji-smuggling', '🌙')).not.toEqual(preview('emoji-smuggling', 'A'))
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
  for (const key of ['p', 'n']) {
    const button = view.get('[aria-keyshortcuts="' + key + '"]')
    expect(button.attributes('aria-label')).toContain(button.text())
  }
  if (['vigenere', 'playfair', 'rail-fence'].includes(id)) {
    const key = view.get<HTMLInputElement>('.tab-panel.active input')
    expect(key.element.labels?.length).toBe(1)
  }
  if (id === 'vigenere') {
    await view.get('[aria-label="Full tableau"]').trigger('click')
    expect(view.get('.strip').attributes('tabindex')).toBe('0')
    expect(view.findAll('.tableau > div')).toHaveLength(26)
    expect(view.findAll('.tableau .encoded')).toHaveLength(1)
  }
  if (id === 'playfair') expect(view.findAll('.square svg path')).toHaveLength(2)
  if (id === 'rail-fence') expect(view.get('.traveller').text()).toBe('E')
  view.unmount()
})
