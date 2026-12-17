import test from 'node:test'
import assert from 'node:assert/strict'
import {results,selectFlight,flightName,share,duel,calendar,dateLabel,points,matchReport} from '../src/double.mjs'
import {simulate} from '../../formidable-ship-at-dawn/scripts/pilots.mjs'
import {encodeRace} from '../../formidable-ship-at-dawn/src/game/challenge.ts'
import { eventCode,eventPair } from '../src/event.mjs'

const seed=20270403
const flight=encodeRace(simulate(seed).tape)
const island='1.c2gqr.17dehyim2bqk5ptu9x'
const code='d1.'+flight+'~'+island

test('the short event code loads the original launch postcard from both tapes',()=>{
  assert.match(eventPair,/^d1\.r1\./)
  for(const s of ['HACK27','hack27','https://play.test/sub/#double=HACK27','#inference-island/double=hack27']){
    const challenge=duel(s)
    assert.equal(challenge.event,true)
    assert.equal(challenge.code,eventCode)
    assert.equal(challenge.seed,20270403)
    assert.equal(challenge.flight.score,208650)
    assert.equal(flightName(challenge.flight),'Easy')
    assert.equal(challenge.island.score,48)
    assert.deepEqual(challenge.links,duel(eventPair).links)
  }
  assert.equal(duel('HACK27extra'),null)
})

test('a friendly match gives both margins and never adds apps to flight points',()=>{
  const tape={difficulty:'normal'}
  const rival={flight:{tape,score:12300},island:{score:21}}
  assert.equal(matchReport({},rival),'Race their ghost. Build on the same island.')
  assert.equal(matchReport(rival,rival),'Flight tied. Island tied.')
  assert.equal(matchReport({flight:{tape,score:15625},island:{score:20}},rival),'You won the flight by 3,325 points. They won the island by 1 app.')
  assert.equal(matchReport({island:{score:0}},rival),'Race their ghost. They won the island by 21 apps.')
})

test('a double scores both input tapes, sharing just the URL fragment online',()=>{
  const game=duel(code)
  assert.equal(game.seed,seed)
  assert.equal(game.flight.tower,6)
  assert.equal(game.island.score,48)
  assert.deepEqual(game.links,['#race='+flight,'#island='+island])
  const url=share(code,'https://play.test/sub/?ref=a#invite')
  assert.equal(url,'https://play.test/sub/#double='+code)
  assert.equal(duel(url).code,code)
  assert.equal(share(code,'file:///home/test/arcade.html'),code)
  assert.equal(share(code,'http://127.0.0.1:5318/'),code)
  assert.equal(dateLabel(game.seed),'3 Apr 2027')
})

test('malformed dates, tapes, partial and cross-day scores cannot be invited',()=>{
  assert.equal(calendar(20270431),null)
  assert.equal(calendar(20260229),null)
  assert.ok(calendar(20280229))
  for(const c of [undefined,42,code+'#bad',code.slice(0,-1),code.replace('d1.','d2.'),code+'a'.repeat(4097),
    'd1.'+flight+'~1.c29nl.a9v6orw5msz1e2chjk','d1.bogus~'+island,code+'~'+island])assert.equal(duel(c),null)
})

test('the invitation form accepts both game URLs during a paired challenge',()=>{
  for(const name of ['ship-at-dawn','inference-island']) {
    const fragment='#'+name+'/double='+code
    assert.equal(duel(fragment).code,code)
    assert.equal(duel('https://play.test/sub/'+fragment).code,code)
    assert.equal(duel('file:///offline/game.html'+fragment).code,code)
  }
  assert.equal(duel('https://play.test/sub/#other/double='+code),null)
})

test('daily and challenge saves are scored on the matching calendar day only',()=>{
  const data={}
  const read=k=>data[k]
  assert.equal(results(read,seed).done,0)
  data['dawn1.ghost.'+seed]=flight
  data['fb-island-1:daily']='1.c29nl.a9v6orw5msz1e2chjk'
  assert.equal(results(read,seed).done,1)
  data['fb-island-1:duel-'+seed]=island
  data['fb-island-1:last']='1.c2gqr.12a9y65cevrixhsnpl'
  const mine=results(read,seed)
  assert.equal(mine.code,code)
  assert.equal(points(mine)[1],'48 apps')
  assert.equal(mine.done,2)
  assert.equal(results(read,20270404).done,0)
  data['dawn1.ghost.20270404']=flight
  assert.equal(results(read,20270404).done,0)
})

