import { strict as assert } from 'node:assert'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream,readFileSync as read } from 'node:fs'
import { resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'

process.chdir(resolve(import.meta.dirname,'..'))
const prefix='release/Formidable-Arcade'
const files=['.html','-web.zip','-source.zip','-press.zip']
const list=read('release/SHA256SUMS','utf8').trim().split('\n')
for(const ext of files) {
  const name=prefix+ext
  const hash=createHash('sha256')
  for await (const chunk of createReadStream(name))hash.update(chunk)
  assert.ok(list.includes(hash.digest('hex')+'  '+name.slice(8)),'Checksum differs for '+name)
}
const inspect=kind=>{
  const path=prefix+'-'+kind+'.zip'
  execFileSync('unzip',['-tq',path])
  const contents=execFileSync('unzip',['-Z1',path],{encoding:'utf8'}).trim().split('\n')
  assert.equal(new Set(contents).size,contents.length)
  for(const name of contents){
    assert.ok(!name.startsWith('/')&&!name.includes('\\'))
    assert.ok(!/(^|\/)(?:\.\.|node_modules|\.git|\.qa|\.env[^/]*|\.DS_Store|release)(\/|$)/.test(name),name)
    if(kind==='web')assert.ok(!/\.(?:map|ts|mjs|mp4|md|zip|log)$/.test(name),name)
    if(kind==='press'&&!name.endsWith('/'))assert.ok(/\.(png|gif|mp4|md)$/.test(name),name)
  }
  console.log(kind,contents.filter(n=>!n.endsWith('/')).length,'files verified')
  return {
    has:file=>assert.ok(contents.includes(file),'Missing '+file),
    read:file=>execFileSync('unzip',['-p',path,file],{maxBuffer:32*1024*1024}),
    contents,
  }
}
const web=inspect('web'),press=inspect('press'),source=inspect('source')
const base=process.env.PUBLIC_ARCADE_URL?.replace(/\/?$/,'/')
for(const game of ['','ship-at-dawn/','inference-island/']) {
  const html=web.read(game+'index.html').toString()
  const cover=game?'og.png':'arcade.png'
  const img=web.read(game+cover)
  assert.equal(img.readUInt32BE(16),1200)
  assert.equal(img.readUInt32BE(20),630)
  const uri=base?new URL(game+cover,base).href:'./'+cover
  assert.ok(html.includes('property="og:image" content="'+uri+'"'),game+' social preview')
  if(base)assert.ok(html.includes('rel="canonical" href="'+new URL(game,base).href+'"'))
  else assert.ok(!html.includes('rel="canonical"'))
  assert.ok(!html.includes('/home/')&&!html.includes('file:///'))
  for(const [,asset] of html.matchAll(/(?:src|href)="\.\/([^"#]+?)"/g)){
    web.has(game+asset+(asset.endsWith('/')?'index.html':''))
  }
  if(game){
    assert.ok(html.includes('Back to Formidable Arcade'))
    press.has(game+'title.png')
    press.has(game+'title-portrait.png')
    press.has(game+game.slice(0,-1)+'.mp4')
    web.has(game+'fonts/OFL.txt')
    for(const f of ['package-lock.json','docs/ART.md','src/main.ts','README.md','tests/audio.test.mjs']){
      source.has('formidable-'+game+f)
    }
  }
}
for(const f of ['ship-at-dawn/brand/Phaser-LICENSE.txt','ship-at-dawn/brand/Matter-LICENSE.txt',
  'ship-at-dawn/brand/EventEmitter3-LICENSE.txt','inference-island/brand/Babylon-LICENSE.txt',
  'inference-island/brand/Babylon-NOTICE.txt','art/OFL.txt'])web.has(f)
for(const f of ['arcade.png','daily-double.png','daily-double.gif','formidable-arcade-vertical.mp4','LAUNCH.md'])press.has(f)
for(const f of ['nightmare.mp4','couriers.png','roadblock.png','difficulty.png','nightmare-complete.png','LAUNCH.md'])press.has('ship-at-dawn/'+f)
for(const f of ['tests/difficulty.test.mjs','scripts/modes.mjs','scripts/nightmare-race.txt','scripts/kit.mjs','src/art/pelican.ts'])source.has('formidable-ship-at-dawn/'+f)
for(const [,link] of press.read('LAUNCH.md').toString().matchAll(/\]\(([^:)]+)\)/g))press.has(link)
const clip=press.read('daily-double.gif')
assert.equal(clip.subarray(0,6).toString(),'GIF89a')
assert.equal(clip.readUInt16LE(6),720)
assert.equal(clip.readUInt16LE(8),900)
assert.equal(clip.at(-1),0x3b)
for(const f of ['START-HERE.md','formidable-arcade/release.mjs','formidable-arcade/src/double.mjs','formidable-arcade/press/arcade.png'])source.has(f)

const offline=read(prefix+'.html','utf8')
const cartridges=[...offline.matchAll(/<script type="application\/x-cartridge" id="data-([^"]+)"[^>]*>([^<]+)<\/script>/g)]
assert.equal(cartridges.length,2)
for(const [,game,data] of cartridges) {
  const html=gunzipSync(Buffer.from(data,'base64')).toString()
  assert.equal(html.split('__FB_IMAGE_SET__').length,2)
  assert.ok(html.replace(/<\/body>\s*<\/html>\s*$/i,'').endsWith(
    '<script type="module">'+read('src/cartridge.js','utf8')+'</script>'))
  assert.ok(html.includes('Back to Formidable Arcade')&&html.includes('id="licenses"'))
  assert.ok(html.includes('SIL Open Font License'))
  assert.ok(html.includes(game==='ship-at-dawn'?'Arnout Kazemier':'The Babylon.js team'))
  assert.ok(!/\/(?:home|Users)\/[a-z\d_.-]+\//i.test(html)&&!html.includes('file:///'))
  assert.ok(!/<script[^>]+ src=|<link rel="stylesheet"|<img[^>]+ src="(?!data:)/i.test(html),game+' offline assets')
}
console.log('Portable cartridges, licenses, media, safe paths, preview URLs and SHA-256 verified.')
