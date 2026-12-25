import './hooks.mts'
import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'

const { Browser } = await import('../web/browser.ts')
const { DomFabric } = await import('../web/dom.ts')

class FakeElement {
  children: FakeElement[] = []
  firstElementChild = null
  style: Record<string, string> = {}
  attrs: Record<string, string> = {}
  setAttribute(name: string, value: string) {
    this.attrs[name] = value
  }
  removeAttribute(name: string) {
    delete this.attrs[name]
  }
  insertBefore(child: FakeElement) {
    this.children = [child]
  }
  addEventListener() {}
}

const shown = (t: TestContext, name: string, pictures: string[], resizeMode?: string) => {
  const page = { document: { createElement: () => new FakeElement() }, addEventListener: () => {}, matchMedia: () => ({}) }
  const before = Object.fromEntries(Object.keys(page).map((key) => [key, (globalThis as any)[key]]))
  Object.assign(globalThis, page)
  t.after(() => Object.assign(globalThis, before))
  const root = new FakeElement()
  const dom = new DomFabric(root as any, { top: 0, bottom: 0 })
  const source = new Browser(root as any, 0, 0, pictures).asset(name)
  dom.completeRoot(1, [dom.createNode(1, 'Image', 1, { source, resizeMode }, {})])
  return root.children[0].attrs
}

test('the browser chooses between the sharper files of a picture', (t) => {
  const pictures = ['map.png', 'map@2x.png', 'map@3x.png', 'pets/v1.dog.jpg', 'pets/v1.dog@3x.jpg', 'my dog.png', 'my dog@2x.png']
  assert.deepEqual(shown(t, 'map.png', pictures), { src: 'assets/map.png', srcset: 'assets/map.png 1x, assets/map@2x.png 2x, assets/map@3x.png 3x' })
  assert.deepEqual(shown(t, 'pets/v1.dog.jpg', pictures), { src: 'assets/pets/v1.dog.jpg', srcset: 'assets/pets/v1.dog.jpg 1x, assets/pets/v1.dog@3x.jpg 3x' })
  assert.deepEqual(shown(t, 'my dog.png', pictures), { src: 'assets/my dog.png', srcset: 'assets/my%20dog.png 1x, assets/my%20dog@2x.png 2x' })
})

test('a picture without a sharper file is shown as it is', (t) => {
  assert.deepEqual(shown(t, 'map.png', ['map.png', 'bigmap@2x.png']), { src: 'assets/map.png' })
})

test('a centered picture is drawn from the file that has its size', (t) => {
  assert.deepEqual(shown(t, 'map.png', ['map.png', 'map@2x.png'], 'center'), { src: 'assets/map.png' })
})