test('a shared 2D replay keeps its difficulty, score and controls on every route',()=>{
  for(const mode of ['easy','normal','hard','nightmare']){
    const game=simulate(seed,'expert',mode)
    const tape=encodeRace(game.tape)
    assert.equal(tape.slice(0,3),mode==='easy'?'r1.':'r3.')
    const pair='d1.'+tape+'~'+island
    const rival=duel(share(pair,'https://play.test/path/'))
    assert.equal(rival.flight.tape.difficulty,mode)
    assert.equal(rival.flight.score,game.score)
    assert.equal(rival.flight.tower,game.tower)
    assert.deepEqual(rival.flight.tape,game.tape)
    assert.deepEqual(rival.flight.splits,game.splits)
    assert.equal(rival.links[0],'#race='+tape)
    assert.equal(duel(pair.replace(/^d1\.r[13]\./,'d1.r2.')),null)
  }
})

test('saved flights use the last flown difficulty with Normal as fallback, and any can be shared',()=>{
  const data={'fb-island-1:daily':island,['dawn1.ghost.'+seed]:flight}
  const read=k=>data[k]
  for(const mode of ['normal','hard','nightmare']){
    const game=simulate(seed,'idle',mode)
    data['dawn1.ghost.'+mode+'.'+seed]=encodeRace(game.tape)
  }
  const modeKey='dawn1.lastDifficulty.'+seed
  for(const invalid of [null,'','__proto__','random']){
    data[modeKey]=invalid
    assert.equal(results(read,seed).flight.tape.difficulty,'normal')
  }
  data[modeKey]='hard'
  const scores=results(read,seed)
  assert.equal(scores.flights.length,4)
  assert.equal(scores.flight.tape.difficulty,'hard')
  assert.equal(selectFlight(scores,'easy').code,code)
  for(const mode of ['normal','hard','nightmare']){
    const selected=selectFlight(scores,mode)
    assert.equal(duel(selected.code).flight.tape.difficulty,mode)
    assert.equal(selected.island.score,48)
    assert.equal(selected.done,2)
  }
  assert.equal(scores.flight.tape.difficulty,'hard')
})

test('different difficulties, mislabeled tapes and 3D saves cannot win a head-to-head',()=>{
  const hard=encodeRace(simulate(seed,'idle','hard').tape)
  const data={
    'fb-island-1:daily':island,
    ['dawn1.ghost.'+seed]:flight,
    ['dawn1.ghost.hard.'+seed]:flight,
    ['dawn1.ghost.normal.'+seed]:hard,
  }
  const read=k=>data[k]
  const rival=duel('d1.'+hard+'~'+island)
  const mine=results(read,seed)
  assert.equal(mine.flights.length,1)
  assert.ok(mine.flight.score>rival.flight.score)
  assert.equal(matchReport(mine,rival),'Race their ghost. Island tied.')
  const pending=results(read,seed,'hard')
  assert.deepEqual(pending.flights,[])
  assert.equal(pending.done,1)
  assert.equal(pending.code,null)
  data['dawn1.ghost.hard.'+seed]=hard
  const matched=results(read,seed,'hard')
  assert.equal(matched.flights.length,1)
  assert.equal(matched.code,rival.code)
  assert.equal(matchReport(matched,rival),'Flight tied. Island tied.')
  for(const invalid of [hard,flight.replace('r1.','r2.')]){
    data['dawn1.ghost.'+seed]=invalid
    assert.equal(results(read,seed,'easy').flight,null)
  }
})

test('alternating between original and current Easy keeps the stronger ghost',()=>{
  const slower=encodeRace(simulate(seed,'idle').tape)
  const data={'fb-island-1:daily':island}
  for(const [old,recent] of [[flight,slower],[slower,flight]]){
    data['dawn1.ghost.'+seed]=old
    data['dawn1.ghost.easy.'+seed]=recent
    const saved=results(key=>data[key],seed)
    assert.equal(saved.flights.length,1)
    assert.equal(saved.code,code)
  }
})
