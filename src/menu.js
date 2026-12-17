import { dateLabel,duel,flightName,matchReport,points,results,selectFlight,share } from './double.mjs'
import { downloadCard } from './postcard.mjs'
import { downloadReel } from './reel.mjs'
import { eventCode } from './event.mjs'

const byId=id=>document.getElementById(id)
const cards=[...document.querySelectorAll('.cart')]
const player=byId('player')
const menu=document.querySelector('main')
const embedded=Boolean(byId('data-inference-island'))
const scores=byId('scores')
const doubles=byId('double')
const rows=[...document.querySelectorAll('.result')]
const flightSelect=byId('flight-level')
const homeLinks=cards.map(c=>c.href)
let current=0
let ticket=0
let mine,rival
let shareData
let available=true

// The handheld edition stores the miniature artwork once. The island renderer
// and the Daily Double card both use these exact same sprites and panoramas.
if(embedded){
  globalThis.ISLAND_ART=JSON.parse(byId('island-art').textContent)
  globalThis.DAWN_ART=JSON.parse(byId('flight-art').textContent)
}
else globalThis.ISLAND_ART=Object.fromEntries(
  ['plate-title','plate-board','plate-kit','agent','gpu','model','sky','sky-gpu','sky-agent']
    .map(name=>[name,'./inference-island/art/'+name+'.webp']))

function select(i){
  current=i
  cards.forEach((card,n)=>card.classList.toggle('chosen',n===current))
}
cards.forEach((card,i)=>{
  card.addEventListener('pointerenter',()=>{
    select(i)
    if(cards.includes(document.activeElement))card.focus({preventScroll:true})
  })
  card.addEventListener('focus',()=>select(i))
  card.addEventListener('click',event=>{
    select(i)
    if(embedded&&location.protocol==='about:'){
      // srcdoc resolves anchor hrefs against the surrounding page URL.
      event.preventDefault()
      location.hash=card.getAttribute('href')
    }
  })
})
function keys(e){
  if(e.metaKey||e.altKey||e.ctrlKey||e.repeat||menu.hidden||scores.open)return
  if(['ArrowRight','ArrowLeft','ArrowUp','ArrowDown'].includes(e.key)) {
    e.preventDefault()
    select(1-current)
    cards[current].focus({preventScroll:true})
  }else if(e.key==='1'||e.key==='2'){
    e.preventDefault()
    cards[Number(e.key)-1].click()
  }else if(e.key==='Enter'||e.key===' '){
    if(document.activeElement.closest('a.badge,button'))return
    e.preventDefault()
    cards[current].click()
  }
}
window.addEventListener('keydown',keys)

