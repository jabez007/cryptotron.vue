import { flushPromises, mount } from '@vue/test-utils'
import { h } from 'vue'
import { afterEach, beforeEach, expect, it, onTestFinished, vi } from 'vitest'
import CipherCard from '@/components/CipherCard.vue'
import CipherOutput from '@/components/CipherOutput.vue'
import Affine from '@/views/AffineView.vue'
import Polybius from '@/views/PolybiusView.vue'
import Bacon from '@/views/BaconView.vue'
import KeyCaesar from '@/components/keys/KeyCaesar.vue'
import CipherTransformation from '@/components/CipherTransformation.vue'
import { affine, caesar, vigenere } from '@jabez007/cryptotron.js/lite'

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function card(slots: { encryptOutput?: string } = {}) {
  return mount(CipherCard, {
    attachTo: document.body,
    slots,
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

it('puts the output box in the tab order and skips its wrapper', async () => {
  const view = card()
  onTestFinished(() => view.unmount())
  await view.trigger('keydown', { key: 'o' })
  const result = view.get<HTMLElement>('.tab-panel.active .result')
  const output = result.get<HTMLElement>('.output-area')
  expect(result.element.tabIndex).toBe(-1)
  expect(output.element.tabIndex).toBe(0)
  expect(document.activeElement).toBe(output.element)
})

it('falls back to the result pane for custom output without an output box', async () => {
  const view = card({ encryptOutput: '<p>Custom result</p>' })
  onTestFinished(() => view.unmount())
  await view.trigger('keydown', { key: 'o' })
  expect(document.activeElement).toBe(view.get('.tab-panel.active .result').element)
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

function recoveryCard() {
  vi.useFakeTimers()
  const crackAlgorithm = vi.fn(() => ({ key: { shift: 3 }, plaintext: 'HELLO' }))
  const view = mount(CipherCard, {
    props: {
      title: 'Caesar',
      cipherKey: { shift: 13 },
      encryptAlgorithm: () => () => '',
      decryptAlgorithm: () => () => 'DECRYPTED',
      crackAlgorithm,
      'onUpdate:cipherKey': (cipherKey: object) => view.setProps({ cipherKey }),
    },
    slots: { cipherKey: () => h(KeyCaesar, { cipherKey: { shift: 13 } }) },
  })
  const start = async () => {
    await view.trigger('keydown', { key: '3' })
    await view.get('.tab-panel.active .cipher-textarea').setValue('KHOOR')
    await view.trigger('keydown', { key: 'c' })
  }
  return { view, start, crackAlgorithm }
}

it('clears the recovery badge when validation rejects a subsequent decrypt', async () => {
  const { view, start } = recoveryCard()
  await start()
  await vi.runOnlyPendingTimersAsync()
  expect(view.find('.recovered').exists()).toBe(true)
  expect(view.get('.tab-panel.active .terminal-text').text()).toBe('HELLO')
  await view.get('.tab-panel.active input[type=number]').setValue('26')
  await view.trigger('keydown', { key: 'd' })
  expect(view.text()).toContain('Correct the key first')
  expect(view.find('.recovered').exists()).toBe(false)
  expect(view.get('.tab-panel.active .terminal-text').text()).toBe('')
  view.unmount()
})

it('cancels pending key recovery when ciphertext is cleared', async () => {
  const { view, start, crackAlgorithm } = recoveryCard()
  await start()
  await view.trigger('keydown', { key: 'x' })
  await vi.runOnlyPendingTimersAsync()
  expect(crackAlgorithm).not.toHaveBeenCalled()
  expect(view.emitted('update:cipherKey')).toBeUndefined()
  expect(view.find('.recovered').exists()).toBe(false)
  expect(view.text()).not.toContain('HELLO')
  await start()
  await vi.runOnlyPendingTimersAsync()
  expect(view.find('.recovered').exists()).toBe(true)
  view.unmount()
})

it('discards a recovered result if input changes before the key update completes', async () => {
  const { view, start } = recoveryCard()
  await start()
  vi.runOnlyPendingTimers()
  await view.get('.tab-panel.active .cipher-textarea').setValue('NEW')
  await view.vm.$nextTick()
  expect(view.find('.recovered').exists()).toBe(false)
  expect(view.text()).not.toContain('HELLO')
  view.unmount()
})

it.each([
  { type: 'caesar', config: { shift: 1 }, last: 'C' },
  { type: 'affine', config: { alpha: 5, beta: 1 }, last: 'G' },
] as const)('shows only letters transformed by $type', async ({ type, config, last }) => {
  const encrypt = type === 'caesar' ? caesar.encrypt(config) : affine.encrypt(config)
  const plain = 'aßB'
  const encoded = encrypt(plain)
  expect(encoded).toBe('bß' + last)
  const view = mount(CipherTransformation, {
    props: { type, config, plain, encoded, reverse: false },
  })
  expect(view.get('.toolbar').text()).toContain('1 / 2')
  expect(view.get('.pair').text()).toBe('A → B')
  await view.get('[aria-keyshortcuts=n]').trigger('click')
  expect(view.get('.pair').text()).toBe('B → ' + last)
  await view.setProps({ plain: 'ß', encoded: encrypt('ß') })
  expect(view.find('.visual').exists()).toBe(false)
  view.unmount()
})

it.each([
  ['AßA', 'BC'],
  ['AA', 'BßC'],
  ['AA', 'BC'],
])('matches Vigenère shifts for %s with key %s', async (plain, keyword) => {
  const config = { keyword }
  const encoded = vigenere.encrypt(config)(plain)
  const view = mount(CipherTransformation, {
    props: { type: 'vigenere', config, plain, encoded, reverse: false },
  })
  expect(view.get('.pair').text()).toBe('A → B')
  expect(view.get('.toolbar').text()).toContain('1 / 2')
  await view.get('[aria-keyshortcuts=n]').trigger('click')
  expect(view.get('.pair').text()).toBe('A → C')
  expect(view.get('.toolbar').text()).toContain('Key C')
  view.unmount()
})

function fallbackClipboard() {
  vi.stubGlobal('navigator', {})
  const copy = vi.fn(() => true)
  document.execCommand = copy
  onTestFinished(() => {
    Reflect.deleteProperty(document, 'execCommand')
  })
  return copy
}

it('copies the complete result using the available clipboard API', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  vi.stubGlobal('isSecureContext', true)
  const view = mount(CipherOutput, { props: { label: 'Output', text: 'RESULT' } })
  await view.get('.copy-button').trigger('click')
  await flushPromises()
  expect(writeText).toHaveBeenCalledWith('RESULT')
  expect(view.text()).toContain('Copied!')
  view.unmount()
})

it('selects the result for legacy copy and removes the temporary field', async () => {
  const copy = fallbackClipboard()
  copy.mockImplementation(() => {
    const field = document.activeElement as HTMLTextAreaElement
    return field.value.slice(field.selectionStart, field.selectionEnd) === 'RESULT'
  })
  const view = mount(CipherOutput, { props: { label: 'Output', text: 'RESULT' } })
  await view.get('.copy-button').trigger('click')
  await flushPromises()
  expect(copy).toHaveBeenCalledWith('copy')
  expect(copy).toHaveReturnedWith(true)
  expect(document.querySelector('textarea')).toBeNull()
  expect(view.text()).toContain('Copied!')
  view.unmount()
})

it('does not indicate success when the fallback rejects copy', async () => {
  const copy = fallbackClipboard()
  copy.mockReturnValue(false)
  const view = mount(CipherOutput, { props: { label: 'Output', text: 'RESULT' } })
  await view.get('.copy-button').trigger('click')
  await flushPromises()
  expect(copy).toHaveBeenCalledWith('copy')
  expect(view.text()).not.toContain('Copied!')
  expect(view.text()).toContain('Copy failed')
  view.unmount()
})

it('only exports Bacon carriers while the preview is valid', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  vi.stubGlobal('isSecureContext', true)
  const view = mount(Bacon)
  const press = (key: string) => view.get('.cipher-content').trigger('keydown', { key })
  await press('2')
  const message = view.get('.cipher-textarea')
  const cover = view.get('.configuration textarea')
  const copy = view.get<HTMLButtonElement>('.copy-button')
  await message.setValue('a')
  await cover.setValue('ABCDE')
  await press('e')
  await copy.trigger('click')
  expect(writeText).toHaveBeenCalledWith(expect.stringContaining('data-bacon-carriers="5"'))
  await cover.setValue('FGHIJ')
  expect(copy.element.disabled).toBe(true)
  await press('y')
  expect(writeText).toHaveBeenCalledTimes(1)
  await press('m')
  await press('e')
  await press('y')
  expect(writeText).toHaveBeenLastCalledWith(expect.stringContaining('BACON:CARRIERS=5'))
  await message.setValue('b')
  expect(copy.element.disabled).toBe(true)
  await press('e')
  expect(copy.element.disabled).toBe(false)
  await press('x')
  expect(copy.element.disabled).toBe(true)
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
