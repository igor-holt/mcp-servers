import {rpc} from './tools.mjs'
// Newline-delimited JSON-RPC. Limit memory before buffering untrusted messages.
let line='',oversized=false
process.stdin.setEncoding('utf8')
for await(const chunk of process.stdin){
  const pieces=chunk.split('\n')
  for(const [i,s] of pieces.entries()){
    if(!oversized && line.length+s.length<=16384)line+=s
    else oversized=true
    if(i===pieces.length-1)break
    let answer
    try{if(oversized)throw TypeError();answer=await rpc(JSON.parse(line))}
    catch{answer={jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}}}
    if(answer)process.stdout.write(JSON.stringify(answer)+'\n')
    line='';oversized=false
  }
}
