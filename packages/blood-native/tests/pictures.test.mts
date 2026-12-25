import './hooks.mts'
import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'

const { Browser } = await import('../web/browser.ts')
const { DomFabric } = await import('../web/dom.ts')

class FakeElement {
  children: FakeElement[] = []
  firstElementChild = null
  style: Record<string, string> = {}
  setAttribute() {}
  removeAttribute() {}
  insertBefore(child: FakeElement) {
    this.children = [child]
  }
  addEventListener() {}
}

const shown = (t: TestContext, name: string, pictures: string[]) => {
  const page = { document: { createElement: () => new FakeElement() }, addEventListener: () => {}, matchMedia: () => ({}) }
  const before = Object.fromEntries(Object.keys(page).map((key) => [key, (globalThis as any)[key]]))
  Object.assign(globalThis, page)
  t.after(() => Object.assign(globalThis, before))
  const root = new FakeElement()
  const dom = new DomFabric(root as any, { top: 0, bottom: 0 })
  const source = new Browser(root as any, 0, 0, pictures).asset(name)
  dom.completeRoot(1, [dom.createNode(1, 'Image', 1, { source }, {})])
  return root.children[0].style.backgroundImage
}

test('the browser chooses between the sharper files of a picture', (t) => {
  const pictures = ['map.png', 'map@2x.png', 'map@3x.png', 'pets/v1.dog.jpg', 'pets/v1.dog@3x.jpg']
  assert.equal(shown(t, 'map.png', pictures), 'image-set(url("assets/map.png") 1x, url("assets/map@2x.png") 2x, url("assets/map@3x.png") 3x)')
  assert.equal(shown(t, 'pets/v1.dog.jpg', pictures), 'image-set(url("assets/pets/v1.dog.jpg") 1x, url("assets/pets/v1.dog@3x.jpg") 3x)')
})

test('a picture without a sharper file is shown as it is', (t) => {
  assert.equal(shown(t, 'map.png', ['map.png', 'bigmap@2x.png']), 'url("assets/map.png")')
})
