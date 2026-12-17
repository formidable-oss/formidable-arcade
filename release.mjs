// Build each game before assembling the collection so screens, assets and replays agree.
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'

process.chdir(import.meta.dirname)
const env={...process.env}
let root
if(env.PUBLIC_ARCADE_URL) {
  root=new URL(env.PUBLIC_ARCADE_URL)
  if(root.protocol!=='https:'||root.username||root.password||root.hash||root.search){
    throw Error('Use an HTTPS directory URL without credentials, fragment or query.')
  }
  if(!root.pathname.endsWith('/'))root.pathname+='/'
}
const run=(file,args,options={})=>execFileSync(file,args,{stdio:'inherit',env,...options})
for(const name of ['ship-at-dawn','inference-island']){
  const cwd=resolve('../formidable-'+name)
  const gameURL=root?new URL(name+'/',root).href:''
  run('npm',['run','release'],{cwd,env:{...env,PUBLIC_GAME_URL:gameURL}})
}
run(process.execPath,['--test','tests/*.test.mjs'])
run(process.execPath,['pack.mjs','--press','--source'])
run(process.execPath,['check.mjs'])
run(process.execPath,['scripts/check-embed.mjs'])
run(process.execPath,['scripts/verify.mjs'])
