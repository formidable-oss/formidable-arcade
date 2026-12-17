import { dateLabel,flightName } from './double.mjs'
import { eventCode,eventPair } from './event.mjs'
import { FlatWorld,plate } from '../../formidable-inference-island/src/art/FlatWorld.ts'
import { art } from '../../formidable-inference-island/src/art/view.ts'
import { skyName } from '../../formidable-inference-island/src/art/Weather.ts'
import { award } from '../../formidable-inference-island/src/game/records.ts'

async function landscape(src) {
  const img=new Image()
  img.src=src
  await img.decode()
  return img
}

// Render all 18 of this player's buildings and the final release's weather.
// The small illustrated renderer uses the same camera as the Babylon island.
export async function makePostcard({flight,island,seed,code}) {
  const layer=document.createElement('canvas')
  const town=new FlatWorld(layer)
  const rider=document.querySelector('[data-game="ship-at-dawn"] .backdrop')
  const mark=document.querySelector('.badge img')
  try {
    const [sky]=await Promise.all([landscape(art(skyName(island.demand))),
      town.ready,rider.decode(),mark.decode(),document.fonts.ready,
      document.fonts.load('400 64px Pixel'),document.fonts.load('700 18px Mono')])
    const canvas=document.createElement('canvas')
    canvas.width=1200
    canvas.height=630
    const p=canvas.getContext('2d')
    const gold='#ffda19',paper='#fff9e6',ink='#080927'
    const text=(line,x,y,size,color=paper,font='Mono',align='center')=>{
      p.fillStyle=color
      p.font=(font==='Pixel'?400:700)+' '+size+'px '+font
      p.textAlign=align
      p.fillText(line,x,y)
    }
    const display=(line,x,y,size,color,shade)=>{
      text(line,x,y+7,size,ink,'Pixel')
      text(line,x,y+4,size,shade,'Pixel')
      text(line,x,y,size,color,'Pixel')
    }
    const spark=(x,y,n)=>{
      p.fillStyle='#ff4938'
      p.beginPath()
      for(let i=0;i<8;i++){
        const a=i/4*Math.PI,r=(i%2?.28:1)*n
        p.lineTo(x+r*Math.cos(a),y+r*Math.sin(a))
      }
      p.closePath();p.fill()
      p.fillStyle='#fff9e6';p.fillRect(x-3,y-3,6,6)
    }
    p.fillStyle=ink
    p.fillRect(0,0,1200,630)
    p.drawImage(sky,370,0,974,548)
    town.render({width:1200,height:630,ratio:1,x:918,y:264,scale:49,angle:plate.angle,elevation:plate.low},
      {board:island,stage:'result',selected:'agent',turnTime:2,time:1,hover:null,preview:null,reduced:true})
    p.drawImage(layer,0,0)
    p.save()
    p.beginPath()
    p.moveTo(0,0);p.lineTo(688,0);p.lineTo(545,555);p.lineTo(0,555);p.closePath()
    p.clip()
    p.drawImage(rider,-441,-4,1152,648)
    p.restore()
    p.lineWidth=6;p.strokeStyle=gold
    p.beginPath();p.moveTo(688,0);p.lineTo(545,555);p.stroke()
    const shade=p.createLinearGradient(0,0,0,630)
    for(const [offset,c] of [[0,'#080927'],[.11,'#080927ce'],[.23,'#08092700'],[.58,'#08092700'],[.79,'#080927eb'],[.94,ink]]){
      shade.addColorStop(offset,c)
    }
    p.fillStyle=shade
    p.fillRect(0,0,1200,630)
    p.drawImage(mark,37,22,82,59)
    text('Formidable',128,48,18,gold,'Mono','left')
    text('>_',128,72,18,'#ff5345','Mono','left')
    text('builders',159,72,18,gold,'Mono','left')
    display('Daily Double',600,67,61,paper,'#7166bb')
    spark(806,33,18)
    text(dateLabel(seed).toUpperCase(),1150,code===eventPair?48:60,21,gold,'Mono','right')
    if(code===eventPair)text('PLAY CODE · '+eventCode,1150,76,18,paper,'Mono','right')
    const details=(title,line,detail,x)=>{
      text(title.toUpperCase(),x,456,24,paper)
      display(line,x,544,88,gold,'#a94724')
      text(detail,x,594,23,'#d7dcff')
    }
    details('Ship at Dawn · '+flightName(flight),flight.score.toLocaleString('en-US'),flight.tower+' of 6 levels built',304)
    details('Inference Island',island.score+(island.score===1?' app':' apps'),award(island.score).title,896)
    spark(600,514,26)
    return canvas
  }finally{town.destroy()}
}
export async function downloadCard(result) {
  const c=await makePostcard(result)
  const link=document.createElement('a')
  link.download='Formidable-Daily-Double-'+result.seed+'-'+result.flight.tape.difficulty+'.png'
  link.href=c.toDataURL('image/png')
  document.body.append(link);link.click();link.remove()
}
