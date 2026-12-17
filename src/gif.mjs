// One global palette keeps an unchanged pixel identical throughout the loop.
// Entry zero is reserved for transparent pixels in the patches after frame one.
const colors = 255

function histogram(samples) {
  // Retain every shade in small palettes. For painted skies cap the histogram
  // at 64³ cells, storing true channel sums rather than rounding to a grid.
  const fine = new Map()
  scan: for (const data of samples) {
    for (let i = 0; i < data.length; i += 4) {
      const key = data[i] << 16 | data[i + 1] << 8 | data[i + 2]
      fine.set(key, (fine.get(key) || 0) + 1)
      if (fine.size > 8192) break scan
    }
  }
  if (fine.size <= 8192) {
    return Array.from(fine, ([rgb, n]) => [rgb >>> 16, rgb >> 8 & 255, rgb & 255, n])
  }
  const sums = new Float64Array(4 * 64 ** 3), used = []
  for (const data of samples) {
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2]
      const k = (r & 252) << 12 | (g & 252) << 6 | b & 252
      if (!sums[k]) used.push(k)
      sums[k]++
      sums[k + 1] += r
      sums[k + 2] += g
      sums[k + 3] += b
    }
  }
  return used.map(k => {
    const n = sums[k]
    return [sums[k + 1] / n, sums[k + 2] / n, sums[k + 3] / n, n]
  })
}

const distance = (r, g, b) => 2 * r * r + 3 * g * g + 2 * b * b

// Find the cut with the greatest reduction in weighted squared error. The
// three marginal histograms evaluate every possible cut without sorting.
function box(points) {
  const sums = new Float64Array(3 * 256 * 4)
  let count = 0, red = 0, green = 0, blue = 0
  for (const p of points) {
    const n = p[3], r = p[0] * n, g = p[1] * n, b = p[2] * n
    count += n
    red += r
    green += g
    blue += b
    for (let axis = 0; axis < 3; axis++) {
      const i = axis * 1024 + (p[axis] << 2)
      sums[i] += n
      sums[i + 1] += r
      sums[i + 2] += g
      sums[i + 3] += b
    }
  }
  const mean = [red / count, green / count, blue / count]
  let gain = 0, channel = 0, cut = 0
  for (let axis = 0; axis < 3; axis++) {
    let n = 0, r = 0, g = 0, b = 0
    for (let value = 0; value < 255; value++) {
      const i = axis * 1024 + value * 4
      if (!sums[i]) continue
      n += sums[i]
      if (count - n < .5) break
      r += sums[i + 1]
      g += sums[i + 2]
      b += sums[i + 3]
      const score = distance(r - n * mean[0], g - n * mean[1], b - n * mean[2]) * count / (n * (count - n))
      if (score > gain) {
        gain = score
        channel = axis
        cut = value + 1
      }
    }
  }
  return { points, gain, channel, cut, mean }
}

function nearest(table, length, r, g, b, offsets) {
  let index = 1, best = Infinity
  for (let k = 0; k < length; k++) {
    const i = offsets ? offsets[k] : 3 * (k + 1)
    const d = distance(r - table[i], g - table[i + 1], b - table[i + 2])
    if (d < best) {
      best = d
      index = i / 3
    }
  }
  return index
}

function palette(points) {
  // A slight discount on frequency keeps the small, vivid sprites in a
  // mostly dark scene. Two centroid passes smooth the borders of the cuts.
  for (const p of points) p[3] **= .91
  const boxes = [box(points)]
  while (boxes.length < colors) {
    let choice = 0
    for (let i = 1; i < boxes.length; i++) {
      if (boxes[i].gain > boxes[choice].gain) choice = i
    }
    const { points: group, gain, channel, cut } = boxes[choice]
    if (!gain) break
    const a = [], b = []
    for (const p of group) (p[channel] < cut ? a : b).push(p)
    boxes[choice] = box(a)
    boxes.push(box(b))
  }
  const table = new Uint8ClampedArray(768)
  boxes.forEach(({ mean }, i) => table.set(mean, (i + 1) * 3))
  for (let pass = 0; pass < 2; pass++) {
    const sums = new Float64Array(1024)
    for (const p of points) {
      const j = nearest(table, boxes.length, p[0], p[1], p[2]) * 4
      sums[j] += p[3]
      for (let i = 0; i < 3; i++) sums[j + 1 + i] += p[i] * p[3]
    }
    for (let j = 1; j <= boxes.length; j++) {
      const n = sums[j * 4]
      if (n) for (let i = 0; i < 3; i++) table[j * 3 + i] = sums[j * 4 + 1 + i] / n
    }
  }
  return { table, length: boxes.length }
}

