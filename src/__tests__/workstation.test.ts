import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import CipherCard from '@/components/CipherCard.vue'
import CipherOutput from '@/components/CipherOutput.vue'
import Affine from '@/views/AffineView.vue'
import Polybius from '@/views/PolybiusView.vue'

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
})
afterEach(() => vi.unstubAllGlobals())

function card() {
  return mount(CipherCard, {
    attachTo: document.body,
    props: {
      title: 'Example',
      cipherKey: { shift: 1 },
      encryptAlgorithm: () => () => 'RESULT',
      decryptAlgorithm: () => () => 'DECRYPTED',
    },
  })
}

it('links paired key labels to the right control across tabs and duplicate panes', () => {
  const view = mount(
    {
      components: { Affine, Polybius },
      template: '<Affine /><Affine /><Polybius />',
    },
    { attachTo: document.body },
  )
  try {
    const editors = view.findAll('.configuration')
    expect(editors).toHaveLength(6)
    for (const editor of editors) {
      const fields = editor.findAll('.form-control')
      expect(fields).toHaveLength(2)
      for (const field of fields) {
        expect(field.get<HTMLLabelElement>('label').element.control).toBe(
          field.get('.cipher-input').element,
        )
      }
    }
  } finally {
    view.unmount()
  }
})

it('excludes inactive tabs from keyboard navigation', async () => {
  const view = card()
  expect(view.findAll('.tab-panel[inert]')).toHaveLength(2)
  await view.trigger('keydown', { key: '2' })
  expect(view.get('.tab-panel:not([inert])').text()).toContain('Encrypt')
  view.unmount()
})

it('synchronizes insert mode with focus, including pointer users', async () => {
  const view = card()
  await view.trigger('keydown', { key: '2' })
  view.get('textarea').element.focus()
  await view.vm.$nextTick()
  expect(view.attributes('data-vim-mode')).toBe('insert')
  view.get<HTMLButtonElement>('.cipher-button').element.focus()
  await view.vm.$nextTick()
  expect(view.attributes('data-vim-mode')).toBe('normal')
  view.unmount()
})

it('invalidates output when the key changes', async () => {
  const view = card()
  await view.trigger('keydown', { key: '2' })
  await view.get('textarea').setValue('input')
  await view.trigger('keydown', { key: 'e' })
  const result = view.findComponent(CipherOutput)
  expect(result.props('text')).toBe('RESULT')
  await view.setProps({ cipherKey: { shift: 2 } })
  expect(result.props('text')).toBe('')
  view.unmount()
})

it('shows the entire result immediately under reduced motion', () => {
  const view = mount(CipherOutput, { props: { label: 'Output', text: 'RESULT' } })
  expect(view.text()).toContain('RESULT')
  view.unmount()
})

it('catches up to elapsed time after a delayed frame', () => {
  vi.useFakeTimers()
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  const clock = vi.spyOn(performance, 'now').mockReturnValue(0)
  const view = mount(CipherOutput, { props: { label: 'Output', text: 'ABCDEFGHIJ' } })
  clock.mockReturnValue(500)
  vi.advanceTimersByTime(31)
  return view.vm
    .$nextTick()
    .then(() => {
      expect(view.text()).toContain('ABCDEFGHIJ')
    })
    .finally(() => {
      view.unmount()
      clock.mockRestore()
      vi.useRealTimers()
    })
})
