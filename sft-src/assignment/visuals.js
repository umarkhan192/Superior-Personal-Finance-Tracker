const vis=el('visual'),cv=el('visCanvas'),ctx=cv.getContext('2d');
let visualPlacement=0;
function drawVisual(){
 const type=el('chartType').value,flow=type==='flow';
 el('chartUnit').disabled=flow;
 el('importChart').hidden=flow;
 el('visGuide').textContent=flow?'One step per line, up to six steps.':'Use Label | Number per line. A table uses the first and last columns, excluding the header.';
 let data;
 try{data=chartValues(el('chartData').value,type)}
 catch(error){el('visStatus').textContent=error.message;cv.hidden=true;el('insertVis').disabled=true;return false}
 el('visStatus').textContent='';cv.hidden=false;el('insertVis').disabled=false;
 const accent='#'+model({...blank,theme:el('theme').value}).accent;
 const n=data.length;
 const mark=(s,x,y,font=30,align='left',fill='#1a2940',width=1160)=>{
   ctx.font='600 '+font+'px Arial';ctx.textAlign=align;ctx.fillStyle=fill;ctx.fillText(s,x,y,width);
 };
 const box=(x,y,w,h,r,c)=>{ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=c;ctx.fill()};
 const line=(x,y,a,b,c,size=3)=>{ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(a,b);ctx.strokeStyle=c;ctx.lineWidth=size;ctx.stroke()};
 ctx.fillStyle='#fff';ctx.fillRect(0,0,cv.width,cv.height);
 box(0,0,1360,760,28,'#f5f7fc');
 mark(el('chartName').value.trim()||({bar:'Comparison',line:'Trend',flow:'Process'})[type],54,77,40,'left',accent,1060);
 if(!flow)mark(el('chartUnit').value,1300,76,28,'right','#445875',158);
 if(flow){
   const rows=Math.ceil(n/2),stride=615/rows,h=Math.min(150,stride-44);
   data.forEach(({label},i)=>{
     const row=Math.floor(i/2),left=(i%2===row%2),x=left?50:735,y=106+row*stride+(stride-h)/2;
     box(x,y,575,h,24,accent);box(x+27,y+h/2-32,64,64,32,'#ffffff');
     mark(String(i+1),x+59,y+h/2+11,32,'center',accent);
     let cut=label.length>24?label.lastIndexOf(' ',24):-1;
     if(cut<8&&label.length>24)cut=22;
     const parts=cut>0?[label.slice(0,cut),label.slice(cut).trim()]:[label];
     parts.forEach((str,j)=>mark(str,x+114,y+h/2+10+(j-(parts.length-1)/2)*39,31,'left','white',433));
     if(i===n-1)return;
     const mx=x+288,my=y+h/2;
     if(i%2===0){
       const sign=left?1:-1,to=680+sign*34;
       line(680-sign*34,my,to,my,accent,5);line(to-14*sign,my-13,to,my,accent,5);line(to-14*sign,my+13,to,my,accent,5);
     }else{
       const end=y+stride-9;
       line(mx,y+h+7,mx,end,accent,5);line(mx-12,end-11,mx,end,accent,5);line(mx+12,end-11,mx,end,accent,5);
     }
   });
 }else{
   const values=data.map(row=>row.value);
   const min=Math.min(0,...values),max=Math.max(0,...values),range=max-min||1;
   const px=i=>135+i*(1105/(n-1)),py=v=>622-((v-min)/range*432);
   const num=v=>v.toLocaleString('en-US',{maximumFractionDigits:4});
   for(let i=0;i<=4;i++){
     const y=py(min+range*i/4);
     line(70,y,1290,y,'#d9dfec',2);
   }
   line(70,py(0),1290,py(0),'#7b89a0');
   if(type==='line')for(let i=1;i<n;i++)line(px(i-1),py(values[i-1]),px(i),py(values[i]),accent,7);
   data.forEach(({value,label},i)=>{
     const w=1200/n,x=type==='bar'?80+w*(i+.5):px(i),y=py(value);
     const col=value<0?'#a23955':accent;
     if(type==='bar'){
       const bw=Math.min(182,w*.62);
       if(value!==0)box(x-bw/2,Math.min(y,py(0)),bw,Math.abs(y-py(0)),7,col);
     }else{box(x-13,y-13,26,26,13,accent);box(x-6,y-6,12,12,6,'white')}
     mark(num(value),x,y+(value<0?39:-23),30,'center',col,Math.min(w-8,238));
     const split=label.length>13?label.lastIndexOf(' ',13):-1;
     const pieces=split>1?[label.slice(0,split),label.slice(split+1)]:[label];
     pieces.forEach((str,j)=>mark(str,x,710-(pieces.length-1-j)*31,27,'center','#465573',Math.min(w-12,244)));
   });
 }
 return true;
}
function readTable(){
 const selected=body.value.slice(body.selectionStart,body.selectionEnd);
 const table=parseBody(selected.trim()||body.value).find(b=>b.kind==='table');
 if(!table){el('visStatus').textContent='Add a table in Write or select one complete table, including the header.';return}
 el('chartData').value=table.items.slice(1).map(r=>r[0]+' | '+r.at(-1)).join('\n');
 if(!el('chartName').value)el('chartName').value=table.items[0].at(-1).slice(0,100);
 drawVisual();
}
el('newVisual').onclick=()=>{
 visualPlacement=body.selectionEnd;
 if(!el('chartData').value&&parseBody(body.value).some(b=>b.kind==='table')&&el('chartType').value!=='flow')readTable();
 drawVisual();vis.showModal();
};
el('importChart').onclick=readTable;
el('visExample').onclick=()=>{
 const flow=el('chartType').value==='flow';
 el('chartName').value=flow?'Research process':'Illustrative travel costs';
 el('chartData').value=flow?'Define the question\nCollect observations\nAnalyze results\nReview the evidence':'Week 1 | 310\nWeek 2 | 420\nWeek 3 | 385\nWeek 4 | 470';
 el('chartUnit').value=flow?'':'PKR';drawVisual();
};
el('closeVis').onclick=()=>vis.close();
vis.addEventListener('input',drawVisual);
el('insertVis').onclick=()=>{
 if(!drawVisual())return;
 if(Object.keys(images).length>=6)return alert('Remove an image before adding another figure. The limit is six.');
 let key=1;while((images[key]||body.value.includes('(figure:'+key+')'))&&key<=999)key++;
 if(key>999)return alert('Too many figure markers.');
 const caption=(el('chartName').value.trim()||el('chartType').selectedOptions[0].textContent).replaceAll(']',')');
 const token='\n!['+caption+'](figure:'+key+')\n';
 if(body.value.length+token.length>body.maxLength)return alert('Shorten your document first.');
 const data=cv.toDataURL('image/jpeg',.94);
 images={...images,[key]:{width:cv.width,height:cv.height,data}};
 vis.close();body.setSelectionRange(visualPlacement,visualPlacement);insert(token);showMedia();update();
 if(!webMode){
   const target=[...el('canvas').querySelectorAll('figure img')].find(im=>im.src===data);
   if(target)goPage(pageList.indexOf(target.closest('.sheet')));
 }
 tell('Figure added as an image. Recreate it if the data changes.');
};
