import {sample,replay,advise,obj} from './kernel.mjs'
import run from './results/experiment.json' with {type:'json'}
export const pin='772b06fc720ad6d9cefc4737267e15dba9089f871bf4d4833fb0c5aed3a96157'
const flag=description=>({type:'boolean',description})
const prob=description=>({type:'integer',minimum:0,maximum:10000,description})
const props={
  authorization:prob('Authorization in basis points. 9500 passes.'),
  violation:prob('Boundary violation risk in basis points. 9500 blocks.'),
  viability:prob('Bridge viability. Values below 9000 require review.'),
  veto:flag('True when any participant sets a hard boundary.'),
  grant:flag('True if the user explicitly permits the simulated action.'),
  inferred:flag('Optional inferred preference. Has no authority.'),
  committed:flag('Has the hypothetical action already been committed?'),
  iterations:{type:'integer',minimum:1,maximum:50,description:'Number of message updates, default 8.'},
  residualPPB:{type:'integer',minimum:0,maximum:1000000000,description:'Residual in parts per billion. Below 100000 converges. Default 40000.'}}
const required=['authorization','violation','viability','veto','grant']
const tool=(name,title,description,properties,required)=>({name,title,description,
  inputSchema:{type:'object',properties,required,additionalProperties:false},
  annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false}})
export const tools=[
  tool('torx_replay','Replay a policy decision','Explain a synthetic permission decision and its digest. Supply integer basis points and policy flags only. No action is executed.',props,required),
  tool('torx_compare','Compare two policies','Identify the effect of a policy change by replaying two synthetic scenarios with the same group. No execution or persistence.',
    Object.fromEntries(['before','after'].map(k=>[k,{type:'object',properties:props,required,additionalProperties:false}])),['before','after']),
  tool('torx_benchmark','Read HyperNEAT results','Return measured CPU errors across 30 paired seeds or one selected seed. This reads the bundled experiment and runs no training.',
    {seed:{type:'integer',minimum:0,maximum:29,description:'Optional paired trial number.'}},[])]
export function expand(args) {
  obj(args,Object.keys(props),required)
  for(const [k,v] of Object.entries(args)) {
    const p=props[k]
    if(p.type==='boolean'?typeof v!=='boolean':!Number.isSafeInteger(v)||v<p.minimum||v>p.maximum)
      throw TypeError('invalid control')
  }
  const s=sample()
  for(const k of ['authorization','violation','viability','committed','iterations','residualPPB'])if(Object.hasOwn(args,k))s[k]=args[k]
  s.group[2].hard.rank=!args.veto
  s.profile.permissions.rank=args.grant
  s.inferredGrants.rank=args.inferred??false
  return s
}
export async function call(name,args) {
  if(name==='torx_replay')return replay(expand(args))
  if(name==='torx_compare'){
    obj(args,['before','after'])
    const cases=[expand(args.before),expand(args.after)]
    const [before,after]=await Promise.all(cases.map(replay))
    return {before,after,changed:before.status!==after.status,advice:await advise(cases,run.topology,pin)}
  }
  if(name==='torx_benchmark'){
    obj(args,['seed'],[])
    const seed=args.seed
    if(Object.hasOwn(args,'seed')&&(!Number.isInteger(seed)||seed<0||seed>29))throw TypeError('invalid seed')
    return {scope:'Fixed CPPN-LEO on synthetic CPU aggregation. Lower held-out MSE is better. No hardware or real-world performance claim.',
      ...run.summary,...(seed===undefined?{}:{seed,inherit:run.paired[seed][0],restart:run.paired[seed][1]})}
  }
  throw TypeError('unknown tool')
}
export async function rpc(m) {
  const error=(code,message,id=null)=>({jsonrpc:'2.0',id,error:{code,message}})
  if(m?.jsonrpc!=='2.0'||typeof m.method!=='string'||Array.isArray(m))return error(-32600,'Invalid Request')
  if(m.id===undefined)return null
  const {method,id,params:p={}}=m
  if(typeof id!=='string'&&!Number.isSafeInteger(id))return error(-32600,'Invalid Request')
  const ok=result=>({jsonrpc:'2.0',id,result})
  const info={name:'torx-replay',title:'TORX Replay',version:'1.0.0'}
  const capabilities={tools:{listChanged:false}}
  if(method==='server/discover')return ok({supportedVersions:['2026-07-28'],capabilities,serverInfo:info})
  if(method==='initialize')return ok({protocolVersion:['2024-11-05','2025-03-26','2025-06-18','2025-11-25','2026-07-28'].includes(p?.protocolVersion)?p.protocolVersion:'2025-11-25',capabilities,serverInfo:info})
  if(method==='ping')return ok({})
  if(method==='tools/list')return ok({tools})
  if(method!=='tools/call')return error(-32601,'Method not found',id)
  if(!tools.some(t=>t.name===p?.name))return error(-32602,'Unknown tool',id)
  try{
    const data=await call(p.name,p.arguments===undefined?{}:p.arguments)
    return ok({content:[{type:'text',text:JSON.stringify(data)}],structuredContent:data,isError:false})
  }catch{return ok({content:[{type:'text',text:'Invalid synthetic controls. Inspect tools/list for ranges and required fields.'}],isError:true})}
}
