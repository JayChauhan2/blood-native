import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import type { FakeNode } from './fake-native.mts'
import { openExample } from './open.mts'
import { Phone } from './phone.mts'

const { DomFabric } = await import('../web/dom.ts')

after(() => setTimeout(() => process.exit(), 300))

const words = (node: FakeNode): string => (node.view === 'RawText' ? node.props.text : node.children.map(words).join(''))

const height = (row: FakeNode): number => 30 + ((Number(words(row)) * 37) % 180)

const open = async (os: string, kind = 'feed') => {
  const app = await openExample('packages/blood-native/tests/chat', { os })
  if (kind === 'list') await app.tap('Even')
  app.fabric.height = height
  const phone = new Phone(app.fabric, () => app.node((node) => node.view === 'ScrollView')!, os)
  const go = async (button: string) => {
    await app.tap(button)
    phone.rest()
    return words((phone.first ?? phone.last)!)
  }
  return { phone, go }
}

for (const os of ['ios', 'android']) {
  for (const kind of ['feed', 'list']) {
    test(`${os}: a jump in a ${kind} never shows an empty screen`, async () => {
      const { phone, go } = await open(os, kind)
      assert.equal(await go('Load'), '9999')
      assert.equal(await go('First'), '0')
      assert.equal(await go('Middle'), '5000')
      phone.scroll(-40, 400)
      assert.equal(await go('Last'), '9999')
      assert.equal(await go('Send'), '10000')
      phone.scroll(-40, 400)
      assert.equal(await go('Send'), '10001')
    })
  }

  test(`${os}: the rows of a feed hold still while their heights are learned`, async () => {
    const { phone, go } = await open(os)
    await go('Load')
    await go('Middle')
    phone.scroll(-7, 400)
    phone.scroll(-120, 400)
    phone.scroll(120, 600)
    assert.ok(phone.rows < 30)
    if (phone.android) assert.equal(phone.stops, 0)
  })

  test(`${os}: a glide up over rows that were never drawn ends at the first one`, async () => {
    const { phone, go } = await open(os)
    await go('Load')
    await go('Near')
    phone.scroll(-120, 120)
    phone.late = 3
    phone.scroll(-30, 700)
    assert.equal(phone.offset, 0)
    assert.equal(words(phone.first!), '0')
  })
}

class FakeElement {
  children: FakeElement[] = []
  parentElement: FakeElement | null = null
  style: Record<string, string> = {}
  classList = { toggle() {} }
  scrollTop = 0
  get isConnected(): boolean {
    return this.parentElement !== null
  }
  get firstElementChild(): FakeElement | undefined {
    return this.children[0]
  }
  get lastElementChild(): FakeElement | undefined {
    return this.children.at(-1)
  }
  get nextElementSibling(): FakeElement | undefined {
    return this.parentElement?.children[this.parentElement.children.indexOf(this) + 1]
  }
  get height(): number {
    return parseFloat(this.style.height) || this.children.reduce((sum, child) => sum + child.height, 0)
  }
  getBoundingClientRect(): { top: number; bottom: number } {
    const above = this.parentElement?.children.slice(0, this.parentElement.children.indexOf(this)) ?? []
    const from = this.parentElement ? this.parentElement.getBoundingClientRect().top - this.parentElement.scrollTop : 0
    const top = above.reduce((sum, child) => sum + child.height, from)
    return { top, bottom: top + this.height }
  }
  insertBefore(child: FakeElement, before?: FakeElement) {
    child.parentElement = this
    this.children.splice(before ? this.children.indexOf(before) : this.children.length, 0, child)
  }
  removeAttribute() {}
  addEventListener() {}
}

test('the browser keeps the rows on the screen in place when a row above them grows', (t) => {
  const page = { document: { createElement: () => new FakeElement() }, addEventListener: () => {} }
  const before = { document: globalThis.document, addEventListener: globalThis.addEventListener }
  t.after(() => Object.assign(globalThis, before))
  Object.assign(globalThis, page)
  const root = new FakeElement()
  const dom = new DomFabric(root as any, { top: 0, bottom: 0 })
  const rows = [6, 8, 10].map((tag) => dom.createNode(tag, 'View', 1, { height: 100 }, {}))
  const content = dom.createNode(4, 'View', 1, {}, {})
  const list = dom.createNode(2, 'ScrollView', 1, { maintainVisibleContentPosition: { minIndexForVisible: 0 } }, {})
  const show = (heights: number[], props = {}) => {
    const sized = rows.map((row, at) => dom.cloneNodeWithNewProps(row, { height: heights[at] }))
    dom.completeRoot(1, [dom.cloneNodeWithNewChildrenAndProps(list, [dom.cloneNodeWithNewChildren(content, sized)], props)])
    return root.children[0]
  }
  show([100, 100, 100]).scrollTop = 150
  assert.equal(show([160, 100, 100]).scrollTop, 210)
  assert.equal(show([160, 300, 100]).scrollTop, 210)
  assert.equal(show([100, 300, 100], { maintainVisibleContentPosition: null }).scrollTop, 210)
})