function quantizer(samples) {
  const points = histogram(samples)
  const exact = new Map()
  const { table, length } = points.length > colors
    ? palette(points) : { table: new Uint8ClampedArray(768), length: 0 }
  function remember(r, g, b) {
    const key = r << 16 | g << 8 | b
    if (exact.has(key)) return exact.get(key)
    if (exact.size === colors) return 0
    const index = exact.size + 1
    exact.set(key, index)
    table.set([r, g, b], 3 * index)
    return index
  }
  if (!length) for (const [r, g, b] of points) remember(r, g, b)
  // Keep the full blue channel for fine sky gradients. Seven bits each for
  // red and green keep the nearest-colour cache down to 4 MiB.
  const cache = new Uint8Array(1 << 22)
  // For a 16³ block, a possible winner is at most one block diameter
  // farther from its centre than the nearest palette entry there. Preserve
  // palette order so ties match a full search. The distance weights sum to 7.
  const blocks = new Array(4096)
  function candidates(r, g, b) {
    const x = (r & 240) + 7.5, y = (g & 240) + 7.5, z = (b & 240) + 7.5
    const n = length || colors
    const i = nearest(table, n, x, y, z) * 3
    const best = distance(x - table[i], y - table[i + 1], z - table[i + 2])
    const limit = Math.ceil(Math.sqrt(best) + 15 * Math.sqrt(7)) ** 2
    const offsets = []
    for (let j = 3; j <= n * 3; j += 3) {
      if (distance(x - table[j], y - table[j + 1], z - table[j + 2]) <= limit) offsets.push(j)
    }
    return offsets
  }
  function match(r, g, b) {
    if (!length) {
      const index = remember(r, g, b)
      if (index) return index
    }
    const key = (r >> 1) << 15 | (g >> 1) << 8 | b
    if (cache[key]) return cache[key]
    const block = (r & 240) << 4 | (g & 240) | (b >> 4)
    const offsets = blocks[block] ??= candidates(r, g, b)
    return cache[key] = nearest(table, offsets.length, (r & 254) + .5, (g & 254) + .5, b, offsets)
  }
  return { table, match }
}

class Bytes {
  data = new Uint8Array(16384)
  size = 0
  byte(value) {
    if (this.size === this.data.length) {
      const next = new Uint8Array(this.data.length * 2)
      next.set(this.data)
      this.data = next
    }
    this.data[this.size++] = value
  }
  word(value) { this.byte(value); this.byte(value >> 8) }
  text(value) { for (const c of value) this.byte(c.charCodeAt(0)) }
}

