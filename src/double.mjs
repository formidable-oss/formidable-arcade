// Use both games' actual decoders. A challenge contains only inputs for a
// common UTC day, never a name, raw score or an address to navigate to.
import { decodeRace, encodeRace, savedRace } from '../../formidable-ship-at-dawn/src/game/challenge.ts'
import { DIFFICULTIES, MODES } from '../../formidable-ship-at-dawn/src/game/course.ts'
import { decode, encode, dailySeed } from '../../formidable-inference-island/src/game/board.ts'
import { eventCode,eventPair } from './event.mjs'

export function calendar(seed) {
  const stamp=String(seed)
  if(!/^[1-9]\d{7}$/.test(stamp))return null
  const d=new Date(Date.UTC(+stamp.slice(0,4),+stamp.slice(4,6)-1,+stamp.slice(6)))
  return dailySeed(d)===seed?d:null
}
export function duel(input) {
  if(typeof input!=='string'||input.length>4096)return null
  const raw=input.trim().split(/#(?:(?:ship-at-dawn|inference-island)\/)?double=/).at(-1)
  const event=raw.toUpperCase()===eventCode
  const code=event?eventCode:raw
  const parts=/^d1\.(r[13]\.[a-zA-Z0-9_-]+)~(1\.[a-z0-9]+\.[a-z0-9]{18})$/.exec(event?eventPair:code)
  if(!parts)return null
  const island=decode(parts[2])
  if(!island?.done||!calendar(island.seed))return null
  const flight=decodeRace(parts[1])
  if(flight?.tape.seed!==island.seed)return null
  return {seed:island.seed,flight,island,code,event,links:['#race='+parts[1],'#island='+parts[2]]}
}
export function flightName(flight) {
  return DIFFICULTIES[flight.tape.difficulty].name
}
/** The original unscoped save is an Easy flight. A friend's invitation
 * selects one ruleset even if another local record has a higher score. */
export function results(read,seed=dailySeed(),required) {
  const flights=[]
  for(const mode of MODES) {
    if(required && mode!==required)continue
    const saved=savedRace(key=>read('dawn1.'+key),seed,mode)
    if(saved)flights.push(saved)
  }
  // A day's island can also be played from a friend's link.
  let island=null
  for(const key of ['daily','duel-'+seed,'best','last']) {
    const b=decode(read('fb-island-1:'+key))
    if(b?.done&&b.seed===seed&&(!island||b.score>island.score))island=b
  }
  return selectFlight({seed,flights,island},required??read('dawn1.lastDifficulty.'+seed))
}
export function selectFlight({seed,flights,island},mode) {
  const flight=flights.find(p=>p.tape.difficulty===mode)??flights.find(p=>p.tape.difficulty==='normal')??flights[0]??null
  const done=Number(!!flight)+Number(!!island)
  const code=done===2?'d1.'+encodeRace(flight.tape)+'~'+encode(island):null
  return {seed,flights,flight,island,done,code}
}
export function share(code,href) {
  const uri=new URL(href)
  if(!['https:','http:'].includes(uri.protocol)||['localhost','127.0.0.1','[::1]'].includes(uri.hostname))return code
  uri.search=''
  uri.hash='double='+code
  return uri.href
}
export function dateLabel(seed) {
  return calendar(seed).toLocaleDateString('en-GB',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'})
}
export function points(scores) {
  const apps=scores.island?.score
  return [scores.flight?scores.flight.score.toLocaleString('en-US')+' pts':null,
    scores.island?apps+' app'+(apps===1?'':'s'):null]
}
/** Points and apps are different games. A split remains a split. */
export function matchReport(mine,rival) {
  const describe=(title,ours,theirs,unit,invite)=>{
    if(!ours)return invite
    const gap=ours.score-theirs.score
    if(!gap)return title+' tied.'
    return (gap>0?'You won the ':'They won the ')+title.toLowerCase()+' by '+
      Math.abs(gap).toLocaleString('en-US')+' '+unit+(Math.abs(gap)===1?'':'s')+'.'
  }
  const sameMode=mine.flight?.tape.difficulty===rival.flight.tape.difficulty
  return describe('Flight',sameMode?mine.flight:null,rival.flight,'point','Race their ghost.')+' '+
    describe('Island',mine.island,rival.island,'app','Build on the same island.')
}
