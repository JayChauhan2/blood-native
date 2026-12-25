import './hooks.mts'
import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'

const { DomFabric } = await import('../web/dom.ts')

class FakeElement {
  children: FakeElement[] = []
  parentElement: FakeElement | null = null
  dataset: Record<string, string> = {}
  style: Record<string, string> = {}
  slides: string[] = []
  finish = () => {}
  get isConnected(): boolean {
    return this.parentElement !== null
  }
  get firstElementChild(): FakeElement | null {
    return this.children[0] ?? null
  }
  get nextElementSibling(): FakeElement | null {
    return this.beside(1)
  }
  get previousElementSibling(): FakeElement | null {
    return this.beside(-1)
  }
  beside(step: number): FakeElement | null {
    const row = this.parentElement?.children ?? []
    return row[row.indexOf(this) + step] ?? null
  }
  insertBefore(child: FakeElement, before: FakeElement | null) {
    child.remove()
    child.parentElement = this
    this.children.splice(before ? this.children.indexOf(before) : this.children.length, 0, child)
  }
  remove() {
    this.parentElement?.children.splice(this.parentElement.children.indexOf(this), 1)
    this.parentElement = null
  }
  animate(frames: { transform: string }[]) {
    this.slides.push(frames.map((frame) => frame.transform).join(' to '))
    return { finished: new Promise<void>((done) => (this.finish = done)) }
  }
  setAttribute() {}
  removeAttribute() {}
  addEventListener() {}
}

const preview = (t: TestContext, calm: boolean) => {
  const page = { document: { createElement: () => new FakeElement() }, addEventListener: () => {}, matchMedia: () => ({ matches: calm }) }
  const before = Object.fromEntries(Object.keys(page).map((name) => [name, (globalThis as any)[name]]))
  Object.assign(globalThis, page)
  t.after(() => Object.assign(globalThis, before))
  const root = new FakeElement()
  const dom = new DomFabric(root as any, { top: 0, bottom: 0 })
  const screen = (tag: number, props = {}) => dom.createNode(tag, 'RNSScreen', 1, props, {})
  const stack = dom.createNode(1, 'RNSScreenStack', 1, {}, {})
  const home = screen(2)
  const show = (...screens: ReturnType<typeof screen>[]) => dom.completeRoot(1, [dom.cloneNodeWithNewChildren(stack, [home, ...screens])])
  show()
  return { screen, show, screens: () => root.children[0].children }
}

const SHEET = { stackPresentation: 'formSheet' }

test('screens and sheets slide in and out', async (t) => {
  for (const [props, away] of [[{}, 'translateX(100%)'], [SHEET, 'translateY(100%)']] as const) {
    const { screen, show, screens } = preview(t, false)
    show(screen(3, props))
    const added = screens()[1]
    assert.deepEqual(added.slides, [`${away} to none`])
    show()
    assert.deepEqual(added.slides, [`${away} to none`, `none to ${away}`])
    assert.equal(screens().length, 2)
    added.finish()
    await new Promise(setImmediate)
    assert.equal(screens().length, 1)
  }
})

test('screens and sheets come and go at once with less motion', (t) => {
  for (const props of [{}, SHEET]) {
    const { screen, show, screens } = preview(t, true)
    show(screen(3, props))
    const [home, added] = screens()
    assert.equal(screens().length, 2)
    show()
    assert.deepEqual(screens(), [home])
    assert.deepEqual([...home.slides, ...added.slides], [])
  }
})
