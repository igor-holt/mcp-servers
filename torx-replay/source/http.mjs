import {rpc} from './tools.mjs'
const LIMIT=16384
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Type':'application/json; charset=utf-8'}
export async function handleRPC(req) {
  const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers})
  if(req.method!=='POST')return new Response(null,{status:405,headers:{Allow:'POST'}})
  const origin=req.headers.get('Origin')
  if(origin&&origin!==new URL(req.url).origin)return reply({error:'Cross-origin requests refused'},403)
  if(!/^application\/json(\s*;|$)/i.test(req.headers.get('content-type')||''))return reply({error:'Expected JSON'},415)
  if(Number(req.headers.get('content-length'))>LIMIT)return reply({error:'Input too large'},413)
  let msg
  try{
    let n=0,raw=''
    const reader=req.body.getReader(),utf=new TextDecoder('utf-8',{fatal:true})
    while(true){
      const {done,value}=await reader.read()
      if(done)break
      n+=value.byteLength
      if(n>LIMIT){void reader.cancel();return reply({error:'Input too large'},413)}
      raw+=utf.decode(value,{stream:true})
    }
    msg=JSON.parse(raw+utf.decode())
  }catch{return reply({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}},400)}
  const answer=await rpc(msg)
  return answer===null?new Response(null,{status:202}):reply(answer)
}
