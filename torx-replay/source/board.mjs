import {evaluate,sample} from './kernel.mjs'
const levels=['Observer','Asker','Crafter','Power','Weaver','Builder','Architect','Orchestrator','Unicorn']
function validHandle(s){if(typeof s!=='string'||!/^[a-zA-Z0-9_]{1,30}$/.test(s))throw TypeError('Invalid public handle');return s}
const short=s=>typeof s==='string'?s.slice(0,1000):''
const many=a=>Array.isArray(a)?a.slice(0,80):[]
export function rankPacket(packet) {
  const x=packet?.xauth,e=packet?.evidence
  const handle=validHandle(x?.handle), user_id=x?.user_id??null
  if(user_id!==null&&(typeof user_id!=='string'||!/^\d{1,28}$/.test(user_id)))throw TypeError('Expected a decimal ID string')
  const posts=many(e?.posts).filter(p=>typeof p?.text==='string')
  const text=[short(x.bio),...posts.map(p=>short(p.text)),...many(x.urls).map(short),...many(e?.links).map(short)].join(' ')
  const apps=new Set()
  for(const s of [...many(x.urls),...many(e?.links)])try{
    const u=new URL(short(s))
    if(u.protocol==='https:'&&!u.username&&!u.password&&/^(?:[a-z0-9-]+\.)+grok\.me$/.test(u.hostname))apps.add(u.hostname)
  }catch{}
  const build=/\bgrok[ _-]+build\b/i.test(text),skills=/\bskills?\.md\b/i.test(text)
  const protocol=/\b(mcp|a2a)\b/i.test(text),persist=/\b(persistent state|long.term memory|persistent memory)\b/i.test(text)
  const rate=posts.filter(p=>/@grok\b/i.test(short(p.text))).length/Math.max(1,posts.length)
  const times=posts.map(p=>p.created_at).filter(t=>typeof t==='string'&&/^\d{4}-\d\d-\d\dT.*Z$/.test(t)).map(Date.parse).filter(Number.isFinite)
  const days=times.length>1?(Math.max(...times)-Math.min(...times))/86400000:0
  const relevant=apps.size>0||/\bgrok\b/i.test(text)||build
  const named=/\b(?:built|shipped|launched)\s+[A-Z][A-Za-z0-9_-]{2,30}\b/.test(text)
  const axes=relevant?[Math.min(80,apps.size*25)+(build?20:0),40*skills+35*protocol+25*persist,
    rate>=.60?85:rate>=.25?55:rate>0?20:0,named?70:apps.size?30:10,times.length<2?0:days>=30?80:days>=7?50:20]:[0,0,0,0,0]
  const level=!relevant?0:apps.size>=2&&skills&&protocol&&persist&&days>=30&&build?7:
    skills&&protocol&&persist&&apps.size?6:apps.size?5:skills||protocol?4:days>=7&&rate>=.6?3:build?2:1
  const confidence=Math.min(85,(relevant?10:0)+Math.min(25,posts.length*5)+Math.min(30,apps.size*10)+10*skills+10*protocol)/100
  return {user_id,handle,aliases:[],axes,level,label:levels[level],score:axes.reduce((s,x,i)=>s+x*[30,25,20,15,10][i],0)/100,
    confidence,source:'heuristic',flags:[Math.min(apps.size,80),build,skills,protocol,persist,Math.min(Math.floor(days),1000000)]}
}
export const sortBoard=rows=>rows.slice().sort((a,b)=>b.score-a.score||b.level-a.level||b.confidence-a.confidence||
  (a.handle.toLowerCase()<b.handle.toLowerCase()?-1:a.handle.toLowerCase()===b.handle.toLowerCase()?0:1))
