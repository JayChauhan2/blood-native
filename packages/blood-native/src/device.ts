import type { Writer } from './wire'

export type Answer = (ok: boolean, status: number, body: string) => void
export type Stop = () => void

export interface Subscription {
  remove(): void
}

export interface Insets {
  top: number
  right: number
  bottom: number
  left: number
}

export interface Measured {
  insets: Insets
  frame?: { width: number; height: number }
}

export interface FoundView {
  view: string
  functions?: Record<string, (...args: unknown[]) => unknown>
}

export interface Device {
  readonly android: boolean
  write(input: Writer): void
  watch(changed: () => void): void
  unwatch(): void
  measured(event: Measured): void
  onBack(run: () => void): Subscription
  asset(name: string): unknown
  view(name: string): FoundView | null
  object(json: string): unknown
  call(module: string, method: string, json: string, answer: Answer): Stop | void
  listen(module: string, event: string, json: string, answer: Answer): Stop | void
}
