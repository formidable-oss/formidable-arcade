import { dateLabel,flightName } from './double.mjs'
import { eventCode,eventPair } from './event.mjs'
import { flightClip } from './flight-clip.mjs'
import { createGif } from './gif.mjs'
import { FlatWorld,plate } from '../../formidable-inference-island/src/art/FlatWorld.ts'
import { Effects } from '../../formidable-inference-island/src/art/effects.ts'
import { activeDrop,art,visuals } from '../../formidable-inference-island/src/art/view.ts'
import { skyName } from '../../formidable-inference-island/src/art/Weather.ts'
import { review } from '../../formidable-inference-island/src/game/review.ts'
import { award } from '../../formidable-inference-island/src/game/records.ts'

const width=720,height=900,frames=120,fps=15
const gold='#ffda19',paper='#fff9e6',ink='#080927'
const canvas=()=>{
  const c=document.createElement('canvas')
  c.width=width;c.height=height
  return c
}

async function picture(src){
  const img=new Image()
  img.src=src
  await img.decode()
  return img
}

// Each launch gets five frames. Hold the highest-paying cluster for a closer look.
function timeline(island){
  const {best,frames}=review(island)
  const turns=frames.map((data,i)=>({...data,start:i?2+(i-1)*5+(best&&i>best?10:0):0}))
  return frame=>turns.findLast(turn=>turn.start<=frame)
}

function header(p,{seed,flight,island,code},sky,mark,flightLogo,cityLogo){
  function text(line,x,y,size,color=paper,font='Mono',align='center'){
    p.font=(font==='Pixel'?400:700)+' '+size+'px '+font
    p.textAlign=align
    p.fillStyle=color
    p.fillText(line,x,y)
  }
  function display(line,x,y,size,color,shade){
    text(line,x,y+5,size,ink,'Pixel')
    text(line,x,y+3,size,shade,'Pixel')
    text(line,x,y,size,color,'Pixel')
  }
  p.save()
  p.beginPath()
  p.moveTo(0,0);p.lineTo(width,0);p.lineTo(width,441);p.lineTo(0,473);p.closePath()
  p.clip()
  p.fillStyle=ink
  p.fillRect(0,0,width,474)
  p.drawImage(sky,-180,0,1120,467)
  const shade=p.createLinearGradient(0,0,0,480)
  for(const [offset,c] of [[0,ink],[.14,'#080927b0'],[.32,'#08092711'],[.58,'#08092712'],[.79,'#080927b5'],[.94,ink]]){
    shade.addColorStop(offset,c)
  }
  p.fillStyle=shade
  p.fillRect(0,0,width,480)
  p.drawImage(mark,18,16,63,45)
  text('Formidable',89,37,15,gold,'Mono','left')
  text('>_',89,56,15,'#ff5345','Mono','left')
  text('builders',110,56,15,gold,'Mono','left')
  display('Daily Double',362,54,46,paper,'#7166bb')
  text(dateLabel(seed).toUpperCase(),696,49,19,gold,'Mono','right')
  p.drawImage(flightLogo,19,355,190,190*262/510)
  display(flight.score.toLocaleString('en-US'),333,421,58,gold,'#a94724')
  text(flightName(flight).toUpperCase(),690,389,17,gold,'Mono','right')
  text(flight.tower+' of 6 levels built',690,416,19,paper,'Mono','right')
  p.restore()
  p.save()
  p.beginPath()
  p.moveTo(0,473);p.lineTo(width,440);p.lineTo(width,height);p.lineTo(0,height);p.closePath()
  p.clip()
  const wash=p.createLinearGradient(0,0,371,0)
  wash.addColorStop(0,'#090927d6')
  wash.addColorStop(1,'#09092700')
  p.fillStyle=wash
  p.fillRect(0,440,400,height-440)
  p.restore()
  p.lineWidth=5
  p.strokeStyle=gold
  p.beginPath()
  p.moveTo(0,473);p.lineTo(width,440)
  p.stroke()
  p.drawImage(cityLogo,22,523,239,239*67/126)
  const apps=island.score+(island.score===1?' app':' apps')
  display(apps,135,720,55,gold,'#a94724')
  text(award(island.score).title,135,758,21)
  if(code===eventPair){
    text('PLAY CODE',32,870,16,paper,'Mono','left')
    text(eventCode,137,870,24,gold,'Mono','left')
  }else text('FORMIDABLE.BUILDERS',27,872,16,gold,'Mono','left')
}

