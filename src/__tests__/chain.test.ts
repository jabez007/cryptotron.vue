import { describe, it, expect } from 'vitest'
import {
  makeNode,
  trace,
  serialize,
  deserialize,
  sequence,
  ordered,
} from '@/components/builder/chain'

describe('chain debugger', () => {
  const example = () =>
    sequence([makeNode('caesar', 'a'), makeNode('rail-fence', 'b'), makeNode('caesar', 'c')])
  it('follows edge direction even when nodes and edges are shuffled', () => {
    const graph = example()
    graph.nodes.reverse()
    graph.edges.reverse()
    const loaded = deserialize(serialize(graph))
    const result = trace(loaded, 'encrypt', 'HELLO')
    expect(result.map((step) => step.text)).toEqual(['URYYB', 'UBRYY', 'HOELL'])
    expect(trace(loaded, 'decrypt', 'HOELL').map((step) => step.text)).toEqual([
      'UBRYY',
      'URYYB',
      'HELLO',
    ])
  })
  it('names detached nodes and supports standalone ciphers', () => {
    const graph = example()
    graph.edges.pop()
    expect(() => ordered(graph)).toThrow(/Connect Caesar/)
    expect(trace(sequence([graph.nodes[0]]), 'encrypt', 'ABC')[0].text).toBe('NOP')
  })
  it('prevents loops and misplaced steganography steps', () => {
    const graph = example()
    graph.edges.push({ id: 'loop', source: 'c', target: 'a' })
    expect(() => deserialize(serialize(graph))).toThrow(/loop/)
    expect(() => sequence([makeNode('bacon', 'a'), makeNode('caesar', 'b')])).toThrow(/last/)
  })
})
