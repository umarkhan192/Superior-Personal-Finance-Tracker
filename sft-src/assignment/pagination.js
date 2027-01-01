// Lay out once at print size. Only the outer preview is scaled on resize.
let pageList=[],scale=1;
function scalePaper(){
 const view=el('paperViewport'),paper=el('canvas'),doc=paper.firstElementChild;
 if(!doc||!view.clientWidth)return;
 const choice=el('zoom').value;
 const width=(view.clientWidth-parseFloat(getComputedStyle(view).paddingLeft)*2-1)/doc.offsetWidth;
 const height=(view.clientHeight-24)/1121;
 scale=choice==='fit'?Math.min(width,1.5):choice==='page'?Math.min(width,Math.max(.32,height),1):Number(choice);
 doc.style.setProperty('--zoom',scale);
 paper.style.width=Math.ceil(doc.offsetWidth*scale)+'px';
 paper.style.height=Math.ceil(doc.offsetHeight*scale)+'px';
}
function goPage(i){
 const page=pageList[i];
 if(!page)return;
 el('jump').value=String(i);
 el('paperViewport').scrollTop=page.offsetTop*scale;
}
function splitText(node,fits){
 const text=node.textContent;
 if(text.length<2)return false;
 const range=document.createRange(),walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT);
 const spans=[];
 let offset=0;
 for(let t=walker.nextNode();t;t=walker.nextNode()){
   spans.push({t,offset});offset+=t.length;
 }
 function cut(n,tail=false){
   const point=spans.find(x=>x.offset+x.t.length>=n);
   range.selectNodeContents(node);
   if(tail)range.setStart(point.t,n-point.offset);
   else range.setEnd(point.t,n-point.offset);
   const piece=node.cloneNode(false);piece.append(range.cloneContents());return piece;
 }
 let lo=0,hi=text.length-1;
 while(lo<hi){
   const mid=Math.ceil((lo+hi)/2);
   if(fits(cut(mid)))lo=mid;else hi=mid-1;
 }
 const space=text.slice(0,lo).search(/\s+\S*$/u);
 if(space>lo*.7)lo=space+1;
 if(lo>0&&/[\uD800-\uDBFF]/.test(text[lo-1]))lo--;
 if(!lo)return false;
 return [cut(lo),cut(lo,true)];
}
function splitRows(node,fits){
 const table=node.tagName==='TABLE';
 const rows=table?node.tBodies[0]:node;
 if(rows.children.length<2)return false;
 const piece=n=>{
   const a=node.cloneNode(false);
   if(table)a.append(node.tHead.cloneNode(true),document.createElement('tbody'));
   const target=table?a.tBodies[0]:a;
   for(let i=0;i<n;i++)target.append(rows.children[i].cloneNode(true));
   return a;
 };
 let hi=1,lo=0;
 while(hi<rows.children.length&&fits(piece(hi))){lo=hi;hi*=2;}
 hi=Math.min(hi,rows.children.length)-1;
 while(lo<hi){
   const mid=Math.ceil((lo+hi)/2);
   if(fits(piece(mid)))lo=mid;else hi=mid-1;
 }
 if(!lo)return false;
 const head=piece(lo);
 for(let i=0;i<lo;i++)rows.firstElementChild.remove();
 if(node.tagName==='OL')node.start+=lo;
 return [head,node];
}
function paginate(m){
 const paper=el('canvas'),viewport=el('paperViewport');
 const y=viewport.scrollTop;
 document.body.classList.toggle('measuring',!viewport.clientWidth);
 paper.innerHTML=render(m);
 const doc=paper.firstElementChild,cover=doc.querySelector('.fly'),source=doc.querySelector('.pages');
 source.remove();
 if(cover){
   const tooBig=()=>cover.lastElementChild.offsetTop+cover.lastElementChild.offsetHeight>cover.clientHeight-parseFloat(getComputedStyle(cover).paddingBottom)+1;
   if(tooBig())cover.classList.add('compact');
   if(tooBig())cover.classList.add('oversize');
 }
 source.querySelector('.running')?.remove();
 const blocks=[...source.children];
 let flow;
 function next(){
   const sheet=document.createElement('section');
   sheet.className='sheet pages';
   sheet.innerHTML='<div class="running"><span></span><span></span></div><div class="flow"></div><div class="folio"><span></span><b></b></div>';
   sheet.querySelector('.running span').textContent=m.course||m.label;
   sheet.querySelector('.running span+span').textContent=m.author;
   sheet.querySelector('.folio span').textContent=m.title;
   flow=sheet.querySelector('.flow');doc.append(sheet);
 }
 const overflow=()=>flow.scrollHeight>flow.clientHeight+1;
 function fits(tmp){flow.append(tmp);const ok=!overflow();tmp.remove();return ok;}
 const heading=n=>n?.matches('h2,h3');
 if(blocks.length||!cover)next();
 for(let i=0;i<blocks.length;i++){
   let node=blocks[i];
   if((node.classList.contains('forced')||flow.parentNode.classList.contains('oversize'))&&flow.childElementCount)next();
   while(node){
     const occupied=!!flow.childElementCount;
     // Avoid relaying out the entire remaining table or list on every page.
     const rows=node.tagName==='TABLE'?node.tBodies[0]:node;
     const longGroup=node.matches('ol,ul,table')&&rows.children.length>80;
     if(!longGroup){
       flow.append(node);
       if(!overflow())break;
       node.remove();
     }
     let parts;
     if(node.matches('ol,ul,table'))parts=splitRows(node,fits);
     else if(node.matches('p,pre,blockquote')&&(!occupied||node.textContent.length>360||heading(flow.lastElementChild)))parts=splitText(node,fits);
     if(parts){
       flow.append(parts[0]);node=parts[1];next();continue;
     }
     if(occupied){
       const keep=[];
       while(heading(flow.lastElementChild)&&flow.childElementCount>1&&keep.length<2){
         keep.unshift(flow.lastElementChild);flow.lastElementChild.remove();
       }
       next();flow.append(...keep);continue;
     }
     // A single enormous cell or heading may need native print flow.
     if(longGroup){
       const part=node.cloneNode(false);
       if(node.matches('table'))part.append(node.tHead.cloneNode(true),document.createElement('tbody'));
       (part.tBodies?.[0]||part).append(rows.firstElementChild);
       if(node.matches('ol'))node.start++;
       flow.append(part);flow.parentNode.classList.add('oversize');next();continue;
     }
     flow.append(node);flow.parentNode.classList.add('oversize');break;
   }
 }
 pageList=[...doc.children];
 const jump=el('jump');jump.replaceChildren();
 const fragments=new Map();
 pageList.forEach((p,i)=>{
   jump.add(new Option('Page '+(i+1)+' / '+pageList.length,i));
   const num=p.querySelector('.folio b');if(num)num.textContent=(i+1)+' / '+pageList.length;
   p.querySelectorAll('[id]').forEach(h=>fragments.set('#'+h.id,i));
 });
 doc.querySelectorAll('.contents a').forEach(a=>{
   const page=fragments.get(a.getAttribute('href'));
   a.dataset.page=page+1;a.onclick=e=>{e.preventDefault();goPage(page)};
 });
 document.body.classList.remove('measuring');
 scalePaper();viewport.scrollTop=y;syncPage();
}
function syncPage(){
 const view=el('paperViewport');
 if(!view.clientWidth)return;
 let i=0;while(i+1<pageList.length&&pageList[i+1].offsetTop*scale<=view.scrollTop+view.clientHeight*.35)i++;
 el('jump').value=String(i);
}
