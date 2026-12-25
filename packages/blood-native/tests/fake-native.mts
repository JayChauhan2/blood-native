type Props = Record<string, any>
type Handler = (handle: object | null, type: string, event: object) => void

export interface FakeNode {
  tag: number
  view: string
  props: Props
  children: FakeNode[]
  handle: WeakRef<object>
  sealed: boolean
}

export type Match = (node: FakeNode) => unknown

export class FakeFabric {
  live = new Map<number, FakeNode>()
  commits: FakeNode[][] = []
  commands: { tag: number; name: string; args: unknown[] }[] = []
  calls = { createNode: 0, clone: 0 }
  handler: Handler | null = null
  roots = new Map<number, FakeNode[]>()
  animation: object | null = null
  height: (node: FakeNode) => number = () => 852

  createNode(tag: number, view: string, rootTag: number, props: Props, handle: object): FakeNode {
    this.calls.createNode++
    if (tag % 2) throw new Error(`odd tag ${tag}`)
    return { tag, view, props: clean({}, props), children: [], handle: new WeakRef(handle), sealed: false }
  }

  copy(node: FakeNode, children: FakeNode[] | null, props?: Props): FakeNode {
    this.calls.clone++
    return { ...node, props: props ? clean(node.props, props) : node.props, children: children ?? node.children, sealed: false }
  }

  cloneNodeWithNewProps(node: FakeNode, props: Props) {
    return this.copy(node, null, props)
  }

  cloneNodeWithNewChildren(node: FakeNode, children: FakeNode[]) {
    return this.copy(node, [...children])
  }

  cloneNodeWithNewChildrenAndProps(node: FakeNode, children: FakeNode[], props: Props) {
    return this.copy(node, [...children], props)
  }

  appendChild(parent: FakeNode, child: FakeNode) {
    if (parent.sealed) throw new Error('appendChild on a committed node')
    if (!child) throw new Error('appendChild without a child')
    parent.children.push(child)
  }

  createChildSet(): FakeNode[] {
    return []
  }

  appendChildToSet(set: FakeNode[], child: FakeNode) {
    set.push(child)
  }

  completeRoot(rootTag: number, set: FakeNode[]) {
    const seen = new Set<number>()
    const seal = (node: FakeNode) => {
      if (seen.has(node.tag)) throw new Error(`tag ${node.tag} is in the tree twice`)
      seen.add(node.tag)
      node.sealed = true
      node.children.forEach(seal)
    }
    set.forEach(seal)
    this.roots.set(rootTag, set)
    this.commits.push(set)
  }

  registerEventHandler(handler: Handler) {
    this.handler = handler
  }

  dispatchCommand(node: FakeNode, name: string, args: unknown[]) {
    this.commands.push({ tag: node.tag, name, args })
  }

  getBoundingClientRect(node: FakeNode) {
    return [0, 0, 393, this.height(node)]
  }

  configureNextLayoutAnimation(config: object, done: () => void) {
    this.animation = config
    done()
  }

  find(match: Match, rootTag = 1): FakeNode | null {
    const walk = (node: FakeNode): FakeNode | null => {
      if (match(node)) return node
      for (const child of node.children) {
        const found = walk(child)
        if (found) return found
      }
      return null
    }
    for (const node of this.roots.get(rootTag) ?? []) {
      const found = walk(node)
      if (found) return found
    }
    return null
  }

  text(rootTag = 1) {
    const out: string[] = []
    const walk = (node: FakeNode) => {
      if (node.view === 'RawText') out.push(node.props.text)
      node.children.forEach(walk)
    }
    ;(this.roots.get(rootTag) ?? []).forEach(walk)
    return out
  }

  sketch(rootTag = 1) {
    const lines: string[] = []
    const walk = (node: FakeNode, depth: number) => {
      const props = Object.fromEntries(Object.entries(node.props).sort(([a], [b]) => (a < b ? -1 : 1)))
      lines.push(`${'  '.repeat(depth)}${node.view} ${JSON.stringify(props)}`)
      node.children.forEach((child) => walk(child, depth + 1))
    }
    ;(this.roots.get(rootTag) ?? []).forEach((node) => walk(node, 0))
    return lines.join('\n')
  }

  send(node: FakeNode, type: string, event: object = {}) {
    this.handler!(node.handle.deref() ?? null, type, event)
  }

  touch(node: FakeNode, type: string, x = 10, y = 10) {
    const touch = { pageX: x, pageY: y, locationX: x, locationY: y, identifier: 0 }
    const down = type === 'topTouchStart' || type === 'topTouchMove'
    this.send(node, type, { ...touch, touches: down ? [touch] : [], changedTouches: [touch] })
  }
}

function clean(before: Props, change: Props) {
  const out = { ...before }
  for (const [key, value] of Object.entries(change)) {
    if (value === undefined) continue
    if (value === null) delete out[key]
    else out[key] = value
  }
  return out
}
