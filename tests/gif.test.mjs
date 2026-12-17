import test from 'node:test'
import assert from 'node:assert/strict'
import { createGif } from '../src/gif.mjs'

// A small independent reader for the subset written here. Rebuild strings
// from codes so tests exercise the bit stream without a browser or ffmpeg.
function unpack(data, count) {
  const dict = Array.from({ length: 256 }, (_, i) => [i])
  const pixels = []
  let bit = 0, width = 9, previous, clears = 0
  while (bit + width <= data.length * 8) {
    const p = bit >> 3
    const code = ((data[p] | data[p + 1] << 8 | data[p + 2] << 16) >>> (bit & 7)) & ((1 << width) - 1)
    bit += width
    if (code === 256) {
      clears++
      dict.length = 258
      width = 9
      previous = null
      continue
    }
    if (code === 257) {
      assert.equal(pixels.length, count)
      assert.ok(clears && data.length * 8 - bit < 8)
      return { pixels, clears }
    }
    const word = code === dict.length && previous ? [...previous, previous[0]] : dict[code]
    assert.ok(word, 'invalid LZW code')
    pixels.push(...word)
    if (previous && dict.length < 4096) {
      dict.push([...previous, word[0]])
      if (dict.length === (1 << width) && width < 12) width++
    }
    previous = word
  }
  assert.fail('missing LZW end code')
}

function decode(bytes) {
  assert.ok(bytes instanceof Uint8Array)
  const data = Buffer.from(bytes)
  const word = i => data.readUInt16LE(i)
  assert.equal(data.toString('ascii', 0, 6), 'GIF89a')
  assert.equal(data[10] & 0x87, 0x87)
  const width = word(6), height = word(8)
  const rgb = data.subarray(13, 781)
  assert.equal(data.toString('hex', 781, 800), '21ff0b4e45545343415045322e300301000000')
  const frames = [], canvas = new Uint8ClampedArray(width * height * 4)
  let pos = 800
  while (data[pos] !== 0x3b) {
    assert.equal(data.toString('hex', pos, pos + 3), '21f904')
    const delay = word(pos + 4)
    assert.equal(data[pos + 3], frames.length ? 5 : 4)
    assert.equal(word(pos + 6), 0)
    assert.equal(data[pos + 8], 0x2c)
    const x = word(pos + 9), y = word(pos + 11), w = word(pos + 13), h = word(pos + 15)
    assert.ok(w && h && x + w <= width && y + h <= height)
    assert.equal(data[pos + 17], 0) // global palette only, no interlacing
    assert.equal(data[pos + 18], 8)
    pos += 19
    const blocks = []
    while (data[pos]) {
      const length = data[pos++]
      blocks.push(data.subarray(pos, pos + length))
      pos += length
    }
    pos++
    const { pixels, clears } = unpack(Buffer.concat(blocks), w * h)
    for (const [i, index] of pixels.entries()) {
      if (!index && frames.length) continue
      assert.ok(index, 'first frame must not use the transparent index')
      const at = ((y + Math.floor(i / w)) * width + x + i % w) * 4
      canvas.set(rgb.subarray(index * 3, index * 3 + 3), at)
      canvas[at + 3] = 255
    }
    frames.push({ delay, rect: [x, y, w, h], rgba: canvas.slice(), pixels, clears })
  }
  assert.equal(pos + 1, data.length)
  return frames
}

function image(w, h, color) {
  const pixels = new Uint8ClampedArray(w * h * 4)
  for (let i = 0; i < w * h; i++) pixels.set([...color(i % w, Math.floor(i / w)), 255], i * 4)
  return pixels
}

test('looping GIF restores black, retains timing and uses minimal transparent patches', () => {
  const black = image(9, 7, () => [0, 0, 0])
  const frame = black.slice()
  const gif = createGif(9, 7, [frame])
  gif.add(frame, 7)
  frame.set([255, 218, 25], (2 * 9 + 1) * 4)
  frame.set([1, 0, 0], (4 * 9 + 6) * 4)
  const changed = frame.slice()
  gif.add(frame, 6)
  gif.add(frame, 7)
  frame.set(black)
  gif.add(frame, 32)
  const result = decode(gif.finish())
  assert.deepEqual(result.map(f => f.delay), [7, 6, 7, 32])
  assert.deepEqual(result.map(f => f.rect), [[0, 0, 9, 7], [1, 2, 6, 3], [0, 0, 1, 1], [1, 2, 6, 3]])
  assert.equal(result[1].pixels.filter(Boolean).length, 2)
  assert.deepEqual(result[2].pixels, [0])
  assert.deepEqual(result.map(f => f.rgba), [black, changed, changed, black])
})

test('all 255 opaque colours survive dictionary growth, resets and an end-code width change', () => {
  let seed = 937
  const shade = n => [n, (n * 17) & 255, 255 - n]
  for (const h of [1, 128]) {
    const frame = image(255, h, (x, y) => {
      seed = Math.imul(seed, 1664525) + 1013904223 >>> 0
      return shade(y ? seed % 255 : x)
    })
    const gif = createGif(255, h, [frame])
    gif.add(frame, 6)
    const [decoded] = decode(gif.finish())
    assert.deepEqual(decoded.rgba, frame)
    if (h > 1) assert.ok(decoded.clears > 5)
  }
})

test('adaptive palette samples multiple skies, keeps small bright sprites and avoids temporal noise', () => {
  const night = image(128, 128, (x, y) => [x, y, 35 + ((x + y) >> 1)])
  const dawn = night.slice()
  for (let i = 0; i < 32; i++) dawn.set([255, 215, 8], i * 4)
  const encode = () => {
    const gif = createGif(128, 128, [night, dawn])
    for (const f of [night, dawn, night]) gif.add(f, 7)
    return gif.finish()
  }
  const bytes = encode()
  assert.deepEqual(bytes, encode())
  const [a, b, c] = decode(bytes)
  assert.deepEqual(a.rgba, c.rgba)
  assert.deepEqual(b.rect, [0, 0, 32, 1])
  assert.deepEqual(b.rgba.slice(0, 4), dawn.slice(0, 4))
  const error = a.rgba.reduce((sum, v, i) => sum + (night[i] - v) ** 2, 0)
  assert.ok(Math.sqrt(error / (128 * 128 * 3)) < 4)
})

test('invalid input fails before mutating the stream and finish is idempotent', () => {
  const frame = image(1, 1, () => [8, 9, 39])
  for (const n of [0, -1, 1.5, 65536, NaN]) assert.throws(() => createGif(1, n, [frame]), RangeError)
  for (const s of [[], [new Int8Array(4)], [frame.slice(1)]]) assert.throws(() => createGif(1, 1, s), TypeError)
  const gif = createGif(1, 1, [frame])
  assert.throws(() => gif.finish(), /frame/)
  assert.throws(() => gif.add(frame.slice(1), 7), TypeError)
  for (const delay of [-1, 1.5, 65536, NaN]) assert.throws(() => gif.add(frame, delay), RangeError)
  gif.add(frame, 65535)
  const bytes = gif.finish()
  assert.deepEqual(bytes, gif.finish())
  assert.equal(decode(bytes)[0].delay, 65535)
  assert.throws(() => gif.add(frame, 7), /finished/)
})
