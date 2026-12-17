import { Flight, AGENT_MAX, HZ, DASH_TIME, lag, positionAt } from '../../formidable-ship-at-dawn/src/game/flight.ts'
import { PULSES, SECTOR, SECTORS, clamp, glitchY } from '../../formidable-ship-at-dawn/src/game/course.ts'
import { projection } from '../../formidable-ship-at-dawn/src/game/layout.ts'
import { courier, sidekick } from '../../formidable-ship-at-dawn/src/art/courier.ts'
import { token, hazard, roadblock, star, glow } from '../../formidable-ship-at-dawn/src/art/objects.ts'

const view=projection(720,326)
const { w,h,screenY }=view
// Zoom horizontally so a token, a bike and even the fifth agent read at phone size.
const size=view.avatar*1.9, stride=size*.32
const rider=lag(AGENT_MAX)*stride+36
const gold='#ffbd24', ice='#43efff', red='#ff2e45', white='#fff6d8'
const frames=(n,make)=>Array.from({length:n},(_,i)=>make(i))
let sprites
function atlas(){
  return sprites??={
    bikes:frames(8,i=>courier(i)),bots:frames(8,sidekick),
    walls:frames(8,i=>hazard(true,i)),bugs:frames(8,i=>hazard(false,i)),blocks:frames(8,roadblock),
    blue:frames(16,i=>token(true,i)),coins:frames(16,i=>token(false,i)),
    stars:{[ice]:star(ice),[gold]:star(gold),[white]:star(white),[red]:star(red)},
    lights:{[ice]:glow(ice),[gold]:glow(gold),[red]:glow(red)},
  }
}

// Banked upgrades and pickup ownership change on the musical grid. Run the
// actual game once so sample frames and the export can seek in any order.
function trace(tape){
  const game=new Flight(tape.seed,tape), effects=[]
  const squad=new Uint8Array(SECTORS*SECTOR+1), shield=new Uint8Array(squad.length)
  const ready=new Uint8Array(squad.length)
  const idle={axis:0,target:null}
  while(!game.finished){
    game.step(idle)
    if(Number.isInteger(game.pulse)){
      squad[game.pulse]=game.agents
      shield[game.pulse]=+game.guard
      ready[game.pulse]=Number(!game.dashLeft)
    }
    for(const e of game.events){
      if(e.spark||e.glitch) effects.push({at:game.pulse,kind:e.kind,
        y:(e.spark??e.glitch).y,pilot:e.pilot??0,blue:e.spark?.alt})
      else if(e.kind==='dash') effects.push({at:game.lastDash*PULSES,kind:'dash',pilot:0,y:positionAt(tape,game.lastDash*PULSES)})
    }
    game.events.length=0
  }
  return {game,squad,shield,ready,effects}
}

// Compare eight-second excerpts contained within one active delivery. Stop
// before a model gate would enter frame, and prefer a close match at the loop.
function highlight({game,squad,effects}){
  let start=0, best=-Infinity
  const length=8*PULSES, y=p=>positionAt(game.tape,p)
  for(let leg=0;leg<SECTORS;leg++){
    const base=leg*SECTOR
    const gate=game.course.drops.find(d=>d.at>=base && d.at<base+SECTOR)
    const last=gate?gate.at-2*PULSES:base+SECTOR-14
    for(let p=base+12;p+length<=last;p++){
      let weight=squad[p]*4-18*Math.abs(y(p)-y(p+length))
      for(let q=p;q<p+length;q++) weight+=Math.abs(y(q+1)-y(q))*5
      for(const e of effects){
        if(e.at<p||e.at>=p+length)continue
        if(e.kind==='token')weight+=1+(e.blue?3:0)+(e.pilot ? .6 : 0)
        else if(e.kind==='echo')weight+=.32
        else if(e.kind==='dash')weight+=e.at<p+length-4?6:2
        else if(e.kind==='break')weight+=8
        else if(e.kind==='hit')weight-=2
      }
      if(weight>=best){best=weight;start=p/PULSES}
    }
  }
  return start
}

