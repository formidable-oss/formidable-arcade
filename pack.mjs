// The two source games remain independent. This script assembles the optional
// one-file arcade, static-host edition and press kit from their verified releases.
import { readFileSync as read, writeFileSync as write, mkdirSync, cpSync, readdirSync, existsSync, mkdtempSync, renameSync, rmdirSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve, extname, join, relative, basename } from 'node:path'
import { gzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'

process.chdir(import.meta.dirname)
const games=['ship-at-dawn','inference-island']
const repo=name=>resolve('../formidable-'+name)
const dawn=repo(games[0]),island=repo(games[1])
const src=f=>read(f,'utf8')
const {buildSync}=createRequire(dawn+'/package.json')('esbuild')
const js=buildSync({entryPoints:['src/menu.js'],bundle:true,format:'iife',target:'es2022',write:false,minify:true}).outputFiles[0].text

const url=process.env.PUBLIC_ARCADE_URL
let base
if(url) {
  base=new URL(url)
  if(base.protocol!=='https:'||base.username||base.password||base.search||base.hash)throw Error('Use an HTTPS directory URL without credentials, fragment or query.')
  if(!base.pathname.endsWith('/'))base.pathname+='/'
}
function metadata(html,game) {
  const clean=html.replace(/\s*<meta property="og:url"[^>]*>/g,'').replace(/\s*<link rel="canonical"[^>]*>/g,'')
  const cover=game?'og.png':'arcade.png'
  const root=base?new URL(game?game+'/':'',base):null
  const out=clean.replace(/<meta property="og:image" content="[^"]+">/,()=>{
    const image=root?new URL(cover,root).href:'./'+cover
    const tags=root?'\n  <meta property="og:url" content="'+root.href+'">\n  <link rel="canonical" href="'+root.href+'">':''
    return '<meta property="og:image" content="'+image+'">'+tags
  })
  if(!out.includes('property="og:image"'))throw Error('Missing social preview')
  return out
}
function bind(html,offline){
  const next=offline?'#home':'../'
  const destination='href="'+next+'" title="Back to Formidable Arcade" aria-label="Back to Formidable Arcade"'
  const out=html.replace(/href="https:\/\/formidable.builders\/"[^>]*aria-label="Formidable Builders"/,destination)
    .replace('&gt;_</b> builders','‹</b> Arcade')
  if(!out.includes('Back to Formidable Arcade'))throw Error('Could not link the home button')
  return out
}
function zip(cwd,file){
  const staging=mkdtempSync(resolve('release/.zip-'))
  const target=staging+'/out.zip'
  execFileSync('zip',['-qr','-X','-n','.mp4:.webp:.png:.woff2',target,'.'],{cwd})
  renameSync(target,resolve('release',file))
  rmdirSync(staging)
}
for (const d of ['release','.qa','press'])mkdirSync(d,{recursive:true})
const dist=mkdtempSync(resolve('.qa/site-'))
mkdirSync(dist+'/art')
for(const a of ['GeistMono-Bold.woff2','Geist-SemiBold.woff2','GeistPixel-Square.woff2','OFL.txt']){
  cpSync(island+'/public/fonts/'+a,dist+'/art/'+a)
}
for(const a of ['formidable.svg','ship-at-dawn.svg','icon.svg'])cpSync(dawn+'/public/brand/'+a,dist+'/art/'+a)
cpSync(island+'/public/brand/inference-island.svg',dist+'/art/inference-island.svg')
cpSync(dawn+'/public/art/launch.webp',dist+'/art/dawn.webp')
execFileSync('magick',[island+'/press/key-art.png','-quality','92','-define','webp:method=6',dist+'/art/island.webp'])
const menu=src('src/index.html')
write(dist+'/index.html',metadata(menu,'').replace('  <!-- games -->\n',''))
cpSync('src/menu.css',dist+'/menu.css')
write(dist+'/menu.js',js)
const mime={'.woff2':'font/woff2','.webp':'image/webp','.svg':'image/svg+xml'}
const data=file=>'data:'+mime[extname(file)]+';base64,'+read(dist+'/'+file).toString('base64')
const cartridges=[]
for(const name of games){
  const game=repo(name),web=game+'/release/'+name+'-web.zip'
  mkdirSync(dist+'/'+name)
  execFileSync('unzip',['-qq',web,'-d',dist+'/'+name])
  const index=dist+'/'+name+'/index.html'
  write(index,metadata(bind(src(index),false),name))
  let offline=bind(src(game+'/release/'+name+'.html'),true)
  if(name==='ship-at-dawn'){
    const art=offline.match(/globalThis\.DAWN_ART=(\{[^{}]+\});/)
    if(!art)throw Error('Missing flight art table')
    const images=JSON.parse(art[1])
    const skies=Object.fromEntries(['city','aurora','dawn'].map(key=>[key,images[key]]))
    for(const key in skies)delete images[key]
    cartridges.push('<script type="application/json" id="flight-art">'+JSON.stringify(skies)+'</script>')
    offline=offline.replace(art[0],()=> 'globalThis.DAWN_ART={...__FB_IMAGE_SET__,...'+JSON.stringify(images)+'};')
  }
  if(name==='inference-island') {
    // Reuse the game's illustration assets for the in-browser scorecard.
    const art=offline.match(/globalThis\.ISLAND_ART=(\{[^{}]+\});/)
    if(!art||!JSON.parse(art[1])['plate-kit'])throw Error('Missing island art table')
    cartridges.push('<script type="application/json" id="island-art">'+art[1]+'</script>')
    offline=offline.replace(art[0],'globalThis.ISLAND_ART=__FB_IMAGE_SET__;')
  }
  // Engine bundles can contain literal HTML strings. Bind only the document end.
  const end=/<\/body>\s*<\/html>\s*$/i
  if(!end.test(offline))throw Error('Missing document ending for '+name)
  offline=offline.replace(end,closing=>'<script type="module">'+src('src/cartridge.js')+'</script>'+closing)
  const data=gzipSync(offline,{level:9}).toString('base64')
  cartridges.push('<script type="application/x-cartridge" id="data-'+name+'" data-gzip="yes">'+data+'</script>')
}
const css=src('src/menu.css').replace(/url\('([^']+)'\)/g,(_,s)=>'url("'+data(s)+'")')
const offline=menu.replace(/<meta property="og:image(?:\:[a-z]+)?"[^>]+>/g,'')
  .replace(/(src|href)="(\.\/art\/[^"]+)"/g,(_,attr,file)=>attr+'="'+data(file)+'"')
  .replace('<link rel="stylesheet" href="./menu.css">',()=>'<style>'+css+'</style>')
  .replace('<!-- games -->',()=>'<script type="text/plain" id="font-license">'+src(dist+'/art/OFL.txt')+'</script>'+cartridges.join('\n'))
  .replace('<script src="./menu.js"></script>',()=>'<script>'+js.replace(/<\/script/gi,'<\\/script')+'</script>')
