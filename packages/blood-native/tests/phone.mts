import assert from 'node:assert/strict'
import type { FakeFabric, FakeNode } from './fake-native.mts'

interface Row {
  node: FakeNode
  top: number
  bottom: number
}

interface Page {
  rows: Row[]
  long: number
  wide: number
  holds: boolean
}

const SCREEN = 852
const GLIDE = 18
const GAP = 40

export class Phone {
  offset = 0
  stops = 0
  late = 0
  fabric: FakeFabric
  list: () => FakeNode
  android: boolean
  home: number
  private goal = 0
  private left = 0
  private waits = 0
  private ran: number
  private frames: (() => void)[] = []
  private page: Page
  private event: { y: number; page: Page }

  constructor(fabric: FakeFabric, list: () => FakeNode, os: string) {
    this.fabric = fabric
    this.list = list
    this.android = os === 'android'
    this.ran = fabric.commands.length
    this.page = this.layout()
    this.home = this.page.rows[0].top
    this.event = { y: 0, page: this.page }
    Object.assign(globalThis, { requestAnimationFrame: (run: () => void) => this.frames.push(run) })
  }

  get rows(): number {
    return this.page.rows.length
  }

  get first(): FakeNode | undefined {
    return this.page.rows.find((row) => Math.abs(row.top - this.offset - this.home) < 1)?.node
  }

  get last(): FakeNode | undefined {
    return this.page.long - this.offset - SCREEN < 1 ? this.page.rows.at(-1)?.node : undefined
  }

  scroll(by: number, frames: number): void {
    for (let i = 0; i < frames; i++) this.frame(by)
  }

  rest(): void {
    this.scroll(0, GLIDE + 3)
  }

  private frame(by: number): void {
    this.to(this.left > 0 ? this.offset + (this.goal - this.offset) / this.left-- : this.offset + by)
    this.tell(this.event)
    this.event = { y: this.offset, page: this.page }
    if (this.waits-- > 0) return
    this.waits = this.late
    this.mount()
    this.frames.splice(0).forEach((run) => run())
  }

  private tell({ y, page }: { y: number; page: Page }): void {
    const event = { contentOffset: { x: 0, y }, layoutMeasurement: { width: 393, height: SCREEN }, contentSize: { width: page.wide, height: page.long } }
    this.fabric.send(this.list(), 'topScroll', event)
  }

  private mount(): void {
    const before = this.page
    const first = before.rows.find((row) => row.bottom > this.offset) ?? before.rows.at(-1)!
    const at = first.top - this.offset
    const commands = this.fabric.commands.slice(this.ran)
    this.ran = this.fabric.commands.length
    if (this.android) commands.forEach(({ args }) => this.obey(args))
    this.page = this.layout()
    const same = this.page.rows.find((row) => row.node.tag === first.node.tag)
    const by = same && before.holds && this.page.holds ? same.top - first.top : 0
    if (this.android && by !== 0) {
      this.left = 0
      this.stops++
    }
    if (this.android || Math.abs(by) > 0.5) this.to(this.offset + by)
    if (same && !commands.length) assert.ok(Math.abs(same.top - this.offset - at) <= 0.5, `the first row moved from ${at} to ${same.top - this.offset}`)
    if (!this.android) commands.forEach(({ args }) => this.obey(args))
    this.full()
  }

  private obey([, y, animated]: any[]): void {
    this.left = animated ? GLIDE : 0
    if (animated) this.goal = y
    else this.to(y)
  }

  private to(y: number): void {
    this.offset = Math.max(0, Math.min(y, this.page.long - SCREEN))
  }

  private full(): void {
    let end = this.offset + this.home
    for (const row of this.page.rows) {
      if (row.bottom <= end || row.top >= this.offset + SCREEN) continue
      assert.ok(row.top - end <= GAP, `nothing between ${end} and ${row.top}, the screen starts at ${this.offset}`)
      end = row.bottom
    }
    assert.ok(this.offset + SCREEN - end <= GAP, `nothing below ${end}, the screen starts at ${this.offset}`)
  }

  private layout(): Page {
    const { props, children } = this.list()
    const { paddingTop = 0, paddingBottom = 0, marginRight = 0, gap = 0, height } = children.at(-1)!.props
    let y = paddingTop
    const rows = children.at(-1)!.children.map((node) => {
      const top = node.props.top ?? y + (node.props.marginTop ?? 0)
      const bottom = top + (node.props.height ?? this.fabric.height(node))
      y = bottom + gap
      return { node, top, bottom }
    })
    return { rows, long: height ?? y - gap + paddingBottom, wide: 393 - marginRight, holds: !!props.maintainVisibleContentPosition }
  }
}