/** Draw the player's own eight-second highlight over a caller-supplied sky. */
export function flightClip({tape}){
  const run=trace(tape), start=highlight(run)
  const {game,squad,shield,ready}=run
  const events=run.effects.filter(e=>e.at>=(start-1)*PULSES && e.at<=(start+8)*PULSES)
  // The five blue pickups connect to the gold path one pulse before
  // and after the detour. Keep those entrance and exit lines in the reel.
  const detours=game.tokens.filter(s=>s.bypass)
  const branches=[]
  const junction=at=>({at,y:game.course.route[at]})
  for(const [i,s] of detours.entries()){
    const prev=detours[i-1]
    branches.push([prev?.at===s.at-2?prev:junction(s.at-1),s])
    if(detours[i+1]?.at!==s.at+2)branches.push([s,junction(s.at+1)])
  }
  function draw(ctx,time){
    const art=atlas()
    const t=start+clamp(time,0,8), pulse=t*PULSES, beat=Math.floor(pulse)
    const agents=squad[beat], xAt=p=>rider+(p-pulse)*stride
    const yAt=p=>screenY(positionAt(tape,p))
    const y=yAt(pulse), frame=Math.floor(13*t)
    const tilt=clamp((yAt(pulse+.25)-yAt(pulse-.25))*.023,-.34,.34)
    const boost=tape.boosts.some(tick=>t>=tick/HZ && t<tick/HZ+DASH_TIME)
    ctx.save()
    ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip()
    ctx.imageSmoothingEnabled=false
    ctx.globalCompositeOperation='source-over'
    ctx.setLineDash([])
    function sprite(image,x,y,width,height=width,alpha=1,angle=0,smooth=false){
      ctx.globalAlpha=alpha
      ctx.imageSmoothingEnabled=smooth
      if(angle){
        ctx.save();ctx.translate(x,y);ctx.rotate(angle)
        ctx.drawImage(image,-width/2,-height/2,width,height)
        ctx.restore()
      }else ctx.drawImage(image,Math.round(x-width/2),Math.round(y-height/2),width,height)
    }
    function light(color,x,y,d,a,h=d){sprite(art.lights[color],x,y,d,h,a)}
    function line(color,x,y,u,v,width,alpha){
      ctx.globalAlpha=alpha;ctx.strokeStyle=color;ctx.lineWidth=width
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke()
    }
    let previous
    for(const s of game.tokens){
      if(s.alt||s.at<pulse-2)continue
      const x=xAt(s.at),sy=screenY(s.y)
      if(previous&&s.at-previous.at===2 && s.at>=pulse)
        line(white,x,sy,xAt(previous.at),screenY(previous.y),1.6,.38)
      if(x>w+stride*2)break
      previous=s
    }
    for(const [a,b] of branches){
      if(b.at<pulse)continue
      if(xAt(a.at)>w)break
      const ax=xAt(a.at),ay=screenY(a.y),bx=xAt(b.at),by=screenY(b.y)
      line('#080927',ax,ay,bx,by,4.6,.5)
      line(ice,ax,ay,bx,by,2.3,.8)
    }
    for(const g of game.hazards){
      const x=xAt(g.at)
      if(x>w+45)break
      if(x< -45 || (g.at<=pulse && g.passed))continue
      const sy=screenY(glitchY(g,pulse)), scale=g.wall?56:42
      if(g.blocker){
        const height=(g.size+.013)*view.span*2.06, width=.52*height
        const remaining=(g.at-pulse)/PULSES
        light(red,x,sy,width*2.6,.68+.13*Math.cos(t*10),height*1.78)
        sprite(art.blocks[frame%8],x,sy,width,height,1,0,true)
        if(remaining<=DASH_TIME-.1&&ready[beat]&&!boost){
          const len=width*.32, offset=width*(.59+remaining*.55)
          for(const d of [-1,1])for(const k of [-1,1]){
            const px=x+d*offset,py=sy+k*height*.52
            line(white,px,py,px,py-k*len,2,.96)
            line(white,px,py,px-d*len,py,2,.96)
          }
        }
        continue
      }
      light(red,x,sy,scale*1.48,.65,scale*1.7)
      sprite((g.wall?art.walls:art.bugs)[frame%8],x,sy,scale*.76,scale)
      line(red,x-scale*.54,sy,x+scale*.54,sy,1,.75)
    }
    for(const s of game.tokens){
      const x=xAt(s.at)
      if(x>w+38)break
      if(x< -28)continue
      const sy=screenY(s.y), elapsed=pulse-s.at
      if(s.owner>=0 && elapsed>=lag(s.owner)){
        if(s.charge && elapsed<lag(agents)){
          light(ice,x,sy,34,.5)
          sprite(art.stars[ice],x,sy,15,15,1,t*3)
        }
        continue
      }
      const a=clamp(1-(elapsed-lag(agents))*.46,.14,1)
      const d=s.alt?29:s.charge?27:24
      light(s.alt?ice:gold,x,sy,d*2.35,.61*a)
      sprite((s.alt?art.blue:art.coins)[(frame+s.at)%16],x,sy,d,d,a)
      if(s.charge){
        const theta=s.at+t*3.5
        sprite(art.stars[white],x+Math.cos(theta)*d*.55,sy+Math.sin(theta)*d*.53,14,14,a)
      }
    }

    // Render a short, tapered exhaust at the actual turbine position.
    function exhaust(x,y,s,angle,cold,fast){
      const dx=-s*(cold?.35:.4),dy=s*(cold?.083:.162)
      const sx=x+dx*Math.cos(angle)-dy*Math.sin(angle),sy=y+dx*Math.sin(angle)+dy*Math.cos(angle)
      const length=s*(fast?1.48:cold ? .62 : .87)
      const color=cold||fast?ice:gold
      const edge=sy-length*angle*.58
      light(color,sx-s*.19,sy,s*.95,.68,s*.48)
      line(color,sx,sy,sx-length,edge,s*.065,.56)
      line(white,sx,sy,sx-length*.57,sy+(edge-sy)*.57,s*.034,.98)
      for(let i=0;i<(cold?4:14);i++){
        const a=(i*.417+t*(2+i%4*.5))%1
        const py=sy+(edge-sy)*a+Math.sin(i*7.7)*s*(.035+.058*a)
        line(i%3===0?white:fast||cold?ice:i%2?red:gold,sx-a*length,py,sx-(a+.09)*length,py,s*.023,1-a*.77)
      }
    }
    ctx.fillStyle=ice;ctx.globalAlpha=.73
    for(let i=1;i<=lag(agents)*4;i++){
      const p=pulse-i*.25
      ctx.fillRect(Math.round(xAt(p))-1,Math.round(yAt(p))-1,3,3)
    }
    if(boost){
      for(let i=2;i>=1;i--)sprite(art.bikes[(frame-i+8)%8],rider-i*stride,yAt(pulse-i),size,size*48/76,.17,tilt,true)
      light(ice,rider,y,size*1.8,.53,size*1.08)
    }
    exhaust(rider,y,size,tilt,false,boost)
    for(let i=agents;i>=1;i--){
      const x=xAt(pulse-lag(i)),sy=screenY(game.agentY(i,pulse)),s=38-i
      exhaust(x,sy,s,0,true,false)
      sprite(art.bots[(frame+i)%8],x,sy,s,s*23/30,1,0,true)
    }
    // Derive every burst from its recorded contact, without mutable particles.
    for(const e of events){
      const age=(pulse-e.at)/PULSES
      const impact=e.kind!=='token'&&e.kind!=='echo', dash=e.kind==='dash'
      const life=impact ? .43 : e.kind==='echo' ? .19 : .29
      if(age<0||age>=life)continue
      const k=age/life, color=e.kind==='hit'?red:dash||e.blue||e.pilot||e.kind==='shield'?ice:gold
      const offset=dash?-.4:e.kind==='token'&&!e.pilot ? .37 : 0
      const cx=rider-lag(e.pilot)*stride+size*offset-age*(dash?155:89)
      const cy=screenY(e.y)+(dash?size*.15:0)
      const r=(impact?54:24)*Math.sqrt(k),n=impact?16:e.kind==='echo'?4:7
      for(let i=0;i<n;i++){
        const a=e.at+i*2.4, radius=r*(.55+(i%5)*.11)
        const px=cx+Math.cos(a)*radius*(dash?1.7:1), py=cy+Math.sin(a)*radius
        const d=(impact?14:10)*(1-k*.7)
        sprite(art.stars[i%3?color:white],px,py,d,d,1-k*k)
      }
    }
    // Keep the rider's eyes and scarf legible even during simultaneous pickups.
    sprite(art.bikes[frame%8],rider,y,size,size*48/76,1,tilt,true)
    if(shield[beat]||boost){
      ctx.globalAlpha=boost?1:.7;ctx.strokeStyle=ice;ctx.lineWidth=boost?3:2
      ctx.beginPath();ctx.ellipse(rider,y,size*.61,size*.45,tilt,t*3,t*3+Math.PI*2)
      ctx.setLineDash([41,6,9,6,24,4]);ctx.stroke()
    }
    ctx.restore()
  }
  return {start,draw}
}
