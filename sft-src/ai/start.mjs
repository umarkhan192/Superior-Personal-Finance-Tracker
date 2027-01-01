// Local launcher. Does not store credentials or drafts.
import {createInterface} from 'node:readline/promises';
import {Writable} from 'node:stream';
import {spawn} from 'node:child_process';
import {createStudio,localModels} from './server.mjs';
async function ask(question,masked=false){
 if(!process.stdin.isTTY)throw Error('Run the helper from an interactive terminal.');
 const silent=new Writable({write(_chunk,_encoding,done){done()}});
 const rl=createInterface({input:process.stdin,output:masked?silent:process.stdout,terminal:true,historySize:0});
 rl.on('SIGINT',()=>{rl.close();process.exit(0)});
 if(masked)process.stdout.write(question);
 try{return (await rl.question(masked?'':question)).trim()}
 finally{rl.close();if(masked)console.log()}
}
async function main(){
 const choice=process.argv.includes('--ollama')?'2':process.argv.includes('--openai')?'1':
 await ask('Select one provider.  1 = OpenAI API (usage may cost money)   2 = Ollama on this PC\nEnter 1 or 2 > ');
 let provider,model,key;
 if(choice==='1'){
    provider='openai';model=process.env.SFT_OPENAI_MODEL||'gpt-6.1-terra';
    key=process.env.OPENAI_API_KEY?.trim()||await ask('Paste OpenAI API key here (hidden, memory only) > ',true);
    if(!key||/\s/.test(key))throw Error('No valid API key supplied. Nothing was sent.');
 }else if(choice==='2'){
    provider='ollama';
    const models=await localModels().catch(()=>[]);
    if(!models.length)throw Error('Start Ollama with a downloaded text model on this PC. Then run this command again.');
    console.log(models.map((m,i)=>(i+1)+'. '+m).join('\n'));
    model=models.length===1?models[0]:models[Number(await ask('Choose an installed text model by number > '))-1];
    if(!model)throw Error('Choose one of the listed models.');
 }else throw Error('Start again and choose 1 or 2.');
 const server=createStudio({provider,key,model});
 server.on('error',()=>{console.error('Could not open the local port.');process.exitCode=1});
 server.listen(0,'127.0.0.1',()=>{
   const url='http://127.0.0.1:'+server.address().port+'/';
   console.log('Superior Assignment Maker  |  '+provider+'  |  '+model);
   console.log('Open on this PC only  '+url+'\nKeep this terminal open. Save your draft, then press Ctrl+C to stop.');
   if(process.platform==='win32'){
     const child=spawn('rundll32.exe',['url.dll,FileProtocolHandler',url],{windowsHide:true,stdio:'ignore',env:{SystemRoot:process.env.SystemRoot,PATH:process.env.PATH}});
     child.on('error',()=>console.log('Open the printed link manually.'));child.unref();
   }
 });
}
main().catch(error=>{console.error('STOP',error.message);process.exitCode=1});
