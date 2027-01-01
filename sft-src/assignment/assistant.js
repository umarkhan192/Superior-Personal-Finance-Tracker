// The offline build never connects. Only the local helper inserts this session.
const studio=document.querySelector('meta[name="studio"]')?.dataset;
const live=studio&&location.hostname==='127.0.0.1'&&location.protocol==='http:';
let generating=null,undoEdit=null,selectionEdit=null,pendingAnswer=false;
const answer=el('aiResult'),feedback=s=>{el('aiFeedback').textContent=s};
const commands={draft:'Generate draft',outline:'Generate outline',revise:'Revise passage',critique:'Review passage'};
function initAssist(){
 if(!el('aiTopic').value.trim())el('aiTopic').value=el('title').value;
 updateAnswer();
 const hasText=!!body.value.trim();
 el('useAI').textContent=hasText?'Replace writing':'Use as draft';
}
function updateAnswer(){
 const count=answer.value.trim().split(/\s+/u).filter(Boolean).length;
 el('responseCount').textContent=count+' words';
 el('swapText').hidden=!(el('aiMode').value==='revise'&&selectionEdit&&selectionEdit.before===body.value&&selectionEdit.passage===el('aiPassage').value);
 for(const id of ['useAI','appendAI','cleanAI','swapText'])el(id).disabled=!count||!!generating;
}
function aiMode(){
 const mode=el('aiMode').value;
 el('wordTarget').hidden=mode!=='draft';
 el('aiPassageBox').hidden=mode!=='critique'&&mode!=='revise';
 if(el('aiPassageBox').hidden){el('aiPassage').value='';selectionEdit=null}
 updateAnswer();
 el('generate').textContent=commands[mode];
}
function busyAI(pending){
 el('abortAI').hidden=!pending;el('generate').disabled=pending;
 for(const f of el('assist').querySelectorAll('input,select,textarea,#copyPassage,#copyAI'))f.disabled=pending;
 updateAnswer();
}
function resetAssist(){
 selectionEdit=null;pendingAnswer=false;
 el('chartData').value='';el('chartName').value='';el('chartUnit').value='';el('chartType').value='bar';
 generating?.abort();generating=null;undoEdit=null;
 for(const id of ['aiTopic','aiNotes','aiPassage','aiResult','promptText'])el(id).value='';
 el('aiMode').value='draft';el('manualCopy').hidden=true;el('undoAI').hidden=true;
 feedback('');busyAI(false);aiMode();
}
function readBrief(){
 const data={topic:el('aiTopic').value.trim(),kind:el('aiKind').value,mode:el('aiMode').value,target:el('aiLength').value,language:el('aiLang').value,notes:el('aiNotes').value,passage:el('aiPassageBox').hidden?'':el('aiPassage').value};
 try{return {data,prompt:makeBrief(data)}}
 catch(error){feedback(error.message);el(data.topic?'aiPassage':'aiTopic').focus();return null}
}
el('aiMode').onchange=aiMode;
el('aiPassage').oninput=updateAnswer;
el('fromCover').onclick=()=>{panel('assist');el('aiTopic').focus()};
el('copyPassage').onclick=()=>{
 const selection=body.value.slice(body.selectionStart,body.selectionEnd)||body.value;
 if(selection.length>18000)return feedback('Select a passage of up to 18,000 characters in Write, then try again.');
 if(!selection.trim())return feedback('Write or paste some text first.');
 el('aiPassage').value=selection;
 selectionEdit=body.selectionStart!==body.selectionEnd?{start:body.selectionStart,end:body.selectionEnd,before:body.value,passage:selection}:null;
 updateAnswer();
 feedback('Check the passage for personal details before sending.');
};
el('copyAI').onclick=async()=>{
 const input=readBrief();if(!input)return;
 const prompt=input.prompt.instructions+'\n\n'+input.prompt.input;
 el('promptText').value=prompt;
 try{await navigator.clipboard.writeText(prompt);el('manualCopy').hidden=true;feedback('Prompt copied. Paste it into your AI chat, then paste the response below.')}
 catch{el('manualCopy').hidden=false;el('promptText').select();feedback('Copy the selected prompt and paste it into your AI chat.')}
};
function academicText(s){
 // Remove an enclosing Markdown fence without changing code examples inside it.
 const clean=s.trim().replace(/^~~~(?:markdown|md)\r?\n([\s\S]*)\r?\n~~~$/i,'$1');
 const rows=lines(clean);
 if([ticks+'markdown',ticks+'md'].includes(rows[0]?.toLowerCase())&&rows.at(-1)===ticks){rows.shift();rows.pop()}
 let literal=false;
 const converted=rows.map(line=>{
   if(!literal&&line.trim().startsWith(ticks)){literal=true;return ticks}
   if(literal&&line.trim()===ticks){literal=false;return ticks}
   if(literal)return line;
   return line.replace(/^(#{1,6})\s+(?:\*\*)?\d{1,2}(?:\.\d{1,2})?[.)]?\s+([A-Za-z].*?)\s*(?:\*\*)?$/,'$1 $2');
 });
 return tidy(converted.join('\n'));
}
el('generate').onclick=async()=>{
 if(!live||generating)return;
 const request=readBrief();if(!request)return;
 if(answer.value.trim()&&!confirm('Replace the response in the review box? Your document will stay unchanged.'))return;
 const job=generating=new AbortController();
 busyAI(true);feedback('Generating with '+studio.model+'… Keep this tab open.');
 try{
   const response=await fetch('/generate',{method:'POST',headers:{'Content-Type':'application/json','X-Studio-Session':studio.session},body:JSON.stringify(request.data),signal:job.signal,cache:'no-store',redirect:'error'});
   const data=await response.json();
   if(job!==generating)return;
   if(!response.ok||typeof data.text!=='string')return feedback(data.error||'No response received. Try again.');
   const formatted=academicText(data.text);
   if(!formatted||formatted.length>answer.maxLength)return feedback('Try a shorter response.');
   answer.value=formatted;pendingAnswer=true;
   feedback('Review the draft and verify sources. Your document has not changed.');
   answer.scrollIntoView({block:'nearest'});
 }catch{
   if(generating===job)feedback('Connection lost. Check that the local helper is running.');
 }finally{if(generating===job){generating=null;busyAI(false)}}
};
el('abortAI').onclick=()=>{generating?.abort();generating=null;busyAI(false);feedback('Stopped waiting. Your document is unchanged. A submitted request may still be billed.')};
answer.oninput=()=>{pendingAnswer=!!answer.value.trim();updateAnswer()};
window.addEventListener('beforeunload',e=>{if(pendingAnswer||generating){e.preventDefault();e.returnValue=''}});
el('cleanAI').onclick=()=>{
 const formatted=academicText(answer.value);
 if(formatted.length>answer.maxLength)return feedback('Shorten the response before formatting.');
 answer.value=formatted;updateAnswer();feedback('Check headings, numbers and tables before applying.');
};
function applyAI(append,replacePart=false){
 const text=academicText(answer.value);
 if(!text||generating)return;
 const original=body.value,title=el('title');
 if(replacePart&&(!selectionEdit||selectionEdit.before!==original||selectionEdit.passage!==el('aiPassage').value))return feedback('The original passage changed. Select it in Write and copy it again.');
 const next=replacePart?original.slice(0,selectionEdit.start)+text+original.slice(selectionEdit.end):append&&original.trim()?original.trimEnd()+'\n\n'+text:text;
 if(next.length>body.maxLength)return feedback('The document would exceed 85,000 characters. Shorten the response.');
 if(!replacePart&&!append&&original.trim()&&!confirm('Replace all writing with this response? You can undo this edit.'))return;
 undoEdit={before:original,title:title.value,after:next};
 if(!title.value.trim())title.value=el('aiTopic').value;
 undoEdit.newTitle=title.value;
 body.value=next;selectionEdit=null;pendingAnswer=false;mark();el('undoAI').hidden=false;el('undoFormat').hidden=true;
 panel('write');if(!webMode)goPage(append?pageList.length-1:el('coverOn').checked?1:0);
 tell('Draft changed. Review the text and save a copy.');
}
el('swapText').onclick=()=>applyAI(false,true);
el('appendAI').onclick=()=>applyAI(true);
el('useAI').onclick=()=>applyAI(false);
el('undoAI').onclick=()=>{
 if(!undoEdit)return;
 if(body.value!==undoEdit.after&&!confirm('Undo the AI edit and replace changes made to the writing since then?'))return;
 body.value=undoEdit.before;
 if(el('title').value===undoEdit.newTitle)el('title').value=undoEdit.title;
 undoEdit=null;el('undoAI').hidden=true;el('undoFormat').hidden=true;mark();update();
};
el('applyPreset').onclick=()=>{
 const key=el('preset').value;
 const preset={academic:['Times New Roman','12','1.5','25.4'],double:['Times New Roman','12','2','25.4'],lab:['Arial','11','1.15','20']}[key];
 ['font','size','spacing','margin'].forEach((id,i)=>el(id).value=preset[i]);
 el('coverOn').checked=true;el('justify').checked=false;el('numbered').checked=key!=='double';
 mark();update();tell('Formatting applied. Check your department’s rules before exporting.');
};
el('generate').hidden=!live;
el('copyAI').classList.toggle('primary',!live);
if(live){
 el('service').textContent=(studio.provider==='openai'?'OpenAI':'Ollama')+' · '+studio.model;
 el('aiPrivacy').textContent=(studio.provider==='openai'?'Generate sends the fields in this panel to OpenAI. API usage may be billed.':'Generate sends these fields to Ollama on this PC.')+' Check the topic, notes and passage first. Student fields, images and finance records stay out of the request.';
 el('aiHelp').hidden=true;
}else el('aiPrivacy').textContent='Copy a prompt for your AI chat, then paste its answer below. For direct generation, start the local helper from the Phase 5 package.';
updateAnswer();aiMode();
