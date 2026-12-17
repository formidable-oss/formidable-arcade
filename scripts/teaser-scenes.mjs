// These functions execute in the three isolated capture pages.
export function aperture() {
  const film = document.createElement('canvas')
  film.width = innerWidth * devicePixelRatio
  film.height = innerHeight * devicePixelRatio
  film.style.cssText = 'position:fixed;inset:0;width:100vw;height:100dvh;z-index:999;pointer-events:none'
  document.body.append(film)
  const c = film.getContext('2d')
  c.scale(devicePixelRatio, devicePixelRatio)
  const w = innerWidth, h = innerHeight
  const sparkle = (radius, colour, cx, cy) => {
    c.beginPath()
    c.rect(0, 0, w, h)
    for (let i = 0; i < 8; i++) {
      const t = Math.PI * i / 4
      const r = radius * (i % 2 ? .376 : 1)
      const x = cx + Math.cos(t) * r, y = cy + Math.sin(t) * r
      if (i) c.lineTo(x, y)
      else c.moveTo(x, y)
    }
    c.closePath()
    c.fillStyle = colour
    c.fill('evenodd')
  }
  window.iris = (offset, x, y) => {
    c.clearRect(0, 0, w, h)
    if (Math.abs(offset) >= 9) return
    const radius = h * 1.6 * (Math.abs(offset) / 9) ** 1.55
    const flare = .5 + .5 * Math.min(1, Math.abs(offset) * .75)
    for (const [thickness, colour] of [[0, '#fffade'], [17, '#ffda19'], [53, '#ff5337'], [65, '#080820']]) {
      sparkle(radius + thickness * flare, colour, w * x, h * y)
    }
  }
}

export async function dawn({ code, fps }) {
  const s = window.dawnDebug.scene
  s.game.loop.sleep()
  s.music.setMuted(true)
  const { decodeRace } = await import('/src/game/challenge.ts')
  const pilot = decodeRace(code)
  const stage = document.querySelector('#game')
  const mark = document.querySelector('#title h1')
  const delta = 1000 / fps
  let step = 0, streak = 0, boost = false
  const events = []
  window.captureFlight = ({ name, source, frames }, i) => {
    document.body.dataset.shot = name
    const z = i / (frames - 1), e = z * z * (3 - 2 * z)
    if (source === null) {
      s.clock = .25 + i / fps
      mark.style.setProperty('--glint', (120 - 145 * Math.min(1, z * 1.6)) + '%')
      mark.style.transform = 'translateX(-50%) scale(' + (1 + .057 * (1 - e)) + ')'
      stage.style.transformOrigin = '61% 51%'
      stage.style.transform = 'scale(' + (1 + .06 * e) + ')'
      s.game.step(i * delta, delta)
      return
    }
    stage.style.transform = ''
    if (!s.flight) {
      s.menus.daily = false
      s.menus.seed = pilot.tape.seed
      s.menus.difficulty = pilot.tape.difficulty
      s.start()
      s.flight = new s.flight.constructor(pilot.tape.seed, pilot.tape)
      s.music.cue = (name, value = 0) => events.push({ time: s.flight.time, name, value })
    }
    const target = Math.round(source * fps) + i
    if (target < step) throw Error('Flight cut past the current game time')
    while (step < target) {
      s.game.step(++step * delta, delta)
      const f = s.flight
      if (f.streak !== streak || f.boosting !== boost) {
        streak = f.streak
        boost = f.boosting
        events.push({ time: f.time, combo: streak, boosting: boost })
      }
    }
    if (s.flight.tick !== Math.min(step * 4, 11520)) throw Error('Flight lost frame lock')
    const zoom = name === 'lens' ? 1.24 - .16 * e : name === 'agents' ? 1.05 + .13 * e :
      name === 'dash' ? 1.16 - .1 * e : name === 'tower' ? 1 + .19 * e : 1
    stage.style.transformOrigin = name === 'tower' ? '51% 47%' : '36% 43%'
    stage.style.transform = 'scale(' + zoom + ')'
    if (name === 'tower') window.iris(i - frames, .5, .42)
  }
  window.flightReport = () => {
    const { score, tower, echoes } = s.flight
    return { events, score, tower, echoes }
  }
}