function refresh(){
  available=true
  mine=results(key=>{
    try{return localStorage.getItem(key)}
    catch{available=false;return null}
  },rival?.seed,rival?.flight.tape.difficulty)
  byId('saved').hidden=mine.flights.length<2
  flightSelect.replaceChildren(...mine.flights.map(f=>new Option(flightName(f),f.tape.difficulty)))
  if(mine.flight)flightSelect.value=mine.flight.tape.difficulty
  paintScores()
}
flightSelect.onchange=()=>{
  mine=selectFlight(mine,flightSelect.value)
  byId('note').textContent=''
  paintScores()
}
function paintScores(){
  const day=dateLabel(mine.seed)
  const personal=points(mine)
  const target=rival?points(rival):[]
  const complete=mine.done===2
  const flight=rival?.flight??mine.flight
  const level=flight?flightName(flight):''
  doubles.classList.toggle('complete',complete)
  doubles.classList.toggle('invited',!!rival)
  byId('label').textContent=complete?'Share daily double':rival?.event?'Hack ’27':rival?'Friend’s challenge':'Daily double'
  byId('progress').textContent=mine.done+' / 2'
  byId('date').textContent=day.toUpperCase()
  byId('heading').textContent=rival?.event?'Formidable Hack':rival?'Head to head':'Daily double'
  byId('prompt').textContent=!available?'This browser blocks local saves. Both games still work. Enable storage to keep your results.':
    rival?.event&&!mine.done?'Beat the 208,650-point ghost above Bucharest. Match a perfect 48 on the island. Play either one first.':
    rival?matchReport(mine,rival)+(complete?'':' Your best runs count.'):
    complete?'Send a friend both replays, save a scorecard or make a GIF of your best runs.':
    mine.done?'One down. Finish the other daily game to unlock your card and challenge a friend.':
    'Finish both daily games to get one scorecard. Your best runs count until midnight UTC.'
  cards.forEach((card,i)=>{
    const score=personal[i]
    doubles.querySelectorAll('i')[i].classList.toggle('won',!!score)
    const badge=card.querySelector('.trophy')
    badge.hidden=!score&&!target[i]
    const tag=i===0&&level?level+' · ':''
    if(i===0&&score&&target[i]){
      const gap=mine.flight.score-rival.flight.score
      const full=document.createElement('span'),short=document.createElement('span')
      full.textContent='You '+score.replace(' pts','')+' · Rival '+target[i].replace(' pts','')
      short.textContent=gap?(gap>0?'Ahead by ':'Behind by ')+Math.abs(gap).toLocaleString('en-US'):'Tied'
      badge.replaceChildren(tag,full,short)
    }else{
      badge.textContent=tag+(target[i]?(score?'You '+score+' · ':'')+'Rival '+target[i]:score?'★ '+score:'')
    }
    card.href=(embedded||rival)?'#'+card.dataset.game+(rival?'/double='+rival.code:''):homeLinks[i]
    const b=rows[i]
    b.querySelector('span').textContent=score||((i===0?'Fly':'Build')+' ›')
    b.querySelector('small').textContent=tag+(target[i]?'Rival · '+target[i]:
      score?(i===0?mine.flight.tower+' of 6 levels built':'18 moves played'):'')
  })
  byId('earned').hidden=!complete
  byId('leave').hidden=!rival
  byId('event').hidden=!!rival
  if(complete){
    const value=share(mine.code,location.href)
    const offline=value===mine.code
    byId('duo').value=value
    byId('explain').textContent=offline?'Enter this code under Daily double.':'One link carries both replays.'
    byId('copy').textContent=offline?'Copy code':'Copy link'
    shareData=offline?{text:value}:{title:'Formidable Arcade',url:value,
      text:'My Daily Double was '+personal[0]+' on '+level+' and '+personal[1]+'. Can you beat both?'}
    byId('device-share').hidden=typeof navigator.share!=='function'||navigator.canShare?.(shareData)===false
  }
}
rows.forEach((b,i)=>b.onclick=()=>{scores.close();cards[i].click()})
doubles.onclick=()=>{
  refresh()
  byId('entry').value=''
  byId('join').open=false
  byId('note').textContent=''
  scores.showModal()
  scores.scrollTop=0
  ;(mine.code?byId('copy'):rows[mine.flight?1:0]).focus({preventScroll:true})
}
byId('close').onclick=()=>scores.close()
scores.onclick=e=>{
  if(e.target!==scores)return
  const r=scores.getBoundingClientRect()
  if(e.clientX<r.left||e.clientY<r.top||e.clientX>r.right||e.clientY>r.bottom)scores.close()
}
byId('join').querySelector('form').onsubmit=e=>{
  e.preventDefault()
  const invitation=duel(byId('entry').value)
  if(!invitation){byId('note').textContent='That daily double is incomplete or invalid.';return}
  scores.close()
  location.hash='double='+invitation.code
  select(0)
  cards[0].focus({preventScroll:true})
}
byId('leave').onclick=()=>{scores.close();location.hash=''}
byId('event').onclick=()=>{scores.close();location.hash='double='+eventCode}
byId('duo').onclick=e=>e.currentTarget.select()
byId('device-share').onclick=async()=>{
  const note=byId('note')
  note.textContent=''
  try{await navigator.share(shareData)}
  catch(e){if(e.name!=='AbortError')note.textContent='Sharing unavailable. Use Copy instead.'}
}
byId('copy').onclick=async()=>{
  const field=byId('duo')
  let ok=false
  try{await navigator.clipboard.writeText(field.value);ok=true}
  catch{field.focus();field.select();try{ok=document.execCommand('copy')}catch{}}
  byId('note').textContent=ok?'Copied.':'Select the text above and copy it.'
}
byId('download').onclick=async()=>{
  const button=byId('download')
  button.disabled=true
  flightSelect.disabled=true
  try{await downloadCard(mine);byId('note').textContent='Scorecard ready.'}
  catch{byId('note').textContent='Couldn’t save the card. Try copying your challenge.'}
  finally{button.disabled=false;flightSelect.disabled=byId('gif').disabled}
}

byId('gif').onclick=async()=>{
  const button=byId('gif')
  const controller=new AbortController()
  const stop=()=>controller.abort()
  scores.addEventListener('close',stop,{once:true})
  const note=byId('note')
  button.disabled=true
  flightSelect.disabled=true
  button.textContent='GIF 0%'
  note.textContent='Making your 8-second replay on this device…'
  try{
    await downloadReel(mine,controller.signal,n=>{button.textContent='GIF '+n+'%'})
    note.textContent='Replay GIF ready.'
  }catch{
    if(!controller.signal.aborted)note.textContent='Couldn’t save the animation. Try the PNG instead.'
  }finally{
    scores.removeEventListener('close',stop)
    button.textContent='Save GIF'
    button.disabled=false
    flightSelect.disabled=byId('download').disabled
  }
}

function back(){
  // Replace the active game in history so Back never restarts it.
  const hash=rival?'#double='+rival.code:''
  try{history.replaceState(null,'',location.href.split('#')[0]+hash);void openGame()}
  catch{location.hash=hash}
}
window.addEventListener('message',event=>{
  const game=player.firstElementChild
  if(embedded&&game&&event.source===game.contentWindow&&event.data==='formidable-arcade:home')back()
})