write('release/Formidable-Arcade.html',offline)
if(!existsSync('press/arcade.png'))throw Error('Include the launcher’s social preview')
cpSync('press/arcade.png',dist+'/arcade.png')
if(existsSync('dist'))renameSync('dist',mkdtempSync(resolve('.qa/previous-'))+'/site')
renameSync(dist,'dist')
zip('dist','Formidable-Arcade-web.zip')
if(process.argv.includes('--press')){
  const kit=mkdtempSync(resolve('.qa/kit-'))
  const media=(from,to)=>{
    mkdirSync(to,{recursive:true})
    for(const f of readdirSync(from).filter(n=>/^[a-z0-9-]+\.(png|gif|mp4|md)$/i.test(n)))cpSync(from+'/'+f,to+'/'+f)
  }
  for(const name of games)media(repo(name)+'/press',kit+'/'+name)
  media('press',kit)
  write(kit+'/LAUNCH.md',src('press/LAUNCH.md').replace(/\.\.\/\.\.\/formidable-([a-z-]+)\/press\//g,'$1/'))
  zip(kit,'Formidable-Arcade-press.zip')
  rmSync(kit,{recursive:true})
}
if(process.argv.includes('--source')){
  const kit=mkdtempSync(resolve('.qa/source-'))
  const copy=(folder,entries)=>{
    const dest=join(kit,basename(folder))
    for(const name of entries)cpSync(join(folder,name),join(dest,name),{
      recursive:true,
      filter:from=>!relative(folder,from).split('/').some(s=>s.startsWith('.')&&s!=='.gitignore'),
    })
  }
  const common=['.gitignore','README.md','src','scripts','tests','press','docs']
  for(const name of games)copy(repo(name),[...common,'art-source','public','package.json','package-lock.json','index.html','tsconfig.json','vite.config.ts'])
  copy(process.cwd(),[...common,'check.mjs','pack.mjs','release.mjs'])
  write(kit+'/START-HERE.md',src('docs/SOURCE.md')
    .replace('(PLAYTEST.md)','(formidable-arcade/docs/PLAYTEST.md)')
    .replace('(TEASER.md)','(formidable-arcade/docs/TEASER.md)'))
  zip(kit,'Formidable-Arcade-source.zip')
  rmSync(kit,{recursive:true})
}
const outputs=['Formidable-Arcade.html','Formidable-Arcade-web.zip','Formidable-Arcade-press.zip','Formidable-Arcade-source.zip'].filter(f=>existsSync('release/'+f))
const hashes=outputs.map(f=>createHash('sha256').update(read('release/'+f)).digest('hex')+'  '+f)
write('release/SHA256SUMS',hashes.join('\n')+'\n')
console.log(hashes.join('\n'))
