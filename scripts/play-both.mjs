// Release playthrough from fresh storage. The pilot reads the public in-game clock,
// steers with browser input and uses no debug API. --share fakes the OS sheet only.
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { strict as assert } from 'node:assert'
import { execFileSync } from 'node:child_process'
import { mkdir,mkdtemp,writeFile,readFile,rm } from 'node:fs/promises'
import { DIFFICULTIES, MODES, PULSES, generateCourse } from '../../formidable-ship-at-dawn/src/game/course.ts'
import { DASH_TIME } from '../../formidable-ship-at-dawn/src/game/flight.ts'
import { projection } from '../../formidable-ship-at-dawn/src/game/layout.ts'
import { decodeRace } from '../../formidable-ship-at-dawn/src/game/challenge.ts'
import { decode,encode } from '../../formidable-inference-island/src/game/board.ts'
import { duel } from '../src/double.mjs'
const require=createRequire(resolve('../formidable-inference-island/package.json'))
const {chromium,firefox,webkit}=require('playwright')
const {preview}=await import(pathToFileURL(require.resolve('vite')).href)
const engine=process.env.ENGINE||'chromium'
const web=process.argv.includes('--web')
const phone=process.argv.includes('--phone')
const sheet=process.argv.includes('--share')
const mode=process.argv.find(s=>s.startsWith('--mode='))?.slice(7)??'normal'
assert.ok(MODES.includes(mode),'Choose --mode='+MODES.join('|'))
const dir=resolve('.qa/play-'+[engine,web?'web':'file',phone?'touch':'mouse',mode].join('-')+(sheet?'-share':''))
await mkdir(dir,{recursive:true})
const [width,height]=phone?[390,844]:[1440,900]
const seed=20270403,course=generateCourse(seed,mode)
const gates=course.glitches.filter(g=>g.blocker)
const v=projection(width,height)
const solution=decode('1.c2gqr.17dehyim2bqk5ptu9x')
const startTime=new Date('2027-04-03T19:00:00Z')
const browser=await ({chromium,firefox,webkit})[engine].launch({
  headless:process.env.HEADED!=='1',
  ...(engine==='chromium'?{args:['--enable-unsafe-swiftshader']}:{}),
  ...(engine==='webkit'&&process.env.PLAYWRIGHT_WEBKIT_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_WEBKIT_EXECUTABLE_PATH}:{}),
})
let server,dist
const p=await browser.newPage({viewport:{width,height},hasTouch:phone,isMobile:phone&&engine!=='firefox',acceptDownloads:true})
p.setDefaultTimeout(50000)
const shot=s=>p.screenshot({path:dir+'/'+s+'.png'})
const game=web?p:p.frameLocator('#player iframe')
const click=async (selector,scope=game)=>phone?scope.locator(selector).tap():scope.locator(selector).click()
const png=async (selector,name,scope=game)=>{
  const down=p.waitForEvent('download')
  await click(selector,scope)
  const data=await readFile(await (await down).path())
  assert.equal(data.readUInt32BE(16),1200)
  assert.equal(data.readUInt32BE(20),630)
  await writeFile(dir+'/'+name+'.png',data)
}
const errors=[]
let url=pathToFileURL(resolve('release/Formidable-Arcade.html')).href
const checkShare=async (scope,name,content)=>{
  if(!sheet)return
  const control=scope.locator('#device-share')
  const note=scope.locator(name==='arcade'?'#note':'#copied')
  const calls=()=>control.evaluate(()=>window.sent)
  assert.deepEqual(await calls(),[])
  await shot(name+'-sharing')
  await click('#device-share',scope) // User cancels
  assert.equal(await note.textContent(),'')
  await click('#device-share',scope) // Platform rejects
  assert.match(await note.textContent(),/Copy/)
  await click('#device-share',scope) // Platform accepts
  assert.equal(await note.textContent(),'')
  const attempts=await calls()
  assert.equal(attempts.length,3)
  for(const payload of attempts){
    if(web){
      assert.equal(payload.url,content)
      assert.ok(payload.url.startsWith(url))
      assert.ok(payload.text&&payload.title)
      if(name==='arcade')assert.ok(payload.text.includes(DIFFICULTIES[mode].name))
    }else assert.deepEqual(payload,{text:content})
  }
  assert.ok(await scope.locator('#copy').isEnabled())
  console.log(name,'share data, cancel and copy fallback passed')
}
try{
  if(web){
    dist=await mkdtemp(resolve(dir,'site-'))
    execFileSync('unzip',['-qq',resolve('release/Formidable-Arcade-web.zip'),'-d',dist])
    if(sheet){
      // Intercept the reserved test origin. No DNS, deployment or platform calls.
      url='https://arcade.test/party/play/'
      await p.route(/^https?:/,route=>{
        const href=route.request().url().split(/[?#]/)[0]
        if(!href.startsWith(url))return route.abort()
        const file=resolve(dist,href.slice(url.length)+(href.endsWith('/')?'index.html':''))
        if(!file.startsWith(dist+'/'))return route.abort()
        return route.fulfill({path:file})
      })
    }else{
      server=await preview({base:'/party/play/',configFile:false,root:process.cwd(),build:{outDir:dist},preview:{host:'127.0.0.1',port:0,open:false}})
      url='http://127.0.0.1:'+server.httpServer.address().port+'/party/play/'
    }
  }
  if(sheet)await p.addInitScript(()=>{
    window.sent=[]
    Object.defineProperties(navigator,{
      canShare:{value:data=>Boolean(data.url||data.text)},
      share:{value:async data=>{
        window.sent.push(data)
        if(window.sent.length===1)throw new DOMException('Cancel','AbortError')
        if(window.sent.length===2)throw new DOMException('Denied','NotAllowedError')
      }},
    })
  })
  p.on('pageerror',e=>errors.push(e.message.slice(0,200)))
  p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url().slice(0,150))})
  p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(url))errors.push('External resource '+r.url().slice(0,120))})
  if(!web)await p.context().setOffline(true)
  await p.clock.setFixedTime(startTime)
  await p.goto(url)
  assert.equal(await p.locator('#progress').innerText(),'0 / 2')
  await click('main a[data-game="ship-at-dawn"]',p)
  await game.locator('#start:enabled').waitFor()
  assert.equal(await game.locator('#mode-name').textContent(),'Normal')
  if(mode!=='normal'){
    await click('#difficulty')
    await click('[data-mode="'+mode+'"]')
  }
  assert.equal(await game.locator('#mode-name').textContent(),DIFFICULTIES[mode].name)
  await click('#start')
  const x=Math.round(width*.58)
  // Keep one finger down for steering, as in the flight guide. A second
  // finger triggers dash. Other engines fall back to individual taps.
  const touch=phone&&engine==='chromium'?await p.context().newCDPSession(p):null
  const send=(type,touchPoints)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints})
  let held=false
  const kit=phone?['context','local','open']:['swarm','cache','turbo']
  if(!phone){await p.mouse.move(x,height/2);await p.mouse.down()}
  const clock=game.locator('#clock')
  const captures=[12,36,69,87]
  let last=-1,dash=-10
  const started=Date.now()
  while(Date.now()-started<180000){
    const stamp=await clock.textContent()
    const [h,m]=stamp.split(':').map(Number)
    const t=((h*60+m+120)%1440)/5
    if(t>=95.8)break
    if(!Number.isFinite(t)||t===last){await p.waitForTimeout(22);continue}
    const pulse=t*PULSES
    const drop=course.drops.find(d=>d.at>=pulse&&d.at-pulse<13)
    const target=drop?(kit.includes(drop.top)?.27:.73):course.route[Math.round(pulse+1.65)]??.5
    const y=Math.round(v.screenY(target))
    const pilot={x,y,id:1}
    if(touch){
      await send(held?'touchMove':'touchStart',[pilot])
      held=true
    }else if(phone)await p.touchscreen.tap(x,y)
    else await p.mouse.move(x,y)
    // Keep a charge for the next gate on Hard and Nightmare. The HUD
    // updates in fifths of a second, so leave a little reaction time.
    const cooldown=t>47&&kit.includes('cache')?2.16:4.16
    const ahead=(gates.find(g=>g.at>=pulse)?.at??Infinity)/PULSES-t
    const cruise=ahead>cooldown+.3&&t%16>=3.3&&t%16<11.8
    if(t-dash>=cooldown&&(ahead<=DASH_TIME-.1||cruise)) {
      if(touch){
        await send('touchStart',[pilot,{x:Math.round(width*.24),y:Math.round(height*.62),id:2}])
        await send('touchEnd',[])
        held=false
      }else if(phone)await click('#dash')
      else await p.keyboard.press('Space')
      dash=t
    }
    if(t>=captures[0]){const n=captures.shift();await shot('night-'+n);console.log('In flight',stamp)}
    last=t
  }
  if(touch&&held)await send('touchEnd',[])
  if(!phone)await p.mouse.up()
  await game.locator('#ending:visible').waitFor()
  await shot('flight-result')
  const total=Number((await game.locator('#total').innerText()).replaceAll(',',''))
  await png('#postcard','flight-card')
  await click('#share')
  const flightLink=await game.locator('#share-code').inputValue()
  const tape=flightLink.split('#race=').at(-1)
  assert.equal(flightLink,sheet&&web?url+'ship-at-dawn/#race='+tape:tape)
  await checkShare(game,'flight',flightLink)
  const rival=decodeRace(tape)
  assert.equal(rival?.score,total)
  assert.match(tape,mode==='easy'?/^r1\./:/^r3\./)
  assert.equal(rival.tape.difficulty,mode)
  console.log('Reconstructed',mode,'from',rival.tape.positions.length,'altitudes and',rival.tape.boosts.length,'dashes')
  assert.equal(await game.locator('#verdict').textContent(),DIFFICULTIES[mode].name+' · '+rival.tower+' of 6 levels built')
  if(mode==='easy')assert.ok(rival.tower>=DIFFICULTIES.easy.goal,'Expected to win on Easy')
  assert.equal(rival.tape.seed,seed)
  console.log('Finished in',((Date.now()-started)/1000).toFixed(2),'seconds, banked',total,'points and',rival.tower,'levels')
  await click('#close')
  await click('#home')
  await click('.brand')
  await p.locator('#progress').filter({hasText:'1 / 2'}).waitFor()
  await click('main a[data-game="inference-island"]',p)
  await game.locator('#daily:enabled').waitFor()
  await click('#daily')
  for(const [turn,{id,kind}] of solution.moves.entries()){
    if(turn===0)await p.waitForTimeout(800)
    const first=solution.offers[turn][0]===kind
    await click(first?'#first':'#second')
    const plot='#plot-'+id
    if(phone)await click(plot)
    else await game.locator(plot).hover()
    if(turn===12) {
      assert.match(await game.locator('#catch').innerText(),/12 apps/)
      await shot('six-at-once')
    }
    await click(phone?'#confirm':plot)
    if(turn<17)await game.locator('#turn').filter({hasText:'Turn '+(turn+2)+' /'}).waitFor()
  }
  await game.locator('#ending:visible').waitFor()
  assert.equal(await game.locator('#total').innerText(),'48')
  await shot('city-result')
  await png('#card','city-card')
  await click('#share')
  const cityLink=await game.locator('#code').inputValue()
  assert.equal(cityLink,(sheet&&web?url+'inference-island/#island=':'')+encode(solution))
  await checkShare(game,'city',cityLink)
  await click('#close')
  await click('#home')
  await click('#brand')
  await p.locator('#progress').filter({hasText:'2 / 2'}).waitFor()
  await shot('earned')
  await click('#double',p)
  assert.ok((await p.locator('.result small').first().innerText()).includes(DIFFICULTIES[mode].name))
  assert.ok(await p.locator('#flight-level').isHidden())
  const both=await p.locator('#duo').inputValue()
  const verified=duel(both)
  assert.equal(both,(sheet&&web?url+'#double=':'')+verified.code)
  await checkShare(p,'arcade',both)
  assert.equal(verified.flight.score,total)
  assert.equal(verified.flight.tape.difficulty,mode)
  assert.equal(verified.island.score,48)
  assert.equal(verified.links[0],'#race='+tape)
  assert.equal(verified.links[1],'#island='+encode(solution))
  await png('#download','both-card',p)
  const replay=p.waitForEvent('download',{timeout:60000})
  await click('#gif',p)
  const gif=await readFile(await (await replay).path())
  assert.equal(gif.subarray(0,6).toString(),'GIF89a')
  assert.equal(gif.readUInt16LE(6),720)
  assert.equal(gif.readUInt16LE(8),900)
  await writeFile(dir+'/both.gif',gif)
  assert.deepEqual(errors,[])
  const summary={engine,release:web?'nested URL':'offline',phone,seed,mode,score:total,levels:rival.tower,apps:verified.island.score,code:both}
  await writeFile(dir+'/run.json',JSON.stringify(summary,null,2))
  console.log('Complete. Three 1200×630 PNGs, a 720×900 GIF and a verified Daily Double.')
}catch(e){
  console.error('Browser errors',errors.slice(0,4))
  await shot('fault')
  throw e
}finally{
  await browser.close()
  await server?.close()
  if(dist)await rm(dist,{recursive:true})
}
