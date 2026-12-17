// Use either game's locked Playwright installation to test the combined editions.
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { mkdir,mkdtemp,rm } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { strict as assert } from 'node:assert'
import { checkDouble } from './scripts/check-double.mjs'
const require=createRequire(resolve('../formidable-inference-island/package.json'))
const {chromium,firefox,webkit}=require('playwright')
const {preview}=await import(pathToFileURL(require.resolve('vite')).href)
await mkdir('.qa',{recursive:true})
const staging=await mkdtemp(resolve('.qa/distribution-'))
execFileSync('unzip',['-qq',resolve('release/Formidable-Arcade-web.zip'),'-d',staging])
const server=await preview({base:'/play/arcade/',configFile:false,root:process.cwd(),build:{outDir:staging},preview:{host:'127.0.0.1',port:0,open:false}})
const base='http://127.0.0.1:'+server.httpServer.address().port+'/play/arcade/'
const portable=pathToFileURL(resolve('release/Formidable-Arcade.html')).href
const keep=process.argv.includes('--press')
const which=process.env.ENGINE||'chromium'
const browser=await ({chromium,webkit,firefox})[which].launch({
  headless:process.env.HEADED!=='1',
  ...(which==='chromium'?{args:['--enable-unsafe-swiftshader']}:{}),
  ...(which==='webkit'&&process.env.PLAYWRIGHT_WEBKIT_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_WEBKIT_EXECUTABLE_PATH}:{}),
})
const only=process.argv.includes('--double')
let count=0
try{
  if(!only){
  for(const [w,h] of [[1440,900],[390,844],[320,568],[844,390],[568,320],[1024,768],[820,1180],[1200,630]]){
    const touch=w<885
    const p=await browser.newPage({viewport:{width:w,height:h},hasTouch:touch,isMobile:touch&&which!=='firefox',reducedMotion:'reduce'})
    await p.context().setOffline(true)
    await p.goto(portable)
    const result=await p.evaluate(async()=>{
      await document.fonts.ready
      const covers=[...document.images].every(img=>img.complete&&img.naturalWidth>0)
      const cards=[...document.querySelectorAll('.cart')].map(e=>{
        const b=e.getBoundingClientRect()
        return [b.left,b.top,b.right,b.bottom].map(Math.round)
      })
      return {cards,covers,viewport:[innerWidth,innerHeight],scroll:[document.body.scrollWidth,document.body.scrollHeight]}
    })
    await p.screenshot({path:'.qa/'+which+'-'+w+'x'+h+'.png'})
    if(keep&&which==='chromium'&&w===1200)await p.screenshot({path:'press/arcade.png'})
    if(keep&&which==='chromium'&&w===390)await p.screenshot({path:'press/arcade-portrait.png'})
    assert.ok(result.covers)
    assert.ok(result.viewport[0]<=w+1&&result.scroll[0]<=w+1,JSON.stringify({w,h,...result}))
    assert.ok(result.cards.every(([x,y,a,b])=>x>=-2&&y>=-2&&a<=w+2&&b<=h+2),JSON.stringify({w,h,...result}))
    await p.close()
    count++
  }
  console.log(which,count,'selector viewports fit')
  for(const [url,touch] of [[portable,true],[base,false]]){
    const embedded=url===portable
    const label=which+(embedded?'-single':'-web')
    const p=await browser.newPage(touch?{viewport:{width:390,height:844},hasTouch:true,deviceScaleFactor:1,isMobile:which!=='firefox'}:{viewport:{width:1280,height:800}})
    const errors=[]
    p.setDefaultTimeout(50000)
    p.on('pageerror',e=>{errors.push(e.message.slice(0,200));console.log('Error',e.message.slice(0,130))})
    p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url().slice(0,120))})
    p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(base))errors.push('External resource '+r.url().slice(0,120))})
    if(embedded)await p.context().setOffline(true)
    const shot=async n=>p.screenshot({path:'.qa/'+label+'-'+n+'.png'})
    const click=async selector=>{
      const scope=selector.startsWith('main ')||!embedded?p:p.frameLocator('#player iframe')
      if(touch)await scope.locator(selector).tap();else await scope.locator(selector).click()
    }
    const game=embedded?p.frameLocator('#player iframe'):p
    try {
      await p.goto(url)
      await p.evaluate(()=>document.fonts.ready)
      if(touch)await click('main a[data-game="ship-at-dawn"]')
      else {
        await p.keyboard.press('ArrowRight')
        await p.locator('a[data-game="inference-island"].chosen').waitFor()
        await p.locator('a[data-game="ship-at-dawn"]').hover()
        await p.locator('a[data-game="ship-at-dawn"].chosen:focus').waitFor()
        await p.keyboard.press('Enter')
      }
      await game.locator('#start:enabled').waitFor()
      assert.equal(await game.locator('#mode-name').textContent(),'Normal')
      await shot('dawn')
      await click('#difficulty')
      await click('[data-mode="hard"]')
      assert.equal(await game.locator('#mode-name').textContent(),'Hard')
      await click('#route')
      await click('#trailer')
      await click('#start')
      await game.locator('#opponent').waitFor()
      await click('#dash')
      await click('#pause')
      await click('#exit')
      await click('.brand')
      await p.locator('main:visible').waitFor()
      assert.equal(await p.locator('iframe').count(),0)
      if(touch)await click('main a[data-game="inference-island"]')
      else {await p.keyboard.press('ArrowRight');await p.keyboard.press('Enter')}
      await game.locator('#daily:enabled').waitFor()
      await p.waitForTimeout(760)
      await shot('island')
      await click('#daily')
      await click('#plot-1')
      if(touch)await click('#confirm')
      await game.locator('#turn').filter({hasText:'Turn 2 /'}).waitFor()
      await click('#menu')
      await click('#home-menu')
      await click('#brand')
      await p.locator('main:visible').waitFor()
      await click('main a[data-game="inference-island"]')
      await game.locator('#daily:enabled').waitFor()
      assert.equal(await game.locator('#daily-label').innerText(),'Resume daily')
      await click('#daily')
      await click('#undo')
      await game.locator('#turn').filter({hasText:'Turn 1 /'}).waitFor()
      await click('#menu')
      await click('#home-menu')
      await click('#challenge')
      await click('#rivals button:first-child')
      await click('#study')
      await click('#skip')
      assert.equal(await game.locator('#total').innerText(),'18')
      await click('#take')
      await game.locator('#rival').filter({hasText:'Beat 18'}).waitFor()
      await click('#menu')
      await click('#home-menu')
      await click('#brand')
      await p.locator('main:visible').waitFor()
      assert.deepEqual(errors,[])
      console.log(label,'passed both games, race, challenge, resume, back')
    } catch (e) {
      await shot('failure')
      console.error(label,'failed',await p.evaluate(()=>document.body.innerText.slice(0,340)))
      throw e
    } finally {await p.close()}
  }
  }
  for(const [url,touch] of [[portable,true],[base,false]])await checkDouble(browser,which,url,touch,keep)
} finally{
  await browser.close()
  await server.close()
  await rm(staging,{recursive:true})
}
