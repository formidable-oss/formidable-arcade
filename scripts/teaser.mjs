// Rebuild the social clip directly from the two sibling games and arcade menu.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { aperture, arcade, dawn, island } from './teaser-scenes.mjs'
import { solution } from '../../formidable-inference-island/scripts/studio.mjs'

const root = resolve(import.meta.dirname, '..')
const ship = resolve(root, '../formidable-ship-at-dawn')
const city = resolve(root, '../formidable-inference-island')
const deps = createRequire(resolve(ship, 'package.json'))
const { chromium } = deps('playwright')
const { createServer } = await import(deps.resolve('vite'))
const args = process.argv.slice(2)
if (args.length > 1 || (args.length && args[0] !== '--proof')) throw Error('Usage: node scripts/teaser.mjs [--proof]')
const proof = args.includes('--proof')
const work = resolve(root, '.qa/teaser')
process.env.TMPDIR = resolve(work, 'TMPDIR')
const dir = resolve(work, proof ? 'proof' : 'master')
const file = name => resolve(dir, name)
const image = i => file('frame-' + String(i).padStart(4, '0') + '.png')
await Promise.all([process.env.TMPDIR, dir].map(d => mkdir(d, { recursive: true })))
const encoders = execFileSync('ffmpeg', ['-hide_banner', '-encoders'], { encoding: 'utf8' })
assert.ok(encoders.includes('libx264 ') && encoders.includes(' aac '), 'FFmpeg needs libx264 and AAC')
if (!proof) execFileSync('ffprobe', ['-version'])
const code = (await readFile(resolve(ship, 'scripts/trailer-race.txt'), 'utf8')).trim()
const fps = 30, seconds = 25
const split = 300, close = 675, total = seconds * fps
const shots = [
  ['lens', 69, 45], ['cover', null, 60], ['swarm', 12.6, 60],
  ['agents', 35, 45], ['dash', 91, 45], ['tower', 96.6, 45],
].map(([name, source, frames], i, a) => ({
  name, source, frames, offset: a.slice(0, i).reduce((sum, s) => sum + s[2], 0),
}))
assert.equal(shots.at(-1).offset + shots.at(-1).frames, split)
const selected = i => !proof || !(i % 12) || [44, 45, 59, 104, 105, 164, 165, 210, 233,
  255, 294, 297, 300, 303, 306, 367, 433, 502, 519, 534, 565, 578, 593, 640, 666,
  669, 672, 675, 678, 681, 690, 749].includes(i)

const src = p => readFileSync(resolve(root, p), 'utf8')
function data(path, mime) {
  return 'data:' + mime + ';base64,' + readFileSync(path).toString('base64')
}
async function loadMenu(page) {
  // Use the source menu and original local assets, independent of bundled releases.
  const assets = {
    'formidable.svg': data(resolve(ship, 'public/brand/formidable.svg'), 'image/svg+xml'),
    'ship-at-dawn.svg': data(resolve(ship, 'public/brand/ship-at-dawn.svg'), 'image/svg+xml'),
    'inference-island.svg': data(resolve(city, 'public/brand/inference-island.svg'), 'image/svg+xml'),
    'icon.svg': data(resolve(ship, 'public/brand/icon.svg'), 'image/svg+xml'),
    'dawn.webp': data(resolve(ship, 'public/art/launch.webp'), 'image/webp'),
    'island.webp': data(resolve(city, 'press/key-art.png'), 'image/png'),
  }
  const css = src('src/menu.css').replace(/\.\/art\/([\w-]+\.woff2)/g,
    (_, name) => data(resolve(city, 'public/fonts', name), 'font/woff2'))
  const html = src('src/index.html')
    .replace(/<link rel="stylesheet"[^>]+>/, () => '<style>' + css + '</style>')
    .replace(/<script[^>]+src="\.\/menu\.js"[^>]*><\/script>/, '')
    .replace(/\.\/art\/([\w.-]+)/g, (_, name) => {
      assert.ok(assets[name], 'Missing arcade art for ' + name)
      return assets[name]
    })
  await page.setContent(html)
  await page.evaluate(() => { window.requestAnimationFrame = () => 0 })
  const js = src('src/menu.js')
  const sky = js.indexOf("const sky=document.getElementById('sky')")
  assert.ok(sky > -1, 'Expected the arcade star field')
  await page.addScriptTag({ content: "const menu=document.querySelector('main')\n" +
    js.slice(sky) + '\nwindow.stepSky = t => { last = -100; draw(t) }' })
}