export function upsert(rows,row){
  const next=rows.slice()
  const byId=next.findIndex(r=>row.user_id!==null&&r.user_id===row.user_id)
  const byName=next.findIndex(r=>r.handle.toLowerCase()===row.handle.toLowerCase())
  if(byName>=0&&byName!==byId&&next[byName].user_id!==null)throw TypeError('Identity collision')
  const index=byId===-1?byName:byId
  if(index>=0){
    const old=next[index]
    if(byName>=0&&byName!==index)throw TypeError('Identity collision')
    next[index]={...row,aliases:[...new Set([...old.aliases,...row.aliases,old.handle])].filter(h=>h!==row.handle).slice(-16)}
  }else next.push(row)
  if(next.length>256)throw TypeError('Board full')
  return sortBoard(next)
}
// Import only bounded fields. Board snapshots have no external trust and cannot carry operating proof.
function restore(raw,fixtures) {
  const handle=validHandle(raw.handle),uid=raw.user_id??null
  if(uid!==null&&(typeof uid!=='string'||!/^\d{1,28}$/.test(uid)))throw TypeError()
  const aliases=many(raw.aliases).slice(-16).map(validHandle)
  const fixture=fixtures.find(x=>x.handle===handle&&x.user_id===uid)
  if(raw.source==='fixture'&&fixture)return {...fixture,aliases}
  const f=raw.flags
  if(!Array.isArray(f)||f.length!==6||f.slice(1,5).some(x=>typeof x!=='boolean')||
    !Number.isInteger(f[0])||f[0]<0||f[0]>80||!Number.isInteger(f[5])||f[5]<0||f[5]>1e6||
    !Array.isArray(raw.axes)||raw.axes.length!==5||raw.axes.some(x=>!Number.isInteger(x)||x<0||x>100)||
    !Number.isInteger(raw.level)||raw.level<0||raw.level>7||!Number.isFinite(raw.confidence)||raw.confidence<0||raw.confidence>.85)
    throw TypeError('Invalid summary')
  return {user_id:uid,handle,aliases,axes:raw.axes,flags:f,level:raw.level,label:levels[raw.level],
    score:raw.axes.reduce((s,x,i)=>s+x*[30,25,20,15,10][i],0)/100,confidence:raw.confidence,source:'snapshot'}
}
export function ingest(rows,raw,fixtures,s=sample()){
  if(s.capability!=='rank'||evaluate(s).status!=='proposal_only')throw TypeError('Rank blocked')
  if(typeof raw!=='string'||raw.length>260000)throw TypeError('Input limit')
  let records
  try{const parsed=JSON.parse(raw);records=Array.isArray(parsed)?parsed:[parsed]}
  catch{records=raw.trim().split(/\r?\n/).map(x=>JSON.parse(x))}
  if(!records.length||records.length>770)throw TypeError('Invalid count')
  let next=rows
  const snap=records[0]?.type==='grok_level_board'
  if(snap&&(records.at(-1)?.type!=='grok_level_board_footer'||records.length!==2+3*records[0].subjects_n))throw TypeError('Incomplete snapshot')
  for(let i=snap?1:0;i<records.length-(snap?1:0);i+=snap?3:1){
    const rec=records[i]
    if(snap&&(rec.type!=='grok_level_rank'||records[i+1].type!=='grok_level_evidence'||records[i+2].type!=='a2a_ack'||
      records[i+1].handle!==rec.handle||records[i+2].handle!==rec.handle))throw TypeError('Invalid sequence')
    next=upsert(next,snap?restore(rec,fixtures):rankPacket(rec))
  }
  return next
}
export function dump(rows,s=sample('export')) {
  if(s.capability!=='export'||evaluate(s).status!=='proposal_only')throw TypeError('Export blocked')
  const records=[{type:'grok_level_board',schema:'gce.grok-level-board.v1',subjects_n:rows.length}]
  sortBoard(rows).forEach((r,i)=>records.push({type:'grok_level_rank',rank:i+1,...r},
    {type:'grok_level_evidence',handle:r.handle,axes:r.axes,independentlyVerified:false},
    {type:'a2a_ack',handle:r.handle,status:'local_only'}))
  records.push({type:'grok_level_board_footer',subjects_n:rows.length,telemetry:'excluded'})
  return records.map(o=>JSON.stringify(o)).join('\n')+'\n'
}