function spark(p,x,y,r){
  p.fillStyle='#ff4938'
  p.beginPath()
  for(let i=0;i<8;i++){
    const a=i/4*Math.PI,rad=(i%2?.28:1)*r
    p.lineTo(x+rad*Math.cos(a),y+rad*Math.sin(a))
  }
  p.closePath();p.fill()
  p.fillStyle=paper
  p.fillRect(x-2,y-2,4,4)
}

export async function makeReel(result){
  const {island,flight}=result
  const scene=canvas()
  const p=scene.getContext('2d',{alpha:false,willReadFrequently:true})
  const clip=flightClip(flight)
  const layer=canvas(),flourish=canvas()
  const town=new FlatWorld(layer)
  const glow=new Effects(flourish)
  const at=timeline(island)
  const view={width,height,ratio:1,x:482,y:639,scale:46.5,angle:plate.angle,elevation:plate.low}
  const up=clip.start>=75?'dawn':clip.start>=27?'aurora':'city'
  const logos=['.badge img','img.dawn','img.island'].map(sel=>document.querySelector(sel))
  const [upper,skies]=await Promise.all([
    picture(globalThis.DAWN_ART?.[up]||'./ship-at-dawn/art/'+up+'.webp'),
    Promise.all(island.demands.map(kind=>picture(art(skyName(kind))))),
    town.ready,...logos.map(img=>img.decode()),document.fonts.ready,
    document.fonts.load('400 64px Pixel'),document.fonts.load('700 18px Mono'),
  ])
  const backdrops=skies.map(sky=>{
    const base=canvas(),ctx=base.getContext('2d')
    ctx.fillStyle=ink
    ctx.fillRect(0,0,width,height)
    ctx.drawImage(sky,-82,416,890,504)
    header(ctx,result,upper,...logos)
    // Cache each opaque sky and its lettering as pixels to avoid a graphics
    // transfer to the readback canvas on every frame.
    return ctx.getImageData(0,0,width,height)
  })
  // Each camera remains fixed. All motion comes from the two input tapes.
  const draw=frame=>{
    const {board,move,reward,start}=at(frame)
    const turnTime=(frame-start)/fps*1.6
    const state={board,stage:'replay',turnTime,time:frame/fps,reduced:false,selected:move?.kind||'gpu',hover:null,preview:null}
    p.putImageData(backdrops[island.demands.indexOf(activeDrop(state))],0,0)
    p.save()
    p.translate(0,60)
    clip.draw(p,frame/fps)
    p.restore()
    town.render(view,state)
    glow.clear()
    if(move)glow.arrive(move.id,reward,turnTime)
    if(board.done)glow.celebrate(turnTime)
    glow.draw(view,state,0)
    p.drawImage(layer,0,0)
    p.drawImage(flourish,0,0)
    for(let i=0;i<18;i++){
      p.fillStyle=i<board.turn?visuals[island.demands[Math.floor(i/6)]].hex:'#485080'
      p.fillRect(34+i*11+Math.floor(i/6)*3,788,8,9)
    }
    spark(p,360,456,18+Math.sin(frame*.2)*2)
    return p.getImageData(0,0,width,height).data
  }
  return {draw,close:()=>town.destroy()}
}

// Yield between batches so the dialog can close, even during a slow export.
export async function downloadReel(result,signal,progress){
  signal.throwIfAborted()
  const reel=await makeReel(result)
  try {
    signal.throwIfAborted()
    let last=performance.now()
    const yieldToBrowser=async()=>{
      await new Promise(resolve=>setTimeout(resolve,0))
      signal.throwIfAborted()
      last=performance.now()
    }
    const samples=[]
    for(const i of [3,32,55,80,112]){
      samples.push(reel.draw(i))
      if(performance.now()-last>34)await yieldToBrowser()
    }
    const gif=createGif(width,height,samples)
    samples.length=0
    const clock=i=>Math.round(i*100/fps)
    for(let i=0;i<frames;i++) {
      if(performance.now()-last>34){
        progress(Math.floor(i/frames*100))
        await yieldToBrowser()
      }
      gif.add(reel.draw(i),clock(i+1)-clock(i))
    }
    const url=URL.createObjectURL(new Blob([gif.finish()],{type:'image/gif'}))
    const link=document.createElement('a')
    link.download='Formidable-Daily-Double-'+result.seed+'-'+result.flight.tape.difficulty+'.gif'
    link.href=url
    document.body.append(link);link.click();link.remove()
    setTimeout(()=>URL.revokeObjectURL(url),60000)
  }finally{reel.close()}
}