async function capture(browser, film, action) {
  const page = await browser.newPage({ viewport: { width: 540, height: 960 },
    deviceScaleFactor: proof ? 1 : 2, isMobile: true, hasTouch: true })
  const errors = []
  page.on('pageerror', e => errors.push(e.message.slice(0, 200)))
  page.on('requestfailed', r => errors.push(r.url().slice(0, 120)))
  const server = film !== 'arcade' && await createServer({
    root: film === 'dawn' ? ship : city,
    cacheDir: resolve(process.env.TMPDIR, film), configFile: false, logLevel: 'error',
    server: { host: '127.0.0.1', port: 0, strictPort: true, hmr: false, watch: null },
  })
  try {
    if (server) {
      await server.listen()
      await page.addInitScript(() => {
        for (const [key, value] of Object.entries({ illustrated: false, mute: true, reduced: false })) {
          localStorage.setItem('fb-island-1:' + key, String(value))
        }
      })
      await page.goto('http://127.0.0.1:' + server.httpServer.address().port)
      await page.waitForFunction(() => window.islandDebug || window.dawnDebug && !document.querySelector('#start').disabled)
    } else await loadMenu(page)
    await page.evaluate(name => { document.body.dataset.film = name }, film)
    await page.addStyleTag({ path: resolve(root, 'scripts/teaser.css') })
    await page.evaluate(async () => {
      await Promise.all([...document.images].filter(el => el.currentSrc || el.src).map(el => el.decode()))
      await Promise.all([...document.fonts].map(face => face.load()))
      await document.fonts.ready
    })
    await page.evaluate(aperture)
    const session = await page.context().newCDPSession(page)
    const save = async i => {
      const shot = await session.send('Page.captureScreenshot', {
        format: 'png', optimizeForSpeed: true,
        clip: { x: 0, y: 0, width: 540, height: 960, scale: proof ? 1 : 2 },
      })
      const b = Buffer.from(shot.data, 'base64')
      assert.equal(b.readUInt32BE(16), proof ? 540 : 1080)
      assert.equal(b.readUInt32BE(20), proof ? 960 : 1920)
      await writeFile(image(i), b)
    }
    const result = await action(page, save)
    assert.deepEqual(errors, [])
    return result
  } finally {
    await page.close()
    if (server) await server.close()
  }
}

async function record() {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--force-color-profile=srgb'] })
  try {
    await capture(browser, 'arcade', async (page, save) => {
      await page.evaluate(arcade, fps)
      for (let i = close; i < total; i++) {
        if (!selected(i)) continue
        await page.evaluate(n => window.captureArcade(n), i - close)
        await save(i)
      }
      console.log('Arcade title captured')
    })
    const flight = await capture(browser, 'dawn', async (page, save) => {
      await page.evaluate(dawn, { code, fps })
      for (const cut of [...shots].sort((a, b) => (a.source ?? -1) - (b.source ?? -1))) {
        console.log(cut.name, 'at frame', cut.offset)
        for (let i = 0; i < cut.frames; i++) {
          if (!selected(cut.offset + i)) continue
          await page.evaluate(([cut, i]) => window.captureFlight(cut, i), [cut, i])
          await save(cut.offset + i)
        }
      }
      return page.evaluate(() => window.flightReport())
    })
    assert.deepEqual([flight.score, flight.tower, flight.echoes], [214525, 6, 149])
    const town = await capture(browser, 'island', async (page, save) => {
      await page.evaluate(island, { solution, fps, frames: close - split })
      for (let i = split; i < close; i++) {
        if (i % 60 === 0) console.log('Babylon world at frame', i)
        if (!selected(i)) continue
        await page.evaluate(n => window.captureIsland(n), i - split)
        await save(i)
      }
      return page.evaluate(() => window.cityReport())
    })
    assert.deepEqual([town.turn, town.score, town.stage, town.babylon], [18, 48, 'result', true])
    assert.equal(town.events.filter(e => e.name === 'place').length, 18)
    assert.ok(town.events.some(e => e.name === 'ship' && e.points === 12))
    assert.ok(town.events.some(e => e.name === 'win'))
    await writeFile(file('takes.json'), JSON.stringify({ flight, town }))
    console.log('Verified the 214,525 flight and the 48-app city.')
  } finally {
    await browser.close()
  }
}

const ffmpeg = (...args) => execFileSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', ...args], { stdio: 'inherit' })

function meter(input) {
  const { status, stderr } = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-xerror', '-i', input,
    '-af', 'ebur128=peak=true:framelog=verbose', '-f', 'null', '-'], { encoding: 'utf8' })
  assert.equal(status, 0, stderr)
  const lufs = Number(stderr.match(/I:\s+(-?[\d.]+) LUFS/)?.[1])
  const peak = Number(stderr.match(/Peak:\s+(-?[\d.]+) dBFS/)?.[1])
  assert.ok(Number.isFinite(lufs) && Number.isFinite(peak), stderr)
  return { lufs, peak }
}

