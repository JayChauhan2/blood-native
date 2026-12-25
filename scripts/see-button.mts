import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { setTimeout as wait } from 'node:timers/promises'

function redAtTheBottom(bitmap: Buffer) {
  const pixels = bitmap.readUInt32LE(10)
  const width = bitmap.readInt32LE(18)
  const height = bitmap.readInt32LE(22)
  const size = bitmap.readUInt16LE(28) / 8
  const row = Math.ceil((width * size) / 4) * 4
  const fifth = Math.floor(Math.abs(height) / 5)
  const from = height > 0 ? 0 : -height - fifth
  let red = 0
  for (let y = from; y < from + fifth; y++) {
    for (let x = 0; x < width; x++) {
      const at = pixels + y * row + x * size
      if (bitmap[at + 2] > 150 && bitmap[at + 1] < 70 && bitmap[at] < 90) red++
    }
  }
  return red / (width * fifth)
}

const [phone, picture] = process.argv.slice(2)
let seen = false
for (let turn = 0; turn < 20 && !seen; turn++) {
  await wait(3000)
  execFileSync('xcrun', ['simctl', 'io', phone, 'screenshot', picture], { stdio: 'pipe' })
  execFileSync('sips', ['-s', 'format', 'bmp', picture, '--out', `${picture}.bmp`], { stdio: 'pipe' })
  seen = redAtTheBottom(readFileSync(`${picture}.bmp`)) > 0.1
}
console.log(seen ? 'The app draws its button.' : 'After a minute there is still no button on the screen.')
process.exitCode = seen ? 0 : 1
