import { MarkerType, type Edge, type Node } from '@vue-flow/core'
import { availableCiphers, cipherLookup } from './constants'
import { isSteganographyType, validateSteganographyTopology, willCreateCycle } from './utils'

export type Graph = { nodes: Node[]; edges: Edge[] }
export type Direction = 'encrypt' | 'decrypt'
export type Step = { id: string; label: string; text: string }

export class ChainError extends Error {
  constructor(
    message: string,
    readonly nodeIds: string[],
    readonly edgeId?: string,
  ) {
    super(message)
  }
}

export function makeNode(type: string, id: string, label = ''): Node {
  const cipher = availableCiphers.find((item) => item.type === type)
  if (!cipher) throw Error('Unknown cipher: ' + type)
  const name = label || cipher.label
  return {
    id,
    label: name,
    position: { x: 0, y: 0 },
    data: { ...cipherLookup.get(type), type, label: name, cipherKey: { ...cipher.defaultKey } },
  }
}

export function link(source: string, target: string): Edge {
  return {
    id: JSON.stringify([source, target]),
    source,
    target,
    updatable: true,
    animated: true,
    markerEnd: MarkerType.ArrowClosed,
  }
}

export function sequence(list: Node[]): Graph {
  const nodes = list.map((node, i) => ({ ...node, position: { x: i * 215, y: 0 } }))
  const edges = nodes.slice(1).map((node, i) => link(nodes[i].id, node.id))
  const error = validateSteganographyTopology(nodes, edges)
  if (error)
    throw new ChainError(
      error,
      nodes.filter((n) => isSteganographyType(n.data.type)).map((n) => n.id),
    )
  return { nodes, edges }
}

export function validateEdge(graph: Graph, edge: Edge) {
  const { nodes, edges } = graph
  const from = nodes.find((node) => node.id === edge.source)
  const to = nodes.find((node) => node.id === edge.target)
  if (!from || !to) throw Error('Missing node for connection ' + edge.source + ' → ' + edge.target)
  const outgoing = edges.find((item) => item.source === edge.source)
  const incoming = edges.find((item) => item.target === edge.target)
  if (outgoing)
    throw new ChainError(
      from.label + ' already has an output connection.',
      [from.id, outgoing.target],
      outgoing.id,
    )
  if (incoming)
    throw new ChainError(
      to.label + ' already has an input connection.',
      [incoming.source, to.id],
      incoming.id,
    )
  if (
    willCreateCycle(edges, {
      source: edge.source,
      target: edge.target,
      sourceHandle: null,
      targetHandle: null,
    })
  )
    throw new ChainError(from.label + ' → ' + to.label + ' would create a loop.', [from.id, to.id])
  const error = validateSteganographyTopology(nodes, [...edges, edge])
  if (error) throw new ChainError(from.label + ' → ' + to.label + ' · ' + error, [from.id, to.id])
}

export function ordered({ nodes, edges }: Graph) {
  if (!nodes.length) throw Error('Add a cipher to begin.')
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const next = new Map(edges.map((edge) => [edge.source, edge.target]))
  const targets = new Set(edges.map((edge) => edge.target))
  const start = nodes.find((node) => !targets.has(node.id))
  let id = start?.id
  const result: Node[] = []
  while (id) {
    const node = byId.get(id)
    if (!node) throw Error('Invalid connection at ' + id)
    result.push(node)
    byId.delete(id)
    id = next.get(id)
  }
  if (byId.size || edges.length !== nodes.length - 1)
    throw new ChainError(
      'Connect ' + [...byId.values()].map((n) => n.label).join(', ') + ' into one chain.',
      [...byId.keys()],
    )
  return result
}

export function trace(graph: Graph, direction: Direction, input: string) {
  const nodes = ordered(graph)
  if (direction === 'decrypt') nodes.reverse()
  let text = input
  return nodes.map(({ id, label, data }): Step => {
    try {
      const transform = direction === 'encrypt' ? data.encryptAlgorithm : data.decryptAlgorithm
      text = transform(data.cipherKey)(text)
      return { id, label: String(label), text }
    } catch {
      throw new ChainError(
        'Check the key and input for ' +
          label +
          '.' +
          (data.type === 'bacon' ? ' Use lowercase letters and enough cover text.' : ''),
        [id],
      )
    }
  })
}

export function serialize({ nodes, edges }: Graph) {
  return JSON.stringify({
    nodes: nodes.map(({ id, label, position, data }) => ({
      id,
      label,
      position: { x: position.x, y: position.y },
      data: { type: data.type, label, cipherKey: data.cipherKey },
    })),
    edges: edges.map(({ id, source, target }) => ({ id, source, target })),
  })
}

export function deserialize(json: string): Graph {
  const data: Graph = JSON.parse(json)
  if (!Array.isArray(data.nodes) || !Array.isArray(data.edges)) throw Error('Invalid chain file.')
  const seen = new Set<string>()
  const nodes = data.nodes.map(({ id, label, data, position }) => {
    if (
      typeof id !== 'string' ||
      !id ||
      seen.has(id) ||
      !Number.isFinite(position.x) ||
      !Number.isFinite(position.y)
    )
      throw Error('Invalid or duplicate node.')
    seen.add(id)
    const node = makeNode(data.type, id, String(label || data.label || ''))
    node.position = { x: position.x, y: position.y }
    node.data.cipherKey = { ...node.data.cipherKey, ...data.cipherKey }
    return node
  })
  const error = validateSteganographyTopology(nodes, [])
  if (error) throw Error(error)
  const graph: Graph = { nodes, edges: [] }
  for (const edge of data.edges) {
    const connection = link(edge.source, edge.target)
    validateEdge(graph, connection)
    graph.edges.push(connection)
  }
  return graph
}