async function mix() {
  const { flight, town } = JSON.parse(await readFile(file('takes.json'), 'utf8'))
  // The ten seconds before sunrise are a five-bar run to the major-key fanfare.
  // Retune each cut's effects to that harmony and restore its boost and streak.
  const start = 96 - split / fps
  const flightCues = [{ time: start, name: 'launch' }]
  for (const { offset, frames, source } of shots) {
    const time = start + offset / fps
    if (source === null) {
      flightCues.push({ time, name: 'drop' })
      continue
    }
    const state = flight.events.findLast(e => e.combo !== undefined && e.time <= source)
    flightCues.push({ time, combo: state?.combo ?? 0, boosting: state?.boosting ?? false })
    for (const e of flight.events) {
      if (e.time >= source && e.time < source + frames / fps) {
        flightCues.push({ ...e, time: time + e.time - source })
      }
    }
  }
  assert.ok(flightCues.some(e => e.name === 'break' && e.time === start + 7.75))
  const cityCues = [...town.events, { name: 'select', kind: 'agent', time: (close - split) / fps }]
  for (const [repo, name, events] of [[ship, 'flight', flightCues], [city, 'island', cityCues]]) {
    const cues = file(name + '.json')
    await writeFile(cues, JSON.stringify(events, null, 2) + '\n')
    const args = [resolve(repo, 'scripts/audio-render.mjs'), file(name + '.wav'), cues]
    if (repo === city) args.push(String(seconds - split / fps))
    execFileSync(process.execPath, args, { stdio: 'inherit' })
  }
  const master = file('premix.wav')
  ffmpeg('-i', file('flight.wav'), '-i', file('island.wav'), '-filter_complex',
    `[0:a]atrim=start=${start}:end=96.76,asetpts=PTS-STARTPTS,afade=in:d=0.005[rise];` +
    '[1:a]volume=0.85dB[city];[rise][city]acrossfade=d=0.76:c1=qsin:c2=qsin[sound]',
    '-map', '[sound]', '-c:a', 'pcm_f32le', master)
  const { lufs, peak } = meter(master)
  const gain = Math.min(-14.7 - lufs, -2 - peak)
  ffmpeg('-i', master, '-af', 'volume=' + gain + 'dB', '-c:a', 'pcm_s24le', file('mix.wav'))
  console.log('Stereo 48 kHz mix', meter(file('mix.wav')))
}

function sheet() {
  const picks = [12, 72, 132, 180, 233, 288, 297, 303, 360, 384, 456, 504, 564, 624, 660, 708]
  const images = picks.map(n => readFileSync(image(n)))
  execFileSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-f', 'image2pipe', '-c:v', 'png',
    '-i', 'pipe:0', '-vf', 'scale=252:448,tile=4x4:padding=5:color=0x07091f',
    '-frames:v', '1', '-update', '1', '-q:v', '2', file('storyboard.jpg')], { input: Buffer.concat(images) })
}

async function encode() {
  const tmp = file('vertical.mp4')
  ffmpeg('-framerate', String(fps), '-start_number', '0', '-i', file('frame-%04d.png'),
    '-i', file('mix.wav'), '-map', '0:v:0', '-map', '1:a:0',
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,' +
      'setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=limited',
    '-c:v', 'libx264', '-preset', 'slow', '-tune', 'animation', '-threads', '6', '-crf', '15',
    '-maxrate', '17M', '-bufsize', '34M', '-g', '60', '-keyint_min', '15', '-bf', '3',
    '-profile:v', 'high', '-level:v', '4.1', '-c:a', 'aac', '-b:a', '224k', '-ar', '48000', '-ac', '2',
    '-movflags', '+faststart', '-metadata', 'title=Formidable Arcade', '-metadata', 'artist=Formidable Builders', tmp)
  const { streams } = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-of', 'json', '-show_streams', tmp]))
  const [v, a] = streams
  assert.deepEqual([v.codec_name, v.width, v.height, v.pix_fmt, v.avg_frame_rate, Number(v.nb_frames)],
    ['h264', 1080, 1920, 'yuv420p', fps + '/1', total])
  assert.deepEqual([v.color_space, v.color_transfer, v.color_primaries], ['bt709', 'bt709', 'bt709'])
  assert.deepEqual([a.codec_name, a.channels, a.sample_rate], ['aac', 2, '48000'])
  for (const s of streams) assert.ok(Math.abs(Number(s.duration) - seconds) < 1 / fps)
  const movie = await readFile(tmp)
  assert.ok(movie.indexOf('moov') > 0 && movie.indexOf('moov') < movie.indexOf('mdat'))
  const { lufs, peak } = meter(tmp)
  assert.ok(lufs > -17 && lufs < -13 && peak < -1, 'Mix outside delivery range')
  ffmpeg('-i', tmp, '-vf', 'fps=1,scale=216:384,tile=5x5:padding=4:color=0x07091f',
    '-frames:v', '1', '-update', '1', '-q:v', '2', file('contact.jpg'))
  await mkdir(resolve(root, 'press'), { recursive: true })
  const dest = resolve(root, 'press/formidable-arcade-vertical.mp4')
  await rename(tmp, dest)
  console.log(dest, movie.length, 'bytes', lufs, 'LUFS', peak, 'dBTP')
}

await record()
sheet()
await mix()
if (!proof) await encode()
console.log('Shots and mix in', dir)
