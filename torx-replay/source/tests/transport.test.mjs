import test from 'node:test'
import assert from 'node:assert/strict'
import {handleRPC} from '../http.mjs'
import {call} from '../tools.mjs'
const post=(body,extra={})=>handleRPC(new Request('https://host.test/api/mcp',{method:'POST',body,headers:{'Content-Type':'application/json',...extra}}))
const send=async(method,params)=>await(await post(JSON.stringify({id:3,jsonrpc:'2.0',method,params}))).json()
test('HTTP transport rejects foreign origins, overlong bytes, bad JSON, GET and plain text',async()=>{
  assert.equal((await post('{}',{Origin:'https://elsewhere.test'})).status,403)
  assert.equal((await post('x'.repeat(16385))).status,413)
  assert.equal((await post('bad')).status,400)
  assert.equal((await post('{}',{'Content-Type':'text/plain'})).status,415)
  assert.equal((await handleRPC(new Request('https://host.test/api/mcp'))).status,405)
})
test('HTTP discovery, initialization, notification and tool inventory',async()=>{
  assert.equal((await send('server/discover',{})).result.supportedVersions[0],'2026-07-28')
  assert.equal((await send('initialize',{protocolVersion:'2025-11-25'})).result.protocolVersion,'2025-11-25')
  assert.equal((await post(JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'}))).status,202)
  assert.equal((await send('tools/list')).result.tools.length,3)
})
const base={authorization:9500,violation:9499,viability:9600,grant:true,veto:false}
for(const [i,name,args,check] of [
  [1,'torx_replay',base,r=>r.status==='proposal_only'&&!r.executionAuthorized],
  [2,'torx_replay',{...base,violation:9500},r=>r.status==='deny'&&r.reasons.includes('boundary_violation')],
  [3,'torx_compare',{before:base,after:{...base,grant:false,inferred:true}},r=>r.changed&&r.after.status==='deny'],
  [4,'torx_replay',{...base,iterations:50,residualPPB:100000},r=>r.pointEstimate===null&&r.phase==='unresolved'],
  [5,'torx_benchmark',{},r=>r.inherit_wins===28&&r.uniform_block_mean<r.inherit_mean]
])test('HTTP review fixture '+i+' agrees with kernel',async()=>{
  const o=(await send('tools/call',{name,arguments:args})).result
  assert.equal(o.isError,false);assert.ok(check(o.structuredContent))
  assert.deepEqual(o.structuredContent,await call(name,args))
})
for(const name of ['approve_payment','read_private_logs','deploy_agent'])test('no tool surface for '+name,async()=>{
  const o=await send('tools/call',{name,arguments:{}});assert.equal(o.error.code,-32602)
})