// GIF LZW, little-endian bit packing in sub-blocks of at most 255 bytes.
// The dictionary stores a 20-bit (prefix, symbol) key and a 12-bit code.
function compress(out, pixels, stride, x, y, w, h, dict) {
  out.byte(8)
  let block = out.size
  out.byte(0)
  function data(value) {
    if (out.size - block === 256) {
      out.data[block] = 255
      block = out.size
      out.byte(0)
    }
    out.byte(value)
  }
  let buffer = 0, bits = 0, width = 9, next = 258
  function code(value) {
    buffer |= value << bits
    bits += width
    while (bits >= 8) {
      data(buffer)
      buffer >>>= 8
      bits -= 8
    }
    // The decoder learns a new word one code behind the encoder.
    if (next === 1 << width && width < 12) width++
  }
  dict.fill(0)
  code(256)
  let prefix = pixels[y * stride + x]
  for (let row = y; row < y + h; row++) {
    const offset = row * stride + x
    for (let i = offset + (row === y ? 1 : 0); i < offset + w; i++) {
      const symbol = pixels[i], key = prefix << 8 | symbol
      let pos = Math.imul(key, 0x9e3779b1) >>> 19
      while (dict[pos] && dict[pos] >>> 12 !== key) pos = (pos + 1) & 8191
      if (dict[pos]) {
        prefix = dict[pos] & 4095
      } else {
        code(prefix)
        if (next < 4096) dict[pos] = key << 12 | next++
        else {
          code(256)
          width = 9
          next = 258
          dict.fill(0)
        }
        prefix = symbol
      }
    }
  }
  code(prefix)
  code(257)
  if (bits) data(buffer)
  out.data[block] = out.size - block - 1
  out.byte(0)
}

/** Opaque RGBA frames are read synchronously and may be reused after add.
 * The samples should cover all major colours of the animation. */
export function createGif(width, height, samples) {
  if (![width, height].every(n => Number.isInteger(n) && n > 0 && n <= 65535)) {
    throw new RangeError('Expected positive 16-bit GIF dimensions')
  }
  const size = width * height
  const valid = p => (p instanceof Uint8ClampedArray || p instanceof Uint8Array) && p.length === size * 4
  if (!Array.isArray(samples) || !samples.length || !samples.every(valid)) {
    throw new TypeError('Expected full-size RGBA palette samples')
  }
  const { table, match } = quantizer(samples)
  const previous = new Uint32Array(size), indexed = new Uint8Array(size), patch = new Uint8Array(size)
  const dict = new Uint32Array(8192), out = new Bytes()
  out.text('GIF89a')
  out.word(width); out.word(height)
  out.byte(0xf7); out.word(0)
  const paletteStart = out.size
  out.size += table.length
  out.text('\x21\xff\x0bNETSCAPE2.0\x03\x01\x00\x00\x00')
  let first = true, result
  function add(pixels, delayCs) {
    if (result) throw new Error('GIF already finished')
    if (!valid(pixels)) throw new TypeError('Expected one full-size RGBA frame')
    if (!Number.isInteger(delayCs) || delayCs < 0 || delayCs > 65535) throw new RangeError('Invalid GIF delay')
    // Compare unchanged RGBA pixels a word at a time, independent of byte
    // order. Only unaligned external views need copying.
    if (pixels.byteOffset % 4) pixels = new Uint8Array(pixels)
    const rgba = new Uint32Array(pixels.buffer, pixels.byteOffset, size)
    patch.fill(0)
    let left = width, right = -1, top = height, bottom = -1
    for (let y = 0, i = 0; y < height; y++) {
      for (let x = 0; x < width; x++, i++) {
        if (!first && previous[i] === rgba[i]) continue
        previous[i] = rgba[i]
        const j = i * 4
        const index = match(pixels[j], pixels[j + 1], pixels[j + 2])
        if (indexed[i] !== index) {
          indexed[i] = index
          patch[i] = index
          if (left > x) left = x
          if (right < x) right = x
          if (top > y) top = y
          bottom = y
        }
      }
    }
    // Keep an identical frame's timing and frame number with a 1px hold.
    if (right < 0) left = right = top = bottom = 0
    const w = right - left + 1, h = bottom - top + 1
    out.text('\x21\xf9\x04')
    out.byte(first ? 4 : 5) // Keep the composited frame between patches.
    out.word(delayCs); out.word(0)
    out.byte(0x2c)
    out.word(left); out.word(top); out.word(w); out.word(h); out.byte(0)
    compress(out, patch, width, left, top, w, h, dict)
    first = false
  }
  function finish() {
    if (first) throw new Error('Add at least one frame')
    if (!result) {
      out.byte(0x3b)
      out.data.set(table, paletteStart)
      result = out.data.slice(0, out.size)
    }
    return result
  }
  return { add, finish }
}