// Offline cartridges remain inert until picked. A hosted invitation also opens
// in a frame so the two challenges retain their common return address.
async function openGame(){
  const n=++ticket
  const parts=location.hash.slice(1).split('/')
  const index=cards.findIndex(c=>c.dataset.game===parts[0])
  const incoming=parts[index<0?0:1]
  rival=incoming?.startsWith('double=')?duel(incoming.slice(7)):null
  const status=byId('status')
  const wasPlaying=menu.hidden
  scores.close()
  player.replaceChildren()
  menu.hidden=false
  document.body.classList.remove('playing')
  status.textContent=''
  refresh()
  if(incoming?.startsWith('double=')&&!rival){
    status.textContent='That challenge is incomplete. Today’s games are ready.'
    return
  }
  if(index<0||(!embedded&&!rival)){
    if(wasPlaying)cards[current].focus({preventScroll:true})
    if(rival)status.textContent=(rival.event?'Formidable Hack':'Friend’s challenge')+' · '+dateLabel(rival.seed)
    return
  }
  select(index)
  const title=index===0?'Ship at Dawn':'Inference Island'
  status.textContent='Opening '+title+'…'
  try {
    const game=document.createElement('iframe')
    game.allow='fullscreen; autoplay'
    game.title=title
    const invite=rival?.links[index]||''
    game.addEventListener('load',()=>{
      if(n!==ticket)return
      if(!embedded&&game.contentDocument){
        const home=game.contentDocument.querySelector('#brand, .brand')
        home?.addEventListener('click',e=>{e.preventDefault();back()})
        game.contentWindow.addEventListener('keydown',e=>{
          if(e.altKey&&e.key==='Escape'){e.preventDefault();back()}
        })
      }
    })
    if(embedded){
      const data=byId('data-'+cards[index].dataset.game).textContent.trim()
      const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0))
      const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
      const source=await new Response(stream).text()
      if(n!==ticket)return
      // Share a single set of images on disk while keeping each running game
      // independent of access to its host's DOM, including sandboxed embeds.
      const art=byId(index===0?'flight-art':'island-art').textContent
      game.srcdoc=source.replace('__FB_IMAGE_SET__',()=>art)
        .replace('<html ',()=>'<html data-invite="'+invite.replaceAll('&','&amp;').replaceAll('"','&quot;')+'" ')
    }else game.src=homeLinks[index]+invite
    player.append(game)
    menu.hidden=true
    document.body.classList.add('playing')
    // Let an invitation dialog open in the focused frame on first paint.
    game.focus({preventScroll:true})
  }catch{
    status.textContent='Couldn’t open this game. Open the full file in a current desktop browser.'
  }
}
window.addEventListener('hashchange',openGame)
window.addEventListener('pageshow',()=>{if(!menu.hidden&&!scores.open)refresh()})
window.addEventListener('storage',()=>{if(!menu.hidden&&!scores.open)refresh()})
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!menu.hidden&&!scores.open)refresh()})
// Keep an already-open scorecard available to copy across midnight.
scores.addEventListener('close',()=>{if(!menu.hidden)refresh()})
function nextDay(){
  const midnight=new Date()
  midnight.setUTCHours(24,0,0,50)
  setTimeout(()=>{
    if(!rival&&!menu.hidden&&!scores.open)refresh()
    nextDay()
  },Math.max(1,midnight.getTime()-Date.now()))
}
nextDay()
openGame()

// Sparse drifting stars, with independent seeds so input never changes the sky.
const sky=document.getElementById('sky')
const p=sky.getContext('2d')
let seed=20270403
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const stars=Array.from({length:290},()=>({x:random(),y:random(),v:random(),l:random(),z:random()}))
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
let width=1,height=1,last=-100,frame=0
function resize(){
  width=innerWidth
  height=innerHeight
  const scale=Math.min(2,devicePixelRatio||1)
  sky.width=Math.round(width*scale)
  sky.height=Math.round(height*scale)
  p.setTransform(scale,0,0,scale,0,0)
  last=-100
  window.cancelAnimationFrame(frame)
  frame=requestAnimationFrame(draw)
}
function draw(ms){
  if(!reduced.matches)frame=requestAnimationFrame(draw)
  if(menu.hidden||ms-last<40)return
  last=ms
  p.clearRect(0,0,width,height)
  const t=reduced.matches?1:ms*.001
  for(const s of stars) {
    const x=(s.x*width+-t*2*s.z+width*3000)%width,y=s.y*height,r=.66+s.l*1.35
    p.fillStyle=s.z<.2?'#a4ceda':s.z<.7?'#8f93df':'#f9edab'
    p.globalAlpha=(.28+s.l*.49)*(.72+.22*Math.sin(6.28*s.x+t*(s.v+1)))
    p.fillRect(x,y,r,r)
    if(s.v>.975&&s.l>.54){p.fillRect(x-r*1.54,y,r*4,r);p.fillRect(x,y-r*1.54,r,4*r)}
  }
  p.globalAlpha=1
}
window.addEventListener('resize',resize)
reduced.addEventListener('change',resize)
window.addEventListener('pageshow',resize)
resize()
