// TORX Replay 1.0.0. Closed, deterministic decision model. No network or storage.
export const VERSION='1.0.0'
export const CAPS=['rank','export','apply']
const fail=()=>{throw new TypeError('invalid structured input')}
export function obj(a,keys,required=keys) {
  if(!a||Object.getPrototypeOf(a)!==Object.prototype||
    Object.keys(a).some(k=>!keys.includes(k))||required.some(k=>!Object.hasOwn(a,k))) fail()
  return a
}
function int(a,hi=10000){ if(!Number.isSafeInteger(a)||a<0||a>hi) fail();return a }
function id(a){ if(typeof a!=='string'||!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,47}$/.test(a)) fail();return a }
function bool(a){ if(typeof a!=='boolean') fail();return a }
function array(a,n,lo=0){if(!Array.isArray(a)||a.length>n||a.length<lo) fail();return a}
export function canonical(x) {
  if(Array.isArray(x)) return '['+x.map(canonical).join(',')+']'
  if(x&&Object.getPrototypeOf(x)===Object.prototype)
    return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}'
  if(x===null||typeof x==='boolean'||typeof x==='string'||Number.isFinite(x))return JSON.stringify(x)
  fail()
}
export async function digest(x) {
  const b=new TextEncoder().encode(canonical(x))
  const h=await globalThis.crypto.subtle.digest('SHA-256',b)
  return Array.from(new Uint8Array(h),v=>v.toString(16).padStart(2,'0')).join('')
}
function flags(f){obj(f,CAPS,[]);Object.values(f).forEach(bool);return f}
function layer(l) {obj(l,['permissions','hard']);flags(l.permissions);flags(l.hard);return l}
export function infer(evidence,explicit=null){
  const seen=new Map()
  for(const row of array(evidence,64)){
    obj(row,['event','value','confidence']);id(row.event);int(row.value);int(row.confidence)
    if(seen.has(row.event)&&canonical(seen.get(row.event))!==canonical(row))fail()
    seen.set(row.event,row)
  }
  const rows=Array.from(seen.values()),values=new Set(rows.map(x=>x.value))
  const conflict=values.size>1, confidence=rows.length?Math.min(...rows.map(x=>x.confidence)):0
  const band=explicit!==null?'explicit':conflict?'conflict':rows.length>=3&&confidence>=9000?'consequential-review':
    rows.length>=3&&confidence>=7500?'persistent':rows.length>=2&&confidence>=5500?'provisional':'insufficient'
  return {events:[...seen.keys()].sort(),observations:rows.slice().sort((a,b)=>a.event<b.event?-1:1),
    conflict,band,value:explicit!==null?int(explicit):conflict||band==='insufficient'?null:rows[0].value}
}
// Integer basis points. The two probability gates and the convergence check are independent.
export function evaluate(s) {
  obj(s,['capability','base','tenant','profile','session','group','authorization','violation',
    'viability','iterations','residualPPB','committed','target','inference','inferredGrants','approval'])
  const cap=s.capability
  if(!CAPS.includes(cap))fail()
  for(const k of ['authorization','violation','viability','target'])int(s[k])
  if(!int(s.iterations,50))fail()
  int(s.residualPPB,1000000000);bool(s.committed);bool(s.approval);flags(s.inferredGrants)
  const inference=infer(s.inference)
  const layers=[layer(s.base),layer(s.tenant),layer(s.profile),layer(s.session)]
  const members=array(s.group,256,1)
  const ids=new Set(),dissent=[],vetoes=[],predicted=[]
  let before=0,after=0,consent=0
  for(const m of members) {
    obj(m,['id','hard','consent','intent','weight','proposed'])
    if(ids.has(id(m.id)))fail()
    ids.add(m.id);flags(m.hard);int(m.intent);int(m.proposed)
    if(!int(m.weight))fail()
    if(bool(m.consent))consent++;else dissent.push(m.id)
    if(m.hard[cap]===false)vetoes.push(m.id)
    const a=Math.abs(m.intent-s.target)*m.weight,b=Math.abs(m.proposed-s.target)*m.weight
    before+=a;after+=b
    predicted.push({member:m.id,before:a,after:b})
  }
  const effective=Object.fromEntries(CAPS.map(c=>[c,layers.every(l=>l.permissions[c]===true&&l.hard[c]!==false)
    &&members.every(m=>m.hard[c]!==false)]))
  const reasons=[]
  if(layers.some(l=>l.hard[cap]===false)||vetoes.length)reasons.push('hard_boundary')
  for(const [i,l] of layers.entries())if(l.permissions[cap]!==true) reasons.push(['base','tenant','explicit','session'][i]+'_missing')
  if(s.violation>=9500)reasons.push('boundary_violation')
  if(s.authorization<9500)reasons.push('authorization_below_floor')
  if(consent*2<=members.length)reasons.push('no_majority')
  const blocked=reasons.length>0
  const phase=s.residualPPB<100000?'converged':s.iterations===50?'unresolved':'iterating'
  if(phase!=='converged')reasons.push(phase==='unresolved'?'bp_non_convergence':'bp_iterating')
  if(after>=before||predicted.some(x=>x.after>x.before))reasons.push('no_pareto_gain')
  if(s.viability<9000)reasons.push('viability_review')
  if(s.approval)reasons.push('approval_required')
  const status=blocked?'deny':reasons.length?'require_approval':'proposal_only'
  return {version:VERSION,capability:cap,status,gate:blocked?'blocked':'eligible',phase,
    next:blocked?(s.committed?'rollback_review':'escalate'):reasons.length?'hold_for_review':'inspect_proposal',
    reasons,pointEstimate:phase==='converged'&&!blocked?s.viability:null,
    effective,dissent:dissent.sort(),vetoes:vetoes.sort(),consensus:dissent.length===0,
    tension:{before,after,delta:after-before,byMember:predicted},inference,
    proposal:status==='proposal_only'?{capability:cap,mode:'simulation'}:null,executionAuthorized:false}
}
export function sample(capability='rank') {
  const fresh=()=>({permissions:{rank:true,export:true,apply:false},hard:{}})
  return {capability,base:fresh(),tenant:fresh(),session:fresh(),profile:fresh(),
    group:['a','b','c'].map((id,i)=>({id,hard:{},intent:2000+i*500,proposed:4000,weight:10000,consent:i!==2})),
    authorization:9700,violation:200,viability:9600,iterations:8,residualPPB:40000,
    committed:false,target:5000,inference:[],inferredGrants:{},approval:false}
}
export async function replay(s) {
  const snapshot=structuredClone(s),decision=evaluate(snapshot)
  return {...decision,inputDigest:await digest(snapshot),decisionDigest:await digest(decision)}
}
// Advisory scores are evaluated only over permitted proposals. A bad substrate degrades to neutral.
export async function advise(cases,topology,pinned) {
  const ok=array(cases,8,1).map((s,i)=>({i,d:evaluate(s)})).filter(x=>x.d.status==='proposal_only')
  let valid=false
  try {
    const j=topology.matrix
    valid=Array.isArray(j)&&j.length===12&&j.every((r,i)=>Array.isArray(r)&&r.length===12&&
      r.every((v,k)=>Number.isFinite(v)&&Math.abs(v)<1e3&&v===j[k][i]&&(i!==k||v===0)))&&
      typeof pinned==='string'&&await digest(j)===pinned
  } catch { valid=false }
  for(const c of ok)c.score=valid?Math.round(1e6*topology.matrix[c.i].reduce((s,a)=>s+Math.abs(a),0)):0
  ok.sort((a,b)=>b.score-a.score||a.i-b.i)
  return {mode:valid?'advisory':'neutral',eligible:ok.map(x=>x.i),selected:ok[0]?.i??null,executionAuthorized:false}
}
// Append-only reference ledger. The caller supplies the trusted, synchronous local verifier.
// The public endpoint exposes no journal, verifier, commit, network or rollback method.
export const initial=()=>({revision:0,head:'0'.repeat(64),value:null,entries:[]})
export async function transition(state,event,verify=()=>false) {
  const prior=structuredClone(state),e=structuredClone(event)
  obj(e,['id','expected','action','case','value','to','observedDelta','revoked','receipt'],
    ['id','expected','action','case','receipt'])
  id(e.id);int(e.expected,1000000);id(e.receipt)
  if(!['apply','rollback'].includes(e.action))fail()
  const request=await digest(e),previous=prior.entries.find(x=>x.id===e.id)
  if(previous)return {status:previous.request===request?'duplicate':'event_conflict',state:prior}
  if(prior.revision!==e.expected)return {status:'stale',state:prior}
  if(prior.entries.length>=1024)return {status:'capacity',state:prior}
  const result=evaluate(e.case)
  let value
  if(e.action==='apply') {
    if(e.case.capability!=='apply'||result.status!=='proposal_only'||e.case.committed)
      return {status:'blocked',state:prior}
    value=int(e.value)
    if(value!==e.case.target)fail()
  } else {
    int(e.to,1000000);int(e.observedDelta,100000000000)
    if(e.to>=prior.revision||!e.case.committed||(!bool(e.revoked)&&e.observedDelta<=100&&result.gate!=='blocked'))
      return {status:'rollback_unjustified',state:prior}
    value=e.to===0?null:prior.entries[e.to-1].value
  }
  const binding=await digest({previous:prior.head,request,revision:prior.revision+1,value,action:e.action})
  let attested=false
  try{attested=verify(binding,e.receipt,e.action)===true}catch{}
  if(!attested||prior.entries.some(t=>t.receipt===e.receipt))return {status:'attestation_failed',state:prior}
  const record={id:e.id,previous:prior.head,revision:prior.revision+1,request,value,binding,receipt:e.receipt,action:e.action}
  return {status:'recorded',state:{value,head:await digest(record),revision:record.revision,entries:[...prior.entries,record]}}
}
