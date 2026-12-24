import assert from 'node:assert/strict'
import { chmodSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { test } from 'node:test'
import { examine } from '../tools/doctor.mjs'
import { findJdk, jdkVersion } from '../tools/toolchain.mjs'

const folder = () => mkdtempSync(join(tmpdir(), 'blood-native-doctor-'))

const script = (path: string, body: string) => {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, `#!/bin/sh\n${body}\n`)
  chmodSync(path, 0o755)
}

const clean = (text: string) => text.replace(/\x1b\[\d+m/g, '')

const setEnv = (values: Record<string, string | undefined>) => {
  const saved: Record<string, string | undefined> = {}
  for (const [key, value] of Object.entries(values)) {
    saved[key] = process.env[key]
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
  return () => {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  }
}

const java = (root: string, folderName: string, version: string) => {
  const path = join(root, folderName, 'bin/java')
  script(path, `if [ "$1" = "--version" ]; then\n  echo "${version}"\n  exit 0\nfi\necho "usage" >&2\nexit 1`)
  return path
}

const fakeTools = (root: string) => {
  const blood = join(root, 'blood')
  script(blood, 'echo "blood 0.0.22 test"')
  const clang = join(root, 'clang')
  script(clang, 'echo "wasm32"')
  const linker = join(root, 'wasm-ld')
  script(linker, 'exit 0')
  const wasm2js = join(root, 'wasm2js')
  script(wasm2js, 'exit 0')
  return { BLOOD: blood, BLOOD_CC: clang, BLOOD_WASM_LD: linker, BLOOD_WASM2JS: wasm2js }
}

test('findJdk prefers JAVA_HOME over java on PATH', () => {
  const root = folder()
  const home = java(root, 'jdk', 'openjdk 21.0.1 2025-10-21')
  const path = join(root, 'bin')
  script(join(path, 'java'), 'echo "openjdk 17.0.1"')
  const restore = setEnv({ JAVA_HOME: join(root, 'jdk'), PATH: path })
  try {
    assert.equal(findJdk(), home)
  } finally {
    restore()
  }
})

test('findJdk falls back to java on PATH', () => {
  const root = folder()
  const path = join(root, 'bin')
  const bin = join(path, 'java')
  script(bin, 'echo "openjdk 17.0.1"')
  const restore = setEnv({ JAVA_HOME: undefined, PATH: path })
  try {
    assert.equal(findJdk(), bin)
  } finally {
    restore()
  }
})

test('findJdk skips a non-runnable java earlier on PATH', () => {
  const root = folder()
  const first = join(root, 'first')
  mkdirSync(first)
  writeFileSync(join(first, 'java'), 'not executable')
  const second = join(root, 'second')
  const bin = join(second, 'java')
  script(bin, 'echo "openjdk 17.0.1"')
  const restore = setEnv({ JAVA_HOME: undefined, PATH: `${first}${delimiter}${second}` })
  try {
    assert.equal(findJdk(), bin)
  } finally {
    restore()
  }
})

test('findJdk reads a legacy java version from stderr', () => {
  const root = folder()
  const path = join(root, 'bin')
  const bin = join(path, 'java')
  script(bin, `if [ "$1" = "-version" ]; then
  echo 'openjdk version "1.8.0_402"' >&2
  exit 0
fi
exit 1`)
  const restore = setEnv({ JAVA_HOME: undefined, PATH: path })
  try {
    assert.equal(findJdk(), bin)
  } finally {
    restore()
  }
})

test('findJdk skips a java stub that does not run', () => {
  const root = folder()
  const path = join(root, 'bin')
  script(join(path, 'java'), 'echo "Unable to locate a Java Runtime." >&2\nexit 1')
  const restore = setEnv({ JAVA_HOME: join(root, 'missing'), PATH: path })
  try {
    assert.equal(findJdk(), null)
  } finally {
    restore()
  }
})

test('doctor reports a JDK and does not fail without one', () => {
  const root = folder()
  const tools = fakeTools(root)
  const empty = join(root, 'empty')
  mkdirSync(empty)
  const restoreMissing = setEnv({ ...tools, JAVA_HOME: undefined, PATH: empty })
  const missing: string[] = []
  try {
    assert.equal(examine((line: string) => void missing.push(line)), true)
  } finally {
    restoreMissing()
  }
  assert.match(clean(missing.join('\n')), /^later\s+JDK\s+needed for `npx expo run:android`/m)

  const home = java(root, 'jdk', 'openjdk 21.0.1 2025-10-21')
  const restoreFound = setEnv({ ...tools, JAVA_HOME: join(root, 'jdk'), PATH: empty })
  const found: string[] = []
  try {
    assert.equal(examine((line: string) => void found.push(line)), true)
  } finally {
    restoreFound()
  }
  assert.ok(clean(found.join('\n')).split('\n').some((line) => /^ok\s+JDK\s+/.test(line) && line.includes(`openjdk 21.0.1 2025-10-21, ${home}`)))
})

test('jdkVersion skips diagnostic lines before the version', () => {
  const root = folder()
  const path = join(root, 'bin')
  const bin = join(path, 'java')
  script(bin, `if [ "$1" = "--version" ]; then
  echo "Picked up JAVA_TOOL_OPTIONS: -Xmx1g"
  echo "Listening for transport dt_socket at address: 1234"
  echo "openjdk 21.0.1 2025-10-21"
  exit 0
fi
exit 1`)
  assert.equal(jdkVersion(bin), 'openjdk 21.0.1 2025-10-21')
})

test('findJdk skips a java probe that hangs', () => {
  const root = folder()
  const path = join(root, 'bin')
  script(join(path, 'java'), 'exec /bin/sleep 15')
  const restore = setEnv({ JAVA_HOME: undefined, PATH: path })
  const started = Date.now()
  try {
    assert.equal(findJdk(), null)
  } finally {
    restore()
  }
  assert.ok(Date.now() - started < 10000)
})

test('doctor treats a java probe failure as missing', () => {
  const root = folder()
  const tools = fakeTools(root)
  const home = join(root, 'jdk')
  const path = join(home, 'bin/java')
  const state = join(root, 'probed')
  script(path, `if [ "$1" = "--version" ] && [ ! -f "${state}" ]; then
  : > "${state}"
  echo "openjdk 21.0.1 2025-10-21"
  exit 0
fi
exit 1`)
  const empty = join(root, 'empty')
  mkdirSync(empty)
  const restore = setEnv({ ...tools, JAVA_HOME: home, PATH: empty })
  const lines: string[] = []
  try {
    assert.equal(examine((line: string) => void lines.push(line)), true)
  } finally {
    restore()
  }
  assert.match(clean(lines.join('\n')), /^later\s+JDK\s+needed for `npx expo run:android`/m)
})