export async function island({ solution, fps, frames }) {
  const { game: g, decode } = window.islandDebug
  g.stepManually()
  if (g.stage.flat) throw Error('Capture requires the Babylon renderer')
  g.stage.painter.software = false
  await g.stage.painter.scene.whenReadyAsync()
  const run = decode(solution)
  const original = g.stage.camera.bind(g.stage)
  const title = document.querySelector('.masthead')
  const cues = []
  const script = []
  let t = 0, frame = -1
  const cue = (at, action) => script.push({ at: Math.round(at * fps), action })
  const ease = (lo, hi) => {
    const x = Math.max(0, Math.min(1, (t - lo) / (hi - lo)))
    return x * x * (3 - 2 * x)
  }
  const between = (lo, hi, a, b) => a + (b - a) * ease(lo, hi)
  g.state.time = 2.26
  g.audio.setScene = (scene, turn) => cues.push({ time: t, scene, turn })
  g.audio.cue = (name, kind, points) => cues.push({ time: t, name, kind, points })
  cue(0, () => g.audio.cue('drop', 'model'))
  cue(2.24, () => g.start('shuffle', run.seed))
  const placements = [2.24, 2.56, 2.88, 3.36, 3.84, 4.16, 4.48, 4.80, 5.44,
    5.92, 6.24, 6.56, 7.36, 7.90, 8.16, 8.48, 9.12, 9.76]
  for (const [i, move] of run.moves.entries()) {
    const at = placements[i]
    const lead = [3, 8, 12, 16, 17].includes(i) ? (i === 12 ? .62 : .32) : 0
    cue(at - lead, () => {
      g.choose(g.state.board.offer.indexOf(move.kind))
      if (lead) g.inspect(move.id, false)
    })
    cue(at, () => {
      if (g.state.board.turn !== i) throw Error('Missed placement ' + (i + 1))
      g.move(move.id)
    })
  }
  script.sort((a, b) => a.at - b.at)
  // Use world-space zooms. The miniatures, shadows, trails and score rings
  // are drawn by the game at the camera position used for this frame.
  g.stage.camera = dt => {
    const v = original(dt)
    const pose = (shot, x, y, scale, angle, elevation) => {
      document.body.dataset.shot = shot
      return { ...v, x: x * v.width, y: y * v.height, scale: scale * v.width, angle, elevation }
    }
    if (t < 2.23) {
      title.style.opacity = ease(.23, .53)
      title.querySelector('p').style.opacity = ease(.65, .88)
      title.style.transform = 'scale(' + between(.06, .66, 1.11, 1) + ')'
      return pose('city', .5, between(0, 1.08, .516, .594), between(0, 1.13, .184, .101),
        between(0, 1.81, -.46, .229) + t * .053, between(0, 1.64, .464, .666))
    }
    if (t < 4.48) return pose('build', .5, .456, .098, .29, .938)
    if (t < 6.72) return pose('trio', .4, .55, between(4.48, 6.7, .125, .168),
      between(4.48, 6.72, -.14, .28), .815)
    if (t < 7.91) return pose('chain', .60, .576, .203, -.135 + (t - 6.72) * .228, 1.03)
    if (t < 9.75) return pose('orbit', .64, .431, between(7.91, 9.75, .152, .178),
      .08 + (t - 7.91) * .176, .927)
    if (g.state.stage === 'result') {
      const summary = document.querySelector('#summary')
      if (summary.textContent.includes(' · ')) summary.textContent = summary.textContent.split(' · ').at(-1)
    }
    return pose('finish', .5, between(9.75, 11.85, .506, .56),
      between(9.75, 11.6, .13, .104), .41 + (t - 9.75) * .146, between(9.75, 11.85, .959, .586))
  }
  window.captureIsland = async target => {
    let changed = false
    while (frame < target) {
      frame++
      t = frame / fps
      while (script.length && script[0].at <= frame) {
        script.shift().action()
        changed = true
      }
      g.frame(1 / fps)
    }
    window.iris(frame < frames / 2 ? frame : frame - frames, .5, frame < frames / 2 ? .42 : .5)
    if (changed) await Promise.all([...document.images].filter(el => el.currentSrc || el.src).map(el => el.decode()))
  }
  window.cityReport = () => {
    const s = g.state
    return { events: cues, turn: s.board.turn, score: s.board.score, stage: s.stage, babylon: !g.stage.flat }
  }
}

export function arcade(fps) {
  const badge = document.querySelector('header')
  const cards = [...document.querySelectorAll('.cart')]
  const title = document.querySelector('h1')
  window.captureArcade = frame => {
    const t = frame / fps
    const smooth = v => {
      const x = Math.max(0, Math.min(1, v))
      return x * x * (3 - 2 * x)
    }
    // menu.js owns the seeded sky. Its clock is driven by the video here.
    window.stepSky(t * 1000 + 3000)
    window.iris(frame, .5, .5)
    const a = smooth(t / .49)
    badge.style.transform = 'translateY(' + (-25 * (1 - a)) + 'px)'
    title.style.transform = 'scale(' + (1.05 - .05 * a) + ')'
    for (const [i, card] of cards.entries()) {
      const q = smooth((t - .07 * i) / .4)
      card.style.transform = 'translateX(' + ((i ? 1 : -1) * (1 - q) * 112) + '%)'
      const image = card.querySelector('.backdrop')
      image.style.transform = 'scale(' + (1.011 + .044 * smooth(t / 2.55)) + ')'
    }
  }
}
