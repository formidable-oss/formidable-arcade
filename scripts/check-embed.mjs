// Model a viewer that can run scripts but grants neither shared storage nor
// access to sibling and parent documents. No page is published during the test.
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { readFile } from 'node:fs/promises'
import { strict as assert } from 'node:assert'

const { chromium }=createRequire(resolve(import.meta.dirname,'../../formidable-ship-at-dawn/package.json'))('playwright')
const release=await readFile(resolve(import.meta.dirname,'../release/Formidable-Arcade.html'),'utf8')
async function check(browser,gpu) {
  const page=await browser.newPage({viewport:{width:728,height:500},reducedMotion:'reduce'})
  page.setDefaultTimeout(50000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message.slice(0,200)))
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text().slice(0,200))})
  page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url().slice(0,150))})
  await page.context().setOffline(true)
  await page.setContent('<iframe title="Arcade" sandbox="allow-scripts" width="712" height="475"></iframe>')
  await page.locator('iframe').evaluate((frame,source)=>{frame.srcdoc=source},release)
  const menu=page.frameLocator('iframe'),game=menu.frameLocator('#player iframe')
  await menu.locator('[data-game="ship-at-dawn"]').click()
  await game.locator('#start:enabled').waitFor()
  await game.locator('#difficulty').click()
  await game.locator('[data-mode="nightmare"]').click()
  assert.equal(await game.locator('#mode-name').textContent(),'Nightmare')
  await game.locator('#start').click()
  await game.locator('#pause').click()
  await game.locator('#exit').click()
  await game.locator('.brand').click()
  await menu.locator('#double').click()
  assert.match(await menu.locator('#prompt').innerText(),/blocks local saves/)
  await menu.locator('#event').click()
  await menu.locator('#double.invited').waitFor()
  await menu.locator('[data-game="inference-island"]').click()
  await game.locator('#accept').waitFor()
  assert.match(await game.locator('#modal-heading').innerText(),/48 apps/)
  await game.locator('#accept').click()
  await game.locator('#plot-1').click()
  await game.locator('#turn').filter({hasText:'Turn 2 /'}).waitFor()
  await game.locator('#menu').click()
  await game.locator('#home-menu').click()
  await game.locator('#brand').click()
  await menu.locator('#double.invited:visible').waitFor()
  assert.deepEqual(errors,[])
  console.log('Isolated embed passed both games, blocked storage, challenge and return navigation',gpu?'with WebGL.':'without WebGL.')
}
for(const gpu of [true,false]){
  const browser=await chromium.launch({args:gpu?['--enable-unsafe-swiftshader']:['--disable-webgl']})
  try{await check(browser,gpu)}finally{await browser.close()}
}
