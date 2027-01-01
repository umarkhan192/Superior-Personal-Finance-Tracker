const el=id=>document.getElementById(id);
const form=el('editor'),modal=el('exports');
const fields=[...form.querySelectorAll('input,select,textarea')].filter(f=>!['outline','preset'].includes(f.id));
let images={},revision=0,webMode=false;
const getData=()=>({...Object.fromEntries(fields.map(f=>[f.id,f.type==='checkbox'?f.checked:f.value])),images});
const blank=getData();
const sample={...blank,title:'The cost of a campus commute',course:'Quantitative Reasoning',number:'01',author:'Example student',teacher:'Course instructor',group:'BSSE – B',term:'1st',roll:'SAMPLE-01',
dek:'For a student travelling four days a week, the better deal depends on a single question. How many days will they actually be on campus?',
clo:'Compare two transport options using monthly cost and a break-even calculation.',
content:'# The question\nA student visits campus four days a week. Would a monthly bus pass cost less than paying for each trip? This example uses fictional fares over a four-week period.\n\n# Comparing the options\nEach return journey costs **Rs. 160**. The monthly pass costs **Rs. 2,000**.\n\n| Option | Calculation | Monthly cost |\n| Single fares | 16 × 160 | Rs. 2,560 |\n| Bus pass | Fixed | Rs. 2,000 |\n\n## Break-even point\nThe pass price divided by the daily fare is 12.5. On the thirteenth travel day, the pass begins saving money.\n\n> One less week of travel changes the decision.\n\n# Conclusion\nAt sixteen days the pass saves Rs. 560. At twelve days, separate fares cost Rs. 1,920. A student who expects a week of online classes would save Rs. 80 by paying per trip.'};
let dirty=false,timer,wasWriting=false;
const tell=text=>{el('draftState').textContent=text};
function update(){
 clearTimeout(timer);timer=null;
 const data=getData();
 const empty=!['title','content','author','course','department','clo','refs','roll','teacher','date','group','term','number'].some(key=>data[key].trim());
 const m=model(empty?{...data,...Object.fromEntries(['title','content','author','course','clo','group','roll','teacher','term','number'].map(key=>[key,sample[key]])),dek:data.dek||sample.dek}:data);
 el('mode').textContent=empty?'Example preview':'Live preview';
 el('count').textContent=(empty?0:m.words)+' words';
 for(const btn of document.querySelectorAll('[data-style]'))btn.setAttribute('aria-pressed',btn.dataset.style===m.theme);
 if(webMode)el('siteFrame').srcdoc=website(m,el('paperStyle').textContent);
 else {
   paginate(m);
   if(!empty&&data.content.trim()&&!el('write').hidden&&!wasWriting&&m.coverOn)goPage(1);
   wasWriting=!!data.content.trim();
 }
 const stats=webMode?(m.webLayout==='handbook'?'Handbook':'Feature article'):pageList.length+' A4 '+(pageList.length===1?'page':'pages');
 el('stats').textContent=empty?'Start typing to replace':stats+'  ·  '+m.words+' words';
 return m;
}
// Resolve fragment links inside the preview, including when opened from disk.
el('siteFrame').onload=()=>{
 const doc=el('siteFrame').contentDocument;
 if(!webMode||!doc)return;
 doc.addEventListener('click',event=>{
   const link=event.target.closest('a[href^="#"]');
   if(!link)return;
   event.preventDefault();
   const target=doc.getElementById(link.getAttribute('href').slice(1));
   if(target)doc.defaultView.scrollTo(0,target.getBoundingClientRect().top+doc.defaultView.scrollY-(doc.defaultView.innerWidth>740?doc.querySelector('.rail').offsetHeight+12:12));
 });
};
function showWebsite(active){
 webMode=active;
 for(const key of ['webViewport','webTools'])el(key).hidden=!active;
 for(const key of ['paperViewport','paperTools'])el(key).hidden=active;
 el('paperTab').setAttribute('aria-pressed',!active);
 el('siteTab').setAttribute('aria-pressed',active);
 if(!active)el('siteFrame').removeAttribute('srcdoc');
 update();
}
el('paperTab').onclick=()=>showWebsite(false);
el('siteTab').onclick=()=>showWebsite(true);
el('seeWeb').onclick=()=>{toggle(true);showWebsite(true)};
el('phoneSize').onclick=()=>el('phoneSize').setAttribute('aria-pressed',el('webViewport').classList.toggle('phone'));
el('jump').onchange=()=>goPage(+el('jump').value);
el('zoom').onchange=()=>{const i=+el('jump').value;scalePaper();goPage(i)};
el('paperViewport').addEventListener('scroll',syncPage,{passive:true});
new ResizeObserver(()=>{scalePaper();syncPage()}).observe(el('paperViewport'));
document.querySelectorAll('[data-style]').forEach(b=>b.onclick=()=>{el('theme').value=b.dataset.style;mark();update()});
function mark(){
 revision++;
 if(!dirty)tell('Unsaved changes. Download a draft to keep your work.');
 dirty=true;
 clearTimeout(timer);
 timer=setTimeout(update,body.value.length>16000?460:150);
}
form.addEventListener('input',mark);
form.addEventListener('submit',e=>e.preventDefault());
function panel(name){
 if(name==='assist')initAssist();
 if(timer)update();
 if(!webMode)goPage(name==='write'&&el('coverOn').checked?1:0);
 el('controls').scrollTop=0;
 for(const b of document.querySelectorAll('[data-tab]')){
   const selected=b.dataset.tab===name;
   b.setAttribute('aria-pressed',selected);
   el(b.dataset.tab).hidden=!selected;
 }
}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>panel(b.dataset.tab));
el('next').onclick=()=>{panel('write');el('content').focus()};
function toggle(view){
 document.body.classList.toggle('viewing',view);
 el('edit').setAttribute('aria-pressed',!view);
 el('view').setAttribute('aria-pressed',view);
 update();
 if(!webMode)goPage(view&&!el('write').hidden&&el('coverOn').checked&&el('content').value.trim()?1:0);
 window.scrollTo(0,0);
}
el('edit').onclick=()=>toggle(false);
el('view').onclick=()=>toggle(true);
function replace(data,message){
 if((dirty||pendingAnswer||generating)&&!confirm('Replace unsaved work and clear the AI review panel?'))return;
 resetAssist();
 for(const f of fields){
   if(f.type==='checkbox')f.checked=data[f.id];else f.value=data[f.id];
 }
 revision++;images=data.images||{};showMedia();if(webMode)showWebsite(false);
 previousText='';el('undoFormat').hidden=true;dirty=false;panel('cover');toggle(false);tell(message);
}
el('example').onclick=()=>replace(sample,'Example with fictional data. Replace the sample names and figures before sharing.');
el('new').onclick=()=>replace(blank,'New document. Your work stays in this tab until you save a draft.');
const body=el('content');
function insert(s){
 if(s.length+body.value.length-(body.selectionEnd-body.selectionStart)>body.maxLength)return alert('This text would exceed the document length limit.');
 body.setRangeText(s,body.selectionStart,body.selectionEnd,'end');body.focus();mark();return true;
}
function showMedia(){
 const list=el('figList');list.replaceChildren();list.hidden=!Object.keys(images).length;
 for(const [key,a] of Object.entries(images)){
   const row=document.createElement('div');row.className='row';
   const thumb=new Image();thumb.src=a.data;thumb.alt='';
   const label=document.createElement('span');label.textContent='Image '+key;
   const reuse=document.createElement('button'),remove=document.createElement('button');
   reuse.type=remove.type='button';reuse.textContent='Insert';remove.textContent='Remove';
   reuse.onclick=()=>insert('\n![Caption](figure:'+key+')\n');
   remove.onclick=()=>{
     if(!confirm('Remove image '+key+' and its caption lines from this draft?'))return;
     body.value=lines(body.value).filter(row=>!new RegExp('^!\\[[^\\]]{0,250}\\]\\(figure:'+key+'\\)$').test(row.trim())).join('\n');
     images={...images};delete images[key];el('undoFormat').hidden=true;previousText='';showMedia();mark();
   };
   row.append(thumb,label,reuse,remove);list.append(row);
 }
}
el('addFigure').onclick=()=>el('mediaFile').click();
el('mediaFile').onchange=async event=>{
 const input=event.target,file=input.files[0],start=revision;
 input.value='';if(!file)return;
 if(Object.keys(images).length>=6)return alert('Up to six images per draft. Remove an unused image to add another.');
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024)return alert('Choose a JPG, PNG or WebP up to 5 MB.');
 let im;
 try{
   im=await createImageBitmap(file);
   const factor=Math.min(1,1400/Math.max(im.width,im.height));
   const cv=document.createElement('canvas');
   const width=cv.width=Math.max(1,Math.round(im.width*factor)),height=cv.height=Math.max(1,Math.round(im.height*factor));
   const ctx=cv.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height);
   ctx.drawImage(im,0,0,width,height);
   const data=cv.toDataURL('image/jpeg',.86);
   if(!data.startsWith('data:image/jpeg;base64,')||data.length>2200000)throw Error();
   if(start!==revision)return tell('Your text changed. Pick the image again to insert it.');
   const used=new Set(Array.from(body.value.matchAll(/\(figure:(\d+)\)/g),r=>r[1]));
   let key=1;while(images[key]||used.has(String(key)))key++;
   if(key>999)throw Error();
   const pos=body.selectionStart;
   body.setSelectionRange(pos,pos);
   if(insert('\n![Caption](figure:'+key+')\n')){
     images={...images,[key]:{width,height,data}};
     body.setSelectionRange(pos+3,pos+10);
     showMedia();tell('Replace Caption with a description. Save your draft to keep the image.');
   }
 }catch{alert('Could not read this image. Try a smaller JPG or PNG.');}finally{im?.close()}
};
const outlines=[
 ['Introduction','Main argument','Evidence','Discussion','Conclusion'],
 ['Objective','Apparatus','Theory','Procedure','Observations','Results','Precautions','Conclusion'],
 ['Project overview','Problem statement','Requirements','Design','Implementation','Testing','Conclusion'],
 ['Background','Problem','Options','Analysis','Recommendation','Conclusion']
];
el('insertOutline').onclick=()=>{
 if(body.value.trim()&&!confirm('Append outline headings after your current writing?'))return;
 body.setSelectionRange(body.value.length,body.value.length);
 insert((body.value?'\n\n':'')+outlines[el('outline').selectedIndex].map(s=>'# '+s+'\n').join('\n\n'));
};
document.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>{
 const t=b.dataset.tool;
 const selected=body.value.slice(body.selectionStart,body.selectionEnd);
 if(t==='b'||t==='i'){
   const s=selected||'text',token=t==='b'?'**':'*',start=body.selectionStart+token.length;
   insert(token+s+token);body.setSelectionRange(start,start+s.length);return;
 }
 const prefix=body.selectionStart&&body.value[body.selectionStart-1]!=='\n'?'\n':'';
 const blocks={
   h:'# '+(selected||'Heading'),sub:'## '+(selected||'Subheading'),list:lines(selected||'Item').map(s=>'- '+s).join('\n'),
   table:'| '+(selected||'Item')+' | Value |\n| First | 1 |\n| Second | 2 |',
   quote:'> '+(selected||'Quotation'),code:ticks+'\n'+(selected||'Code')+'\n'+ticks,break:'---\n'+selected
 };
 insert(prefix+blocks[t]+'\n');
});
el('tidy').onclick=()=>{
 const cleaned=tidy(body.value);
 if(cleaned===body.value){tell('Spacing and standard headings are already formatted.');return;}
 if(cleaned.length>body.maxLength)return alert('Shorten the document before formatting.');
 previousText=body.value;body.value=cleaned;el('undoFormat').hidden=false;mark();tell('Updated headings, spacing and tab-separated tables. Check the result before exporting.');
};
let previousText='';
el('undoFormat').onclick=()=>{
 if(body.value!==tidy(previousText)&&!confirm('Restore the text from before Auto-format? Later changes in this text box will be replaced.'))return;
 body.value=previousText;previousText='';el('undoFormat').hidden=true;mark();tell('Formatting reverted.');
};
function download(blob,ext){
 const name=(el('title').value.trim().replace(/[^\p{L}\p{N} -]+/gu,'').replace(/\s+/g,'-').slice(0,90)||'assignment');
 const a=document.createElement('a');
 a.href=URL.createObjectURL(blob);a.download=name+ext;
 document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
el('save').onclick=()=>{
 download(new Blob([JSON.stringify({version:'superior-assignment-3',fields:getData()},null,2)],{type:'application/json'}),'.json');
 dirty=false;tell('Draft download requested. Check your Downloads folder before closing.');
};
el('load').onclick=()=>el('draft').click();
el('draft').onchange=async event=>{
 const file=event.target.files[0];if(!file)return;
 event.target.value='';
 try{
   const seq=revision;
   if(file.size>15000000)throw Error();
   const obj=JSON.parse(await file.text());
   if(!obj?.fields||!['superior-assignment-1','superior-assignment-2','superior-assignment-3'].includes(obj.version))throw Error();
   if(obj.version==='superior-assignment-1'){
     for(const key of ['margin','webLayout','dek','byline','images'])obj.fields[key]=blank[key];
   }
   if(obj.version!=='superior-assignment-3')obj.fields.department='';
   const assets=obj.fields.images;
   if(!assets||Array.isArray(assets)||typeof assets!=='object'||Object.keys(assets).length>6)throw Error();
   const clean={};
   for(const [key,a] of Object.entries(assets)){
     if(!/^[1-9][0-9]{0,2}$/.test(key)||typeof a?.data!=='string'||a.data.length>2200000||!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(a.data))throw Error();
     const im=new Image();im.src=a.data;await im.decode();
     if(im.naturalWidth!==a.width||im.naturalHeight!==a.height||Math.max(a.width,a.height)>1400)throw Error();
     clean[key]={data:a.data,width:a.width,height:a.height};
   }
   obj.fields.images=clean;
   for(const f of fields){
     const value=obj.fields[f.id];
     if(typeof value!==typeof blank[f.id])throw Error();
     if(f.tagName==='SELECT'&&![...f.options].some(o=>o.value===value))throw Error();
     if(f.maxLength>=0&&value.length>f.maxLength)throw Error();
     if(f.type==='date'&&value){const test=f.cloneNode();test.value=value;if(test.value!==value)throw Error();}
   }
   if(seq!==revision)return tell('The draft has changed. Reopen the file when ready.');
   replace(obj.fields,'Local draft opened. Save a new copy after editing.');
 }catch{alert('Open a valid Assignment Maker JSON draft. Your current text is unchanged.');}
};
window.addEventListener('afterprint',()=>{scalePaper();syncPage()});
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
window.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();el('save').click()}});
el('close').onclick=()=>modal.close();
el('openExport').onclick=()=>{
 update();
 const data=getData();
 if(!data.title.trim()||!data.content.trim()){
   toggle(false);panel(data.title.trim()?'write':'cover');
   (data.title.trim()?body:el('title')).focus();
   return alert('Enter a title and some writing first, or load the example to try an export.');
 }
 const m=model(data);
 if(webMode)paginate(m);
 const checks=[];
 const warning=el('pageWarning');
 warning.hidden=!el('canvas').querySelector('.oversize');
 warning.textContent='One block is taller than the page. Shorten it or use smaller type. Check page breaks in the print dialog.';
 if(/\[(?:source|data) needed\]/i.test(data.content))checks.push('evidence marked as needed');
 if(m.missing.length)checks.push('missing or over-limit images ('+[...new Set(m.missing)].join(', ')+')');
 if(!data.author.trim())checks.push('student name');
 if(!data.roll.trim())checks.push('roll number');
 if(!data.course.trim())checks.push('course');
 if(!data.teacher.trim())checks.push('instructor');
 if(!data.refs.trim()&&!/^# references/im.test(data.content))checks.push('references');
 el('checks').textContent=checks.length?'Review missing details before submission — '+checks.join(', ')+'.':'Check your text, names and sources before submitting.';
 el('exportStatus').textContent='Word and PDF include submission details. '+(data.byline?'The website includes your name. ':'The website hides the student name field. ')+'Check your text and images before sharing.';
 modal.showModal();
};
el('pdf').onclick=()=>{modal.close();window.print()};
window.addEventListener('beforeprint',()=>{if(webMode)paginate(model(getData()));else update()});
function exportFile(type) {
 try{
   const m=model(getData());
   if(type==='word')download(zipParts(wordParts(m)),'.docx');
   else download(new Blob([website(m,el('paperStyle').textContent)],{type:'text/html;charset=UTF-8'}),'.html');
   el('exportStatus').textContent='Download requested. Your draft can also be saved separately for editing.';
 }catch{el('exportStatus').textContent='Could not export this document. Save a draft and try again.';}
}
el('word').onclick=()=>exportFile('word');
el('web').onclick=()=>exportFile('web');
update();
