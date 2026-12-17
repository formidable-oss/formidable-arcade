import test from 'node:test'
import assert from 'node:assert/strict'
import { createGif } from '../src/gif.mjs'

test('every RGB block corner matches an exhaustive palette search, including reused unaligned frames', () => {
  const width = 256, height = 128
  const palette = new Uint8Array(width * height * 4)
  for (let i = 0; i < width * height; i++) {
    const n = i % 255
    palette.set([n, n * 43, n * 97, 255], i * 4)
  }
  const actual = createGif(width, height, [palette])
  const expected = createGif(width, height, [palette])
  const frame = new Uint8ClampedArray(palette.length + 1).subarray(1)
  const reference = new Uint8Array(palette.length + 4).subarray(4)
  for (let i = 0; i < width * height; i++) {
    const block = i >> 3
    const r = (block >> 8) * 16 + (i & 1 ? 15 : 0)
    const g = (block >> 4 & 15) * 16 + (i & 2 ? 15 : 0)
    const b = (block & 15) * 16 + (i & 4 ? 15 : 0)
    frame.set([r, g, b, 255], 4 * i)
    let winner = 0, best = Infinity
    for (let j = 0; j < 255 * 4; j += 4) {
      const dr = (r & 254) + .5 - palette[j]
      const dg = (g & 254) + .5 - palette[j + 1]
      const db = b - palette[j + 2]
      const d = 2 * dr * dr + 3 * dg * dg + 2 * db * db
      if (d < best) { best = d; winner = j }
    }
    reference.set(palette.subarray(winner, winner + 4), 4 * i)
  }
  for (const delay of [6, 7]) {
    actual.add(frame, delay)
    expected.add(reference, delay)
  }
  frame.set(palette)
  actual.add(frame, 7)
  expected.add(palette, 7)
  assert.deepEqual(actual.finish(), expected.finish())
})
