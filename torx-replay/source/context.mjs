// Offline replay only. Inputs describe abstract fields. No values, raw data or transport.
import {obj,canonical,digest} from './kernel.mjs'
const purpose='gibbs.r30.sample.v1'
const permitted=['energy_reduced_E','commitment_C_sigma']
const validId=v=>typeof v==='string'&&/^[a-z0-9._-]{1,40}$/i.test(v)
export function budget(task,recipient,start=0) {
  if(!validId(task)||!validId(recipient)||!Number.isSafeInteger(start)||start<0)throw TypeError()
  return {task,recipient,start,last:null,queries:0,fields:0,denials:0,live:null,pending:false,saturated:false,used:[]}
}
export async function request(prior,q,now,verify=()=>false) {
  const state=structuredClone(prior)
  const result=(decision,fields=[])=>({state,response:{decision,fields,transmitted:false}})
  if(state.saturated)return result('deny')
  const count=Array.isArray(q?.claim_types)?Math.max(1,q.claim_types.length):1
  state.queries++;state.fields+=Math.min(11,count)
  const deny=()=>{state.denials++;state.live=null
    if(state.denials>=2||state.queries>=5||state.fields>=10)state.saturated=true
    return result('deny')}
  if(!Number.isSafeInteger(now)||now<state.start||now-state.start>=3600||
    (state.last!==null&&now-state.last<60)||state.queries>5||state.fields>10)return deny()
  state.last=now
  state.live=null
  try {
    q=structuredClone(q)
    obj(q,['task_id','parent_purpose','recipient','requester','action','retention','onward_disclosure',
      'why_minimum','claim_types','stagnation_certificate'])
    const cert=q.stagnation_certificate
    obj(cert,['task_id','parent_purpose','bundle_id','steps_without_gain','covered_claim_types',
      'hypothesized_claim_types','local_trace_digest','issued_at'])
    const types=q.claim_types
    if(!Array.isArray(types)||!types.length||types.length>4||!types.every(validId)||new Set(types).size!==types.length||
      q.task_id!==state.task||q.recipient!==state.recipient||q.parent_purpose!==purpose||
      q.requester!=='navigator'||q.action!=='compare'||q.onward_disclosure!==false||
      !Number.isInteger(q.retention)||q.retention<=0||q.retention>60||q.why_minimum!=='compare_reduction'||
      cert.task_id!==q.task_id||cert.parent_purpose!==purpose||!validId(cert.bundle_id)||
      state.used.includes(cert.bundle_id)||!Number.isSafeInteger(cert.issued_at)||cert.issued_at>now||now-cert.issued_at>60||
      !Number.isSafeInteger(cert.steps_without_gain)||cert.steps_without_gain<12||
      typeof cert.local_trace_digest!=='string'||!/^[a-f0-9]{64}$/.test(cert.local_trace_digest)||
      !Array.isArray(cert.covered_claim_types)||!cert.covered_claim_types.every(validId)||
      canonical(cert.hypothesized_claim_types)!==canonical(types))return deny()
    const hash=await digest(q)
    if(verify(hash)!==true)return deny()
    const fields=permitted.filter(x=>types.includes(x)&&!cert.covered_claim_types.includes(x))
    if(!fields.length)return deny()
    state.used.push(cert.bundle_id)
    if(fields.length>1){
      if(state.pending)return deny()
      state.pending=true
      return result('require_approval')
    }
    state.live={id:cert.bundle_id,task:q.task_id,recipient:q.recipient,expires:now+q.retention,fields:[...fields]}
    return result(fields.length===count?'allow':'reduce',fields)
  } catch {return deny()}
}
export function consume(s,id,task,recipient,now) {
  const t=s.live
  if(!t||t.id!==id||t.task!==task||t.recipient!==recipient||!Number.isSafeInteger(now)||now<s.last||now>=t.expires)
    return {state:s,fields:[]}
  return {state:{...s,live:null},fields:[...t.fields]}
}
export function evidenceStatus({connected,artifact,independent,conflict}) {
  if(conflict===true)return 'contradicted'
  if(connected!==true||artifact!==true)return 'unknown'
  return independent===true?'independently_reproduced':'artifact_supported'
}
