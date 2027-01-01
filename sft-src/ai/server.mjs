import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {makeBrief} from './prompt.mjs';

const cloud='https://api.openai.com/v1/responses';
const local='http://127.0.0.1:11434/api/';
const fail=(message,code=400)=>Object.assign(new Error(message),{public:true,code});
const modelName=s=>typeof s==='string'&&/^[A-Za-z0-9_./:-]{1,110}$/.test(s);
export async function localModels(request=fetch){
 const response=await request(local+'tags',{signal:AbortSignal.timeout(4000),redirect:'error'});
 if(!response.ok)throw Error('Ollama unavailable');
 const list=await response.json();
 return (list.models||[]).filter(m=>modelName(m.name)&&!m.remote_model&&!m.remote_host&&!/cloud/i.test(m.name)&&m.size>1000000).map(m=>m.name);
}
export async function generate(options,input,signal){
 const {provider,key,model,request=fetch}=options;
 if(!['openai','ollama'].includes(provider)||!modelName(model))throw fail('Choose an available provider and model.',503);
 const remote=provider==='openai';
 if(remote&&!key)throw fail('Start the local helper with an API key.',503);
 if(!remote&&!(await localModels(request)).includes(model))throw fail('Select an installed Ollama model and restart the helper.',503);
 const brief=makeBrief(input);
 const headers={'Content-Type':'application/json'};
 if(remote)headers.Authorization='Bearer '+key;
 const payload=remote?{model,store:false,...brief,max_output_tokens:input.mode==='draft'?4600:input.mode==='revise'?7600:2500}:
  {model,stream:false,keep_alive:'2m',messages:[{role:'system',content:brief.instructions},{role:'user',content:brief.input}],options:{num_ctx:8192,num_predict:input.mode==='draft'?3200:2600}};
 if(!remote&&brief.input.length>12000)throw fail('Use a shorter passage with the local model, up to 12,000 characters including notes.');
 const r=await request(remote?cloud:local+'chat',{method:'POST',headers,body:JSON.stringify(payload),redirect:'error',signal});
 if(!r.ok){
   const message={401:'API key rejected. Restart the helper with a valid key.',403:'This model is unavailable to your account.',404:'Model not found. Check the model configured on the PC.',429:'Usage limit reached. Check your quota or try later.',400:'The provider rejected this request. Review the length and selected model.'};
   throw fail(message[r.status]||'The model service is unavailable. Retry later.',r.status===429?429:502);
 }
 const data=await r.json();
 if(data.status==='incomplete'||data.done_reason==='length')throw fail('The result was cut short. Try a shorter request or split the passage.',422);
 if((remote&&data.status!=='completed')||(!remote&&!data.done))throw fail('Generation did not finish. Try again.',502);
 const output=remote?(data.output||[]).filter(i=>i.type==='message'&&i.role==='assistant').flatMap(i=>i.content||[]):[];
 if(output.some(c=>c.type==='refusal'))throw fail('The model declined the request. Change the topic or instructions.',422);
 const answer=remote?output.filter(c=>c.type==='output_text').map(c=>c.text).join('\n'):data.message?.content;
 if(typeof answer!=='string'||!answer.trim()||answer.length>85000)throw fail('No usable text was returned. Try a shorter request.',502);
 return answer.trim();
}
export function createStudio(options) {
 const token=randomBytes(24).toString('hex');
 const html=readFileSync(new URL('../../assignment.html',import.meta.url),'utf8');
 if(!modelName(options.model)||!['openai','ollama'].includes(options.provider)||!html.includes('<!-- AI SESSION -->'))throw Error('Invalid editor or model');
 const app=html.replace("connect-src 'none'","connect-src 'self'").replace('<!-- AI SESSION -->','<meta name="studio" data-session="'+token+'" data-provider="'+options.provider+'" data-model="'+options.model+'">');
 let active=false,last=[];
 const server=createServer(async(req,res)=>{
   const host='127.0.0.1:'+server.address().port;
   const reply=(code,error)=>{if(!res.destroyed)res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'}).end(JSON.stringify(typeof error==='string'?{error}:error))};
   res.setHeader('Cache-Control','no-store');
   res.setHeader('X-Content-Type-Options','nosniff');
   res.setHeader('X-Frame-Options','DENY');
   res.setHeader('Referrer-Policy','no-referrer');
   res.setHeader('Cross-Origin-Resource-Policy','same-origin');
   if(req.headers.host!==host)return reply(403,'Use the address shown in the terminal.');
   if(req.url==='/favicon.ico'){res.writeHead(204).end();return}
   if(req.method==='GET'&&req.url==='/'){
     res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(app);return;
   }
   if(req.method!=='POST'||req.url!=='/generate')return reply(404,'Unknown route.');
   if(req.headers.origin!=='http://'+host||req.headers['x-studio-session']!==token||req.headers['content-type']!=='application/json')return reply(403,'Reload the editor using this session’s local address.');
   if(active)return reply(409,'One request is already in progress.');
   last=last.filter(t=>Date.now()-t<600000);
   if(last.length>=12)return reply(429,'Twelve requests in ten minutes. Please wait before generating again.');
   active=true;
   const controller=new AbortController();
   res.on('close',()=>{if(!res.writableEnded)controller.abort()});
   const timer=setTimeout(()=>controller.abort(),options.provider==='ollama'?300000:120000);
   try{
     const chunks=[];let size=0;
     for await(const chunk of req){
       size+=chunk.length;if(size>105000)return reply(413,'The request exceeds the size limit.');
       chunks.push(chunk);
     }
     let input;
     try{input=JSON.parse(Buffer.concat(chunks).toString());makeBrief(input)}
     catch{return reply(400,'Check the topic, instructions, passage and options.')}
     last.push(Date.now());
     const text=await generate(options,input,controller.signal);
     reply(200,{text});
   }catch(error){
     if(error.public)reply(error.code,error.message);
     else reply(502,controller.signal.aborted?'Time limit reached. Shorten the request.':'Connection to model failed. Check the service and your network.');
   }finally{active=false;clearTimeout(timer)}
 });
 server.requestTimeout=30000;server.headersTimeout=15000;
 return server;
}
