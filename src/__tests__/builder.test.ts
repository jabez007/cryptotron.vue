import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import Builder from '@/views/BuilderView.vue'
import EditNode from '@/components/builder/ModalEditNode.vue'
import { link, makeNode, sequence, serialize, type Graph } from '@/components/builder/chain'
import { sessionKey } from '@/workspace'

const stubs = { VueFlow: true, LabDialog: { template: '<dialog open><slot /></dialog>' } }
beforeEach(() => vi.stubGlobal('matchMedia', () => ({ matches: true })))
afterEach(() => vi.unstubAllGlobals())

function builder(graph: Graph) {
  const session = { draft: { graph: serialize(graph) } }
  const view = mount(Builder, {
    global: { stubs, provide: { [sessionKey as symbol]: session } },
  })
  const button = (text: string) => view.findAll('button').find((b) => b.text().includes(text))!
  const saved = (): Graph => JSON.parse(session.draft.graph)
  return { view, button, saved }
}

const disconnected = () => ({
  nodes: ['c', 'b', 'a'].map((id) => makeNode('caesar', id, id)),
  edges: [link('a', 'b')],
})

it('preserves unrelated connections when deleting a detached node', async () => {
  const { view, button, saved } = builder(disconnected())
  await button('Delete node').trigger('click')
  expect(saved().edges).toMatchObject([{ source: 'a', target: 'b' }])
  expect(view.find('.chain button').text()).toContain('a')
  view.unmount()
})

it('prevents insertion and reordering until a disconnected chain is repaired', async () => {
  const { view, button } = builder(disconnected())
  expect(button('Later').element.disabled).toBe(true)
  expect(button('Add node').element.disabled).toBe(true)
  await view.trigger('keydown', { key: 'a' })
  expect(view.find('dialog').exists()).toBe(false)
  await button('Delete node').trigger('click')
  expect(button('Later').element.disabled).toBe(false)
  expect(button('Add node').element.disabled).toBe(false)
  view.unmount()
})

it('adds the first node and links the add and save labels to their fields', async () => {
  const { view, button, saved } = builder({ nodes: [], edges: [] })
  await button('Add node').trigger('click')
  const controls = () => view.findAll('dialog label').map((label) => label.element.control)
  expect(controls()).toEqual([view.get('dialog select').element, view.get('dialog input').element])
  await button('Add Node').trigger('click')
  expect(saved().nodes).toHaveLength(1)
  await button('Save').trigger('click')
  expect(controls()).toEqual([view.get('dialog input').element])
  view.unmount()
})

it('closes an editor from the previous graph when a file finishes loading', async () => {
  const { view, button, saved } = builder(sequence([makeNode('caesar', '1')]))
  let finish!: (json: string) => void
  const pending = new Promise<string>((resolve) => (finish = resolve))
  await view.trigger('drop', {
    dataTransfer: { files: [{ name: 'test.json', text: () => pending }] },
  })
  await button('Edit key').trigger('click')
  expect(view.find('dialog').exists()).toBe(true)
  finish(serialize(sequence([makeNode('rail-fence', '1')])))
  await flushPromises()
  expect(view.find('dialog').exists()).toBe(false)
  expect(saved().nodes[0].data.type).toBe('rail-fence')
  view.unmount()
})

it('only saves a structured key after the editor loads', async () => {
  const { view, button, saved } = builder(sequence([makeNode('caesar', '1')]))
  await button('Edit key').trigger('click')
  expect(button('Save Changes').element.disabled).toBe(true)
  expect(view.find('dialog textarea').exists()).toBe(false)
  await vi.waitFor(() => expect(view.find('dialog input').exists()).toBe(true))
  await view.get('dialog input').setValue('3')
  await button('Save Changes').trigger('click')
  expect(saved().nodes[0].data.cipherKey).toEqual({ shift: 3 })
  view.unmount()
})

it('keeps Save disabled when loading the key editor fails', async () => {
  const node = makeNode('caesar', '1')
  node.data.cipherKeyComponent = async () => {
    throw Error('load failed')
  }
  const view = mount(EditNode, { props: { isOpen: true, node }, global: { stubs } })
  await flushPromises()
  expect(view.get('[role=alert]').text()).toContain('unavailable')
  expect(view.get<HTMLButtonElement>('.cipher-button').element.disabled).toBe(true)
  expect(view.find('textarea').exists()).toBe(false)
  view.unmount()
})

it('records one undo per keyboard nudge or pointer drag', async () => {
  const { view, button, saved } = builder(sequence([makeNode('caesar', '1')]))
  const flow = view.getComponent({ name: 'VueFlow' })
  const move = async (from: number, x: number, dragging: boolean) => {
    const position = { x, y: 0 }
    flow.vm.$emit('nodes-change', [
      { type: 'position', id: '1', from: { x: from, y: 0 }, position, dragging },
    ])
    flow.vm.$emit('update:nodes', [{ ...makeNode('caesar', '1'), position }])
    await nextTick()
  }
  await move(0, 5, false)
  flow.vm.$emit('node-drag-start')
  await move(5, 15, true)
  await move(15, 35, true)
  flow.vm.$emit('nodes-change', [{ type: 'position', id: '1', dragging: false }])
  await button('Undo').trigger('click')
  expect(saved().nodes[0].position.x).toBe(5)
  await button('Undo').trigger('click')
  expect(saved().nodes[0].position.x).toBe(0)
  expect(button('Undo').element.disabled).toBe(true)
  view.unmount()
})
