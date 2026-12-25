import './hooks.mts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FakeFabric } from './fake-native.mts'
import { Output } from '../src/wire.ts'

const fabric = new FakeFabric()
const g = globalThis as unknown as Record<string, unknown>
if (!g.nativeFabricUIManager) g.nativeFabricUIManager = fabric
if (!g.requestAnimationFrame) g.requestAnimationFrame = (frame: () => void) => setTimeout(frame, 4)

const { Host } = await import('../src/host.ts')

const OP_CALL = 14

function encodeStr(text: string): number[] {
  const bytes = Buffer.from(text, 'utf8')
  const out = [bytes.length]
  for (let i = 0; i < bytes.length; i += 4) {
    out.push((bytes[i] | ((bytes[i + 1] ?? 0) << 8) | ((bytes[i + 2] ?? 0) << 16) | ((bytes[i + 3] ?? 0) << 24)) >>> 0)
  }
  return out
}

function makeOutput(ints: number[]) {
  const out = new Output(ints.length * 4)
  for (let i = 0; i < ints.length; i++) out.words[i] = ints[i] >>> 0
  out.begin(ints.length * 4)
  return out
}

function makeEngine(outputs: Output[]) {
  let i = 0
  return {
    kind: 'javascript' as const,
    step() {
      if (i < outputs.length) return outputs[i++]
      const out = new Output(4)
      out.begin(0)
      return out
    },
    save() { return null },
    load() { return false },
    close() {},
  }
}

function makeDevice(call: (module: string, method: string, json: string, answer: (ok: boolean, status: number, body: string) => void) => void | (() => void)) {
  return {
    android: false,
    write() {},
    watch() {},
    unwatch() {},
    measured() {},
    onBack() { return { remove() {} } },
    asset(name: string) { return name },
    call,
  }
}

function runHost(output: Output, call: Parameters<typeof makeDevice>[0]) {
  const warnings: string[] = []
  const original = console.warn
  console.warn = (...args: unknown[]) => { warnings.push(args.map(String).join(' ')) }
  try {
    const host = new Host(1, makeEngine([output]) as any, makeDevice(call) as any, (error: Error) => { throw error })
    host.start()
    host.stop()
    return warnings
  } finally {
    console.warn = original
  }
}

test('a failed command prints one warning with module, method, and reason', () => {
  const output = makeOutput([OP_CALL, 0, ...encodeStr('linking'), ...encodeStr('openURL'), ...encodeStr('["bad"]')])
  const warnings = runHost(output, (_module, _method, _json, answer) => {
    answer(false, 0, 'could not open')
  })
  assert.equal(warnings.length, 1)
  assert.match(warnings[0], /^Blood Native:/)
  assert.match(warnings[0], /linking/)
  assert.match(warnings[0], /openURL/)
  assert.match(warnings[0], /could not open/)
})

test('a failed v.call does not print a command warning', () => {
  const output = makeOutput([OP_CALL, 7, ...encodeStr('storage'), ...encodeStr('get'), ...encodeStr('["name"]')])
  const warnings = runHost(output, (_module, _method, _json, answer) => {
    answer(false, 404, 'missing')
  })
  assert.deepEqual(warnings, [])
})

test('a failed v.fetch does not print a command warning', () => {
  const output = makeOutput([OP_CALL, 9, ...encodeStr('http'), ...encodeStr('fetch'), ...encodeStr('["https://x.test"]')])
  const warnings = runHost(output, (_module, _method, _json, answer) => {
    answer(false, 0, 'network down')
  })
  assert.deepEqual(warnings, [])
})

test('a cancelled share sheet does not print a command warning', () => {
  const output = makeOutput([OP_CALL, 0, ...encodeStr('share'), ...encodeStr('text'), ...encodeStr('["hello"]')])
  const warnings = runHost(output, (_module, _method, _json, answer) => {
    answer(false, 200, 'dismissedAction')
  })
  assert.deepEqual(warnings, [])
})
