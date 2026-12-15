import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from '@/App.vue'
import { library, matches, movement } from '@/library'
import routes from '@/router/routes'

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
})
afterEach(() => {
  localStorage.clear()
  vi.unstubAllGlobals()
})

describe('workstation', () => {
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
    expect(matches('Polybius', 'plbs')).toBe(true)
    const move = movement()
    expect(move('G', 0, 13)).toBe(12)
    expect(move('g', 12, 13)).toBe(12)
    expect(move('g', 12, 13)).toBe(0)
    expect(library.find((item) => item.id === 'caesar')?.preview('HELLO')).toBe('URYYB')
  })
})
