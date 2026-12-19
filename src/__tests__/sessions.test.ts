import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { markRaw, nextTick, reactive } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from '@/App.vue'
import Caesar from '@/views/CaesarView.vue'
import Polybius from '@/views/PolybiusView.vue'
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
  vi.unstubAllGlobals()
  localStorage.clear()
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
    expect(() => session.run('set', 'shift=3=4')).toThrow('Enter a whole number')
    await view.get('textarea').setValue('HELLO')
    session.run('encrypt')
    await nextTick()
    expect(view.get('.terminal-text').text()).toBe('KHOOR')
    expect(view.get('.visual').text()).toContain('H → K')
    await view.get('.cipher-content').trigger('keydown', { key: 'n' })
    expect(view.get('.visual').text()).toContain('E → H')
    view.unmount()
  })
  it('passes the full assignment value to the Polybius key editor', async () => {
    const session = makeSession()
    session.id = 'polybius'
    const view = mount(Polybius, { global: { provide: { [sessionKey as symbol]: session } } })
    session.run('set', 'cipherChars=12=34')
    await nextTick()
    expect(view.get<HTMLInputElement>('input[maxlength="5"]').element.value).toBe('12=34')
    view.unmount()
  })
  it('supports :yank without navigator.clipboard and reports a failed copy', async () => {
    const session = makeSession()
    const view = mount(Caesar, {
      attachTo: document.body,
      global: { provide: { [sessionKey as symbol]: session } },
    })
    vi.stubGlobal('navigator', {})
    const copy = vi.fn(() => false)
    document.execCommand = copy
    try {
      await view.get('.cipher-textarea').setValue('HELLO')
      session.run('encrypt')
      await nextTick()
      const card = view.get<HTMLElement>('.cipher-content')
      card.element.focus()
      session.run('yank')
      await flushPromises()
      expect(view.text()).toContain('copy failed')
      expect(session.mode).not.toBe('Yanked')
      copy.mockReturnValue(true)
      session.run('yank')
      await flushPromises()
      expect(copy).toHaveBeenCalledTimes(2)
      expect(session.mode).toBe('Yanked')
      expect(document.activeElement).toBe(card.element)
    } finally {
      Reflect.deleteProperty(document, 'execCommand')
      view.unmount()
    }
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
  it('keeps the last saved draft when a key cannot be serialized', () => {
    const workspace = createWorkspace()
    const session = makeSession()
    workspace.sessions.push(session)
    workspace.remember = true
    session.draft = { encrypt: 'HELLO' }
    expect(saveDrafts(workspace)).toBe(true)

    session.draft = { encrypt: 'WORLD', key: { shift: BigInt(3) } }
    expect(saveDrafts(workspace)).toBe(false)
    expect(workspace.notice).toContain('in memory only')
    expect(readDrafts()?.caesar.encrypt).toBe('HELLO')
  })
  it.each([null, 'shift=7', 7, [], false])('rejects a non-object draft key %j', (key) => {
    localStorage.setItem('cryptotron.sessions.v1', JSON.stringify({ caesar: { key } }))
    expect(readDrafts()).toBeNull()
  })
  it('restores a partial Affine key over current defaults', async () => {
    localStorage.setItem(
      'cryptotron.sessions.v1',
      JSON.stringify({ affine: { tab: 'encrypt', key: { alpha: 5 } } }),
    )
    const { app, command } = await navigation()
    try {
      await command('open affine')
      expect(app.get<HTMLSelectElement>('.current select').element.value).toBe('5')
      expect(app.get<HTMLInputElement>('.current input[type=number]').element.value).toBe('1')
    } finally {
      app.unmount()
    }
  })
  it.each(['telestic', 'compound'])(
    'restores the exact %s cover until the user changes mode',
    async (mode) => {
      const coverText = 'Custom A\nCustom B'
      localStorage.setItem(
        'cryptotron.sessions.v1',
        JSON.stringify({
          acrostic: { tab: 'encrypt', encrypt: 'ab', key: { mode, coverText } },
        }),
      )
      const { app, command } = await navigation()
      try {
        await command('open acrostic')
        const cover = app.get<HTMLTextAreaElement>('.current .configuration textarea')
        expect(cover.element.value).toBe(coverText)
        expect(readDrafts()?.acrostic.key).toEqual({ mode, coverText })
        await app.get('.current .cipher-content').trigger('keydown', { key: 'm' })
        expect(cover.element.value).not.toBe(coverText)
        expect(cover.element.value).not.toBe('')
        await cover.setValue(coverText)
        await app.get('.current .configuration [role=radio][aria-checked=false]').trigger('click')
        expect(cover.element.value).not.toBe(coverText)
      } finally {
        app.unmount()
      }
    },
  )
  it('keeps theme and CRT controls working when storage is blocked', async () => {
    const blocked = () => {
      throw new DOMException('Storage blocked', 'SecurityError')
    }
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked })
    const { app } = await navigation()
    try {
      expect(app.get('.cryptotron-app').attributes('data-theme')).toBe('cyber')
      await app.get('.crt-toggle-btn').trigger('click')
      expect(app.find('.crt-overlay').exists()).toBe(false)
      await app.get('footer .tool').trigger('click')
      const input = app.get('input[aria-label="command"]')
      await input.setValue('theme amber')
      await input.trigger('keydown', { key: 'Enter' })
      expect(app.get('.cryptotron-app').attributes('data-theme')).toBe('amber')
      expect(app.get('[role=status]').text()).toContain('Browser storage unavailable')
    } finally {
      app.unmount()
    }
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
    const commands = useCommands(
      workspace,
      async (id) => (workspace.active = id),
      vi.fn(),
      vi.fn(),
      vi.fn(),
    )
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
    const commands = useCommands(
      workspace,
      async (id) => (workspace.active = id),
      vi.fn(),
      vi.fn(),
      vi.fn(),
    )
    commands.show('command')
    await commands.execute('split vigenere')
    expect(workspace.active).toBe('vigenere')
    expect(workspace.splitIds).toEqual(['caesar', 'vigenere'])
    expect(commands.history.value).toEqual(['split vigenere'])
    await commands.execute('zoom')
    expect(workspace.zoom).toBe(true)
    await commands.execute('theme amber')
    expect(workspace.theme).toBe('amber')
  })
  async function navigation() {
    const router = createRouter({ history: createMemoryHistory(), routes: routes() })
    await router.push('/')
    const app = mount(App, {
      attachTo: document.body,
      global: {
        plugins: [router],
        stubs: { LabDialog: { template: '<div><slot /></div>' }, VueFlow: true },
      },
    })
    const run = async (text: string) => {
      await app.get('footer .tool').trigger('click')
      const input = app.get('input[aria-label="command"]')
      await input.setValue(text)
      await input.trigger('keydown', { key: 'Enter' })
      await flushPromises()
    }
    const command = async (text: string) => {
      await run(text)
      await vi.waitFor(
        () => expect(router.currentRoute.value.path).toBe('/' + text.split(' ')[1]),
        { timeout: 3000 },
      )
    }
    const menu = async () => {
      await app.get('.current').trigger('keydown', { key: ' ' })
      return app.get('.choices')
    }
    const space = async (key: string) => {
      const choices = await menu()
      await choices.trigger('keydown', { key })
      await flushPromises()
    }
    const visible = () =>
      app
        .findAll('.session-pane')
        .filter((pane) => pane.isVisible())
        .map((pane) => pane.attributes('aria-label'))
    const current = () => app.get('.current').attributes('aria-label')
    return { app, router, command, run, space, menu, visible, current }
  }
  const canLeave = () => window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
  it('leaves modified browser shortcuts available in the sidebar', async () => {
    const { app } = await navigation()
    try {
      const toggle = app.get('.hamburger-button')
      for (const link of app.findAll<HTMLElement>('nav.nav-overlay a'))
        link.element.scrollIntoView = vi.fn()
      await toggle.trigger('click')
      for (const modifier of ['ctrlKey', 'metaKey']) {
        const find = new KeyboardEvent('keydown', { key: 'f', [modifier]: true, cancelable: true })
        expect(toggle.element.dispatchEvent(find)).toBe(true)
      }
      await toggle.trigger('keydown', { key: 'm', altKey: true })
      expect(toggle.attributes('aria-expanded')).toBe('false')
    } finally {
      app.unmount()
    }
  })
  it('reserves Space for native controls and opens the leader from the card', async () => {
    const { app, command } = await navigation()
    try {
      await command('open caesar')
      const card = app.get('.current .cipher-content')
      await card.trigger('keydown', { key: '2' })
      for (const selector of ['summary', '.cipher-button', '.copy-button svg']) {
        const event = new KeyboardEvent('keydown', { key: ' ', cancelable: true })
        expect(card.get(selector).element.dispatchEvent(event)).toBe(true)
        expect(app.find('.deck').exists()).toBe(false)
      }
      await card.trigger('keydown', { key: ' ' })
      expect(app.find('.choices').exists()).toBe(true)
    } finally {
      app.unmount()
    }
  })
  it('ignores IME confirmation until Enter is pressed after composition', async () => {
    const { app, command, current } = await navigation()
    try {
      await command('open caesar')
      await app.get('footer .tool').trigger('click')
      const input = app.get('input[aria-label="command"]')
      await input.setValue('rename 夜')
      await input.trigger('keydown', { key: 'Enter', isComposing: true })
      await flushPromises()
      expect(app.find('.deck').exists()).toBe(true)
      expect(current()).toBe('Caesar')
      await input.trigger('keydown', { key: 'Enter' })
      await flushPromises()
      expect(current()).toBe('夜')
    } finally {
      app.unmount()
    }
  })
  it('allows native Enter on a focused result even if another is hovered', async () => {
    const { app, router } = await navigation()
    try {
      const [first, second] = app.findAll<HTMLButtonElement>('.catalog .list button')
      first.element.focus()
      await second.trigger('pointerenter')
      const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
      expect(first.element.dispatchEvent(enter)).toBe(true)
      expect(router.currentRoute.value.path).toBe('/')
      const search = app.get('input[type=search]')
      await search.setValue('affine')
      await search.trigger('keydown', { key: 'Enter' })
      await flushPromises()
      expect(router.currentRoute.value.path).toBe('/affine')
    } finally {
      app.unmount()
    }
  })
  it('keeps shortcuts in the card after switching away from a focused button', async () => {
    const { app, command } = await navigation()
    try {
      await command('open caesar')
      const card = app.get('.current .cipher-content')
      await card.trigger('keydown', { key: '2' })
      const clear = card.get<HTMLButtonElement>('.tab-panel.active .secondary')
      clear.element.focus()
      await clear.trigger('keydown', { key: '3' })
      expect(document.activeElement?.closest('[inert]')).toBeNull()
      document.activeElement?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'i', bubbles: true }),
      )
      await nextTick()
      expect(document.activeElement).toBe(card.get('.tab-panel.active .cipher-textarea').element)
    } finally {
      app.unmount()
    }
  })
  it('warns before leaving only while unsaved cipher drafts exist', async () => {
    const { app, command, space } = await navigation()
    try {
      await command('open caesar')
      await app.get('.current .cipher-content').trigger('keydown', { key: '2' })
      expect(canLeave()).toBe(true)
      const field = app.get('.current textarea')
      await field.setValue('HELLO')
      expect(canLeave()).toBe(false)
      await field.setValue('')
      expect(canLeave()).toBe(true)
      await app.get('.current input[type=number]').setValue('7')
      expect(canLeave()).toBe(false)
      await command('open affine')
      expect(canLeave()).toBe(false)
      await space('s')
      const remember = app.get('input[type=checkbox]')
      await remember.setValue(true)
      expect(canLeave()).toBe(true)
      await remember.setValue(false)
      expect(canLeave()).toBe(false)
    } finally {
      app.unmount()
    }
    expect(canLeave()).toBe(true)
  })
  it.each([false, true])(
    'warns on reload for Intercepts progress with session restoration set to %s',
    async (remember) => {
      const { app, command, space, run } = await navigation()
      try {
        await command('open intercepts')
        if (remember) {
          await space('s')
          await app.get('input[type=checkbox]').setValue(true)
          await app.get('.deck header button').trigger('click')
        }
        expect(canLeave()).toBe(true)
        const guess = app.get('.current select')
        await guess.setValue('Caesar')
        expect(canLeave()).toBe(false)
        await guess.setValue('')
        expect(canLeave()).toBe(true)
        const answer = app.get('.current input')
        await answer.setValue('MEET')
        expect(canLeave()).toBe(false)
        await command('open caesar')
        expect(canLeave()).toBe(false)
        if (remember) expect(readDrafts()?.intercepts).toEqual({ label: 'Intercepts' })
        await command('open intercepts')
        await run('q!')
        expect(canLeave()).toBe(true)
      } finally {
        app.unmount()
      }
    },
  )
  it('warns before leaving when a session save fails', async () => {
    const { app, command, space } = await navigation()
    const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Full', 'QuotaExceededError')
    })
    try {
      await command('open caesar')
      await app.get('.current textarea').setValue('HELLO')
      await space('s')
      await app.get('input[type=checkbox]').setValue(true)
      expect(canLeave()).toBe(false)
    } finally {
      write.mockRestore()
      app.unmount()
    }
  })
  it('leaves scrolling keys to the Builder output and keeps node navigation and Space', async () => {
    const { app, command, run } = await navigation()
    try {
      await command('open builder')
      await run('chain caesar | rail-fence')
      const builder = app.get('.current main')
      const [first, second] = builder.findAll<HTMLButtonElement>('.chain button')
      first.element.focus()
      await first.trigger('keydown', { key: 'ArrowDown' })
      await nextTick()
      expect(document.activeElement).toBe(second.element)

      const output = builder.get<HTMLElement>('.output-area')
      output.element.focus()
      for (const key of ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown']) {
        const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
        expect(output.element.dispatchEvent(event)).toBe(true)
        await nextTick()
        expect(document.activeElement).toBe(output.element)
        expect(second.attributes('aria-pressed')).toBe('true')
      }
      await output.trigger('keydown', { key: ' ' })
      expect(app.find('.choices').exists()).toBe(true)
    } finally {
      app.unmount()
    }
  })
  it('interrupts gg when an arrow scrolls the Builder output', async () => {
    const { app, command, run } = await navigation()
    try {
      await command('open builder')
      await run('chain caesar | rail-fence')
      const [first, second] = app.findAll('.current .chain button')
      await second.trigger('click')
      const output = app.get<HTMLElement>('.current .output-area')
      output.element.focus()
      vi.useFakeTimers({ toFake: ['Date'] })
      for (const key of ['g', 'ArrowDown', 'g']) await output.trigger('keydown', { key })
      await nextTick()
      expect(second.attributes('aria-pressed')).toBe('true')
      expect(document.activeElement).toBe(output.element)
      await output.trigger('keydown', { key: 'g' })
      await nextTick()
      expect(document.activeElement).toBe(first.element)
    } finally {
      vi.useRealTimers()
      app.unmount()
    }
  })
  it('warns before leaving an edited chain until the edit is undone', async () => {
    const { app, command } = await navigation()
    try {
      await command('open builder')
      const builder = app.get('.current main')
      expect(canLeave()).toBe(true)
      await builder.trigger('keydown', { key: 'd' })
      await builder.trigger('keydown', { key: 'd' })
      expect(canLeave()).toBe(false)
      await builder.trigger('keydown', { key: 'u' })
      expect(canLeave()).toBe(true)
    } finally {
      app.unmount()
    }
  })
  it('closes the active session, prefers the next pane and leaves Home available', async () => {
    const { app, command, run, space, menu, visible, current, router } = await navigation()
    try {
      await command('open bacon')
      await command('open caesar')
      await command('split affine')
      await command('split vigenere')
      await space('h')
      await space('q')
      expect(current()).toBe('Vigenère')
      expect(visible()).toEqual(['Caesar', 'Vigenère'])
      await space('z')
      await run('close')
      expect(current()).toBe('Caesar')
      expect(app.find('#app-content.split').exists()).toBe(false)
      await run('q')
      expect(current()).toBe("Bacon's encoding")
      await space('q')
      expect(router.currentRoute.value.path).toBe('/')
      expect(app.find('.windows').exists()).toBe(false)
      expect((await menu()).text()).not.toContain('Close session')
    } finally {
      app.unmount()
    }
  })
  it('protects cipher work until confirmed and accepts an explicit :q!', async () => {
    const { app, command, run, space, current } = await navigation()
    try {
      await command('open caesar')
      await command('split affine')
      await app.get('.current textarea').setValue('HELLO')
      await space('q')
      const dialog = app.get('.close-session')
      expect(dialog.text()).toContain('Affine')
      await dialog.trigger('keydown', { key: 'y', ctrlKey: true })
      expect(app.find('.close-session').exists()).toBe(true)
      await dialog.trigger('keydown', { key: 'n' })
      expect(app.find('.close-session').exists()).toBe(false)
      expect(app.get<HTMLTextAreaElement>('.current textarea').element.value).toBe('HELLO')
      await run('q')
      await app.get('.close-session').trigger('keydown', { key: 'y' })
      await flushPromises()
      expect(current()).toBe('Caesar')
      await app.get('.current input[type=number]').setValue('7')
      await run('close')
      await app.get('.close-session button[autofocus]').trigger('click')
      expect(current()).toBe('Caesar')
      await run('q! extra')
      expect(current()).toBe('Caesar')
      await run('q!')
      expect(app.find('.close-session').exists()).toBe(false)
      expect(app.find('.windows').exists()).toBe(false)
    } finally {
      app.unmount()
    }
  })
  it('closes only the focused picker row and protects saved drafts on click and d', async () => {
    const { app, command, space, current } = await navigation()
    try {
      await command('open caesar')
      await app.get('.current textarea').setValue('KEEP')
      await command('open affine')
      await space('s')
      const picker = app.get('.deck')
      await picker.get('input[type=checkbox]').setValue(true)
      await picker.get('input[aria-label="Active session name"]').trigger('keydown', { key: 'd' })
      expect(app.findAll('.windows button')).toHaveLength(2)
      await picker.trigger('keydown', { key: 'k' })
      const row = picker.get('[aria-pressed="false"]')
      expect(document.activeElement).toBe(row.element)
      await row.trigger('keydown', { key: 'd', repeat: true })
      expect(app.find('.close-session').exists()).toBe(false)
      await row.trigger('keydown', { key: 'd' })
      expect(app.get('.close-session').text()).toContain('Caesar')
      await app.get('.close-session').trigger('keydown', { key: 'n' })
      expect(readDrafts()?.caesar.encrypt).toBe('KEEP')
      await picker.get('[aria-label="Close Caesar"]').trigger('click')
      await app.get('.close-session .danger').trigger('click')
      await flushPromises()
      expect(current()).toBe('Affine')
      expect(readDrafts()?.caesar).toBeUndefined()
      expect(document.activeElement?.textContent).toContain('Affine')
      await picker.get('[aria-pressed="true"]').trigger('keydown', { key: 'd' })
      await flushPromises()
      expect(app.find('.windows').exists()).toBe(false)
      expect(app.find('.deck').exists()).toBe(false)
    } finally {
      app.unmount()
    }
  })
  it('keeps Home open and checks restored work before closing an unopened session', async () => {
    localStorage.setItem(
      'cryptotron.sessions.v1',
      JSON.stringify({ caesar: { label: 'Night shift', decrypt: 'KHOOR' } }),
    )
    const { app, run, space, router } = await navigation()
    try {
      await run('q!')
      expect(router.currentRoute.value.path).toBe('/')
      expect(readDrafts()?.caesar.decrypt).toBe('KHOOR')
      await space('s')
      await app.get('[aria-label="Close Night shift"]').trigger('click')
      expect(app.get('.close-session').text()).toContain('Night shift')
      await app.get('.close-session').trigger('keydown', { key: 'y' })
      await flushPromises()
      expect(readDrafts()).toEqual({})
      expect(app.find('.deck').exists()).toBe(false)
      expect(app.get('.current .library').isVisible()).toBe(true)
    } finally {
      app.unmount()
    }
  })
  it('guards edited chains and in-progress Intercepts answers', async () => {
    const { app, command, space } = await navigation()
    try {
      await command('open builder')
      const builder = app.get('.current main')
      await builder.trigger('keydown', { key: 'd' })
      await builder.trigger('keydown', { key: 'd' })
      await space('q')
      await app.get('.close-session').trigger('keydown', { key: 'n' })
      await command('open intercepts')
      await app.get('.current input').setValue('MEET')
      await space('q')
      expect(app.find('.close-session').exists()).toBe(true)
    } finally {
      app.unmount()
    }
  })
  it('keeps pane movement separate from numbered session navigation', async () => {
    const { app, command, space, visible, current } = await navigation()
    try {
      await command('open bacon')
      await command('open caesar')
      await command('split affine')
      await command('split vigenere')
      const group = ['Caesar', 'Affine', 'Vigenère']
      expect(visible()).toEqual(group)
      expect(app.findAll('.windows kbd').map((key) => key.text())).toEqual(['1', '2', '3', '4'])
      await space('l')
      expect(current()).toBe('Caesar')
      await space('h')
      expect(current()).toBe('Vigenère')
      await space('h')
      expect(current()).toBe('Affine')
      await space('l')
      expect(current()).toBe('Vigenère')
      await space('n')
      expect(visible()).toEqual(["Bacon's encoding"])
      await space('p')
      expect(current()).toBe('Vigenère')
      expect(visible()).toEqual(group)
      await space('3')
      expect(current()).toBe('Affine')
      await space('z')
      expect(visible()).toEqual(['Affine'])
      await space('z')
      expect(visible()).toEqual(group)
      await space('s')
      const picker = app.get('.deck')
      await picker.trigger('keydown', { key: 'j' })
      expect(document.activeElement?.textContent).toContain('Vigenère')
      await picker.trigger('keydown', { key: 'k' })
      expect(document.activeElement?.textContent).toContain('Affine')
      await picker.get('[aria-label="Close Affine"]').trigger('click')
      await flushPromises()
      expect(visible()).toEqual(['Caesar', 'Vigenère'])
      expect(current()).toBe('Vigenère')
      await app.get('.current').trigger('keydown', { key: 'Escape' })
      expect(visible()).toEqual(['Vigenère'])
      await space('1')
      expect(current()).toBe("Bacon's encoding")
      await space('2')
      expect(visible()).toEqual(['Caesar'])
    } finally {
      app.unmount()
    }
  })
  it('focuses input, key and output directly and leaves browser shortcuts alone', async () => {
    const { app, command } = await navigation()
    try {
      await command('open caesar')
      await command('split affine')
      const card = app.get('.current .cipher-content')
      for (const modifier of ['ctrlKey', 'metaKey']) {
        const closeTab = new KeyboardEvent('keydown', {
          key: 'w',
          [modifier]: true,
          bubbles: true,
          cancelable: true,
        })
        expect(card.element.dispatchEvent(closeTab)).toBe(true)
      }
      for (const tab of ['2', '3']) {
        await card.trigger('keydown', { key: tab })
        for (const [key, selector] of [
          ['i', '.cipher-textarea'],
          ['k', 'details select'],
          ['o', '.result .output-area'],
        ]) {
          await card.trigger('keydown', { key })
          await flushPromises()
          const field = card.get('.tab-panel.active ' + selector)
          expect(document.activeElement).toBe(field.element)
          if (key !== 'o') {
            await field.trigger('keydown', { key: 'o' })
            expect(document.activeElement).toBe(field.element)
            await field.trigger('keydown', { key: 'Escape' })
          }
        }
      }
    } finally {
      app.unmount()
    }
  })
  it('switches panes with Space h/l and keeps Alt+h for Home', async () => {
    const { app, router, command, menu, visible } = await navigation()
    try {
      const windows = await menu()
      expect(windows.text()).toContain('Previous session')
      expect(windows.text()).toContain('Next session')
      expect(windows.text()).not.toContain('Window')
      await app.get('.deck header button').trigger('click')

      await command('split caesar')
      await app.get('.current textarea').setValue('ROMAN')
      await command('split affine')
      await app.get('.current textarea').setValue('LINEAR')

      for (const [key, target, draft] of [
        ['h', 'Caesar', 'ROMAN'],
        ['l', 'Affine', 'LINEAR'],
      ]) {
        const choices = await menu()
        expect(app.get('.choices').text()).toContain('Switch panes → ' + target)
        expect(
          choices
            .get('.switcher')
            .findAll('kbd')
            .map((k) => k.text()),
        ).toEqual(['h', 'l'])
        await choices.trigger('keydown', { key })
        await flushPromises()
        expect(visible()).toEqual(['Caesar', 'Affine'])
        expect(app.get('.current').attributes('aria-label')).toBe(target)
        expect(app.get('.current').element.contains(document.activeElement)).toBe(true)
        expect(app.get<HTMLTextAreaElement>('.current textarea').element.value).toBe(draft)
      }
      const unbound = new KeyboardEvent('keydown', { key: 'l', altKey: true, cancelable: true })
      expect(app.get('.current').element.dispatchEvent(unbound)).toBe(true)
      await app.get('.current').trigger('keydown', { key: 'h', altKey: true })
      await flushPromises()
      expect(router.currentRoute.value.path).toBe('/')
    } finally {
      app.unmount()
    }
  })
  it('accepts ceasar as a command alias for Caesar', () => {
    expect(resolveId('ceasar')).toBe('caesar')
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
    const saved = readDrafts()!
    expect(saved.caesar).not.toHaveProperty('lastUsed')
    saved.caesar.lastUsed = 123
    localStorage.setItem('cryptotron.sessions.v1', JSON.stringify(saved))
    app = start()
    await flushPromises()
    expect(app.get('.current').attributes('aria-label')).toBe('Night shift')
    expect(app.get<HTMLTextAreaElement>('.current textarea').element.value).toBe('WORLD')
    expect(app.get<HTMLInputElement>('.current input[type=number]').element.value).toBe('7')
    // Save while Caesar is still unopened. Opening it can replace the restored draft.
    await app.get('.current textarea').setValue('WORLDS')
    await flushPromises()
    const resaved = readDrafts()!
    expect(resaved.caesar.encrypt).toBe('HELLO')
    expect(resaved.caesar).not.toHaveProperty('lastUsed')
    await router.push('/caesar')
    await flushPromises()
    expect(app.get<HTMLTextAreaElement>('.current textarea').element.value).toBe('HELLO')
    expect(app.get<HTMLInputElement>('.current input[type=number]').element.value).toBe('3')
    await router.push('/')
    await flushPromises()
    expect(app.get('.library').text()).not.toContain('Night shift')
    const sessions = app.findAll('header .windows button')
    expect(sessions).toHaveLength(2)
    expect(sessions[1].text()).toContain('Night shift')
    await sessions[1].trigger('click')
    await flushPromises()
    expect(app.get('.current').attributes('aria-label')).toBe('Night shift')
    expect(app.get<HTMLTextAreaElement>('.current textarea').element.value).toBe('WORLDS')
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
