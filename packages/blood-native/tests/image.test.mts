import './hooks.mts'
import assert from 'node:assert/strict'
import { test } from 'node:test'

const { DomFabric } = await import('../web/dom.ts')

test('a picture can change to center and back without changing its source', (t) => {
  const element = (tagName: string) => ({
    tagName,
    style: {} as Record<string, string>,
    children: [],
    attrs: new Map<string, string>(),
    setAttribute(name: string, value: string) { this.attrs.set(name, value) },
    removeAttribute(name: string) { this.attrs.delete(name) },
  })
  const root = {
    addEventListener() {},
    children: [] as ReturnType<typeof element>[],
    get firstElementChild() { return this.children[0] },
    insertBefore(child: ReturnType<typeof element>) { this.children.push(child) },
  }
  const previous = { document: globalThis.document, addEventListener: globalThis.addEventListener }
  t.after(() => { Object.assign(globalThis, previous) })
  Object.assign(globalThis, { document: { createElement: element }, addEventListener: () => {} })
  const dom = new DomFabric(root as unknown as HTMLElement, { top: 0, bottom: 0 })
  let picture = dom.createNode(2, 'Image', 1, { source: [{ uri: 'photo.jpg' }] }, {})
  dom.completeRoot(1, [picture])
  const image = root.children[0]
  for (const [resizeMode, fit] of [['center', 'scale-down'], ['cover', 'cover'], ['stretch', 'fill'], ['contain', 'contain']]) {
    picture = dom.cloneNodeWithNewProps(picture, { resizeMode })
    dom.completeRoot(1, [picture])
    assert.equal(image.style.objectFit, fit)
    assert.equal(image.tagName, 'img')
    assert.equal(image.attrs.get('src'), 'photo.jpg')
  }
  dom.completeRoot(1, [dom.cloneNodeWithNewProps(picture, { source: null })])
  assert.equal(image.attrs.has('src'), false)
})
