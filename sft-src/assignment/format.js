// Parse a small, deliberately plain-text format. Never interpret user HTML.
const esc=s=>String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const lines=s=>s.replace(/\r\n?/g,'\n').split('\n');
const ticks=String.fromCharCode(96).repeat(3);
function inline(s) {
 return s.split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g).map((part,i)=>{
    const n=i%2 && part.startsWith('**') ? 2 : i%2;
    return {kind:n===2?'strong':n?'em':'',text:n?part.slice(n,-n):part};
 }).filter(token=>token.text);
}
function rich(s){
 return inline(s).map(({kind,text})=>kind?'<'+kind+'>'+esc(text)+'</'+kind+'>':esc(text)).join('');
}
function tidy(s) {
 let inside=false;
 const result=[];
 for (let row of lines(s)) {
   if(row.trim()===ticks){inside=!inside;result.push(row);continue;}
   if(inside){result.push(row);continue;}
   const cols=row.split('\t').map(x=>x.trim());
   const tabRow=cols.length>1&&cols.length<=8&&!row.includes('|')&&cols.filter(Boolean).length>=2;
   if(tabRow)row='| '+cols.join(' | ')+' |';
   row=row.trim().replace(/[ \t]+/g,' ').replace(/^[•●]\s*/,'- ');
   row=row.replace(/^(#{1,2})\s+\*\*(.+?)\*\*$/, '$1 $2');
   if(/^\*\*[^*]{1,72}\*\*:?$/.test(row))row='# '+row.replace(/^\*\*|\*\*:?$/g,'').replace(/:$/,'');
   if(/^(?:abstract|introduction|objectives?|materials|apparatus|procedure|methodology|literature review|discussion|findings|results?|conclusion|references|analysis|background|recommendations|summary):?$/i.test(row))row='# '+row.replace(/:$/,'');
   if(/^#{3,6}\s+/.test(row))row=row.replace(/^#{3,6}\s+/,'## ');
   const numbered=/^(\d{1,2}(?:\.\d{1,2})?)[.)]?\s+([A-Za-z][^.!?]{0,68}):?$/.exec(row);
   if(numbered&&/^(?:introduction|abstract|methodology|objectives?|literature review|results?|discussion|conclusion|references|analysis|background|recommendations|summary|limitations|findings):?$/i.test(numbered[2]))row=(numbered[1].includes('.')?'## ':'# ')+numbered[2].replace(/:$/,'');
   if(row||result.at(-1))result.push(row);
 }
 return result.join('\n').trim();
}
function parseBody(s) {
 const rows=lines(s), out=[];
 let group=null;
 const add=(kind,text)=>{group=null;out.push({kind,text})};
 const append=(kind,row)=>{
   if(!group||group.kind!==kind){group={kind,items:[]};out.push(group);}
   group.items.push(row);
 };
 for(let i=0;i<rows.length;i++) {
   const row=rows[i].trim();
   if(!row){group=null;continue;}
   const match=/^!\[([^\]]{0,250})\]\(figure:([1-9]\d{0,2})\)$/.exec(row);
   if(match)out.push({kind:'figure',text:match[1],key:match[2]}),group=null;
   else if(row===ticks) {
     const code=[];
     while(++i<rows.length&&rows[i].trim()!==ticks)code.push(rows[i]);
     add('pre',code.join('\n'));
   }else if(row==='---')add('break','');
   else if(/^#\s+/.test(row))add('h2',row.slice(2).trim());
   else if(/^##\s+/.test(row))add('h3',row.slice(3).trim());
   else if(/^>\s+/.test(row))add('blockquote',row.slice(2));
   else if(/^[-*•]\s+/.test(row))append('ul',row.slice(2));
   else if(/^\d+[.)]\s+/.test(row))append('ol',row.replace(/^\d+[.)]\s+/,''));
   else if(/^\|.*\|.*\|$/.test(row)&&row.split('|').length<=10){
     const cells=row.slice(1,-1).split('|').map(c=>c.trim());
     if(group?.kind==='table' && cells.every(c=>/^:?-+:?$/.test(c)))continue;
     append('table',cells);
   }else add('p',row);
 }
 return out;
}
function model(data) {
 const m={...data};
 m.accent={academy:'153665',editorial:'5142BB',classic:'272D3A',botanical:'006854'}[m.theme];
 m.dateText=m.date?new Date(m.date+'T00:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'}):'';
 m.details=[['Submitted by',m.author],['Roll number',m.roll],['Class & section',m.group],['Semester',m.term],['Submitted to',m.teacher],['Submission date',m.dateText]].filter(pair=>pair[1]);
 m.label='Assignment'+(m.number?' '+m.number:'');
 m.blocks=parseBody(m.content);
 m.margin=['16','20','25.4'].includes(m.margin)?m.margin:'20';
 m.figures=0;m.missing=[];let imageBytes=0;
 for(const block of m.blocks)if(block.kind==='figure'){
   const media=m.images?.[block.key];
   if(media&&imageBytes+media.data.length<=16000000&&m.figures<60){
     imageBytes+=media.data.length;block.asset=media;block.num=++m.figures;}
   else {m.missing.push(block.key);block.kind='p';block.text=(media?'[Image limit reached] ':'[Missing figure '+block.key+'] ')+block.text;}
 }
 m.headings=[];
 for(const b of m.blocks)if(b.kind==='h2'){
   m.headings.push(b.text);
   b.num=m.headings.length;
 }
 m.references=lines(m.refs).map(s=>s.trim()).filter(Boolean);
 m.words=m.content.replace(/[#*|>]/g,' ').match(/[\p{L}\p{N}][\p{L}\p{N}’'-]*/gu)?.length||0;
 return m;
}
function tableRows(items){
 const size=items.reduce((n,row)=>Math.max(n,row.length),1);
 return items.map(row=>Array.from({length:size},(_,i)=>row[i]||''));
}
function render(m,web=false) {
 const title=esc(m.title||'Untitled assignment');
 const academy=m.theme==='academy';
 const insignia=academy?'<svg aria-hidden="true" class="crest" width="64" height="64" viewBox="0 0 60 60" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"><path d="M30 3 54 11V30Q54 46 30 57Q6 46 6 30V11ZM14 22 30 14 46 22ZM14 40H46M17 36H43M20 25V34M27 25V34M33 25V34M40 25V34"/></svg>':'<span class="seal" aria-hidden="true">'+esc(Array.from(m.school||'S')[0])+'</span>';
 const head='<div class="school">'+insignia+'<div>'+esc(m.school)+(m.department?'<div class="dept">'+esc(m.department)+'</div>':'')+'</div></div>'+
 '<div class="subject"><div class="tag">'+esc(m.label)+'</div><h1>'+title+'</h1><div class="course">'+esc(m.course)+'</div></div>'+
 (m.details.length?'<dl class="meta">'+m.details.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>':'');
 const intro=!web&&m.coverOn?'<header class="sheet fly">'+head+'</header>':'';
 const out=['<article class="document '+m.theme+(m.justify?' justified':'')+'" style="--margin:'+m.margin+'mm;--pt:'+m.size+'pt;--scale:'+(m.size/5.96).toFixed(3)+';--face:&quot;'+m.font+'&quot;;--line:'+m.spacing+'">',intro,
 '<div class="sheet pages">',web?'':m.coverOn?'<div class="running"><span>'+esc(m.course||m.label)+'</span><span>'+esc(m.author)+'</span></div>':head];
 if(m.clo)out.push('<h2>Learning outcomes</h2><p>'+rich(m.clo)+'</p>');
 if(!web&&m.toc&&m.headings.length)out.push('<h2>Contents</h2><ol class="contents">'+m.headings.map((h,i)=>'<li><a href="#section-'+(i+1)+'">'+rich(h)+'</a></li>').join('')+'</ol>');
 let pageBreak=false;
 for(const b of m.blocks) {
   const tag=b.kind;
   if(tag==='break'){pageBreak=true;continue;}
   const attrs=' class="'+(pageBreak?'forced ':'')+(tag==='p'?'bodytext':'')+'"';
   pageBreak=false;
   if(tag==='figure'){
     const a=b.asset;
     out.push('<figure'+attrs+'><img src="'+esc(a.data)+'" width="'+Number(a.width)+'" height="'+Number(a.height)+'" alt="'+esc(b.text||'Figure '+b.num)+'"><figcaption><b>Figure '+b.num+'</b>'+(b.text?' &nbsp; '+esc(b.text):'')+'</figcaption></figure>');
   }else if(tag==='table'){
     const [first,...rows]=tableRows(b.items);
     const row=(values,td)=>'<tr>'+values.map(v=>'<'+td+'>'+rich(v)+'</'+td+'>').join('')+'</tr>';
     const wide=web&&first.length>4;
     if(wide)out.push('<div class="wide-table" role="region" aria-label="Scrollable table" tabindex="0">');
     out.push('<table'+attrs+'><thead>'+row(first,'th')+'</thead><tbody>'+rows.map(r=>row(r,'td')).join('')+'</tbody></table>');
     if(wide)out.push('</div>');
   }else if(tag==='ul'||tag==='ol')out.push('<'+tag+attrs+'>'+b.items.map(t=>'<li>'+rich(t)+'</li>').join('')+'</'+tag+'>');
   else if(tag==='h2')out.push('<h2 id="section-'+b.num+'"'+attrs+'>'+(m.numbered?'<span class="chapter">'+String(b.num).padStart(2,'0')+'</span>':'')+rich(b.text)+'</h2>');
   else out.push('<'+tag+attrs+'>'+(tag==='pre'?esc(b.text):rich(b.text))+'</'+tag+'>');
 }
 if(m.references.length)out.push('<h2 id="sources">References</h2>',...m.references.map(r=>'<p class="reference">'+rich(r)+'</p>'));
 out.push('</div></article>');
 return out.join('');
}

// Standalone web articles have no script or remote asset dependencies.
function website(m,paper){
 const links=m.headings.map((h,i)=>'<a href="#section-'+(i+1)+'"><span>'+String(i+1).padStart(2,'0')+'</span>'+rich(h)+'</a>');
 if(m.references.length)links.push('<a href="#sources"><span>↗</span>References</a>');
 const details=[m.byline?m.author:'',m.dateText,Math.max(1,Math.ceil(m.words/215))+' min read'].filter(Boolean).map(x=>'<span>'+esc(x)+'</span>').join('');
 const meta=esc(m.course||m.label);
 const theme=m.theme,layout=m.webLayout==='handbook'?'handbook':'feature';
 const rings=Array.from({length:29},(_,i)=>'<path d="M'+(30+i*7)+' 415V218a'+(198-i*4)+' '+(198-i*4)+' 0 0 1 '+(396-i*8)+' 0v197"/>').join('');
 const art='<svg class="art" viewBox="0 0 460 408" fill="none" aria-hidden="true"><circle cx="289" cy="127" r="74" fill="var(--sun)"/><g stroke="currentColor" stroke-width="1.2">'+rings+'</g><path fill="var(--sun)" d="M79 68q1 24 25 25-24 0-25 25-1-25-25-25 24-1 25-25Z"/></svg>';
 const names='<div class="byline">'+details+'</div>';
 const hero='<header class="hero"><div class="wrap scene"><div class="lead"><div class="eyeline">'+meta+'</div><h1>'+esc(m.title)+'</h1>'+(m.dek?.trim()?'<p>'+esc(m.dek)+'</p>':'')+names+'</div>'+art+'</div></header>';
 const jump=links.length?'<nav aria-label="Article sections"><b>On this page</b>'+links.join('')+'</nav>':'';
 const css='/* WEB-CSS */';
 const policies="default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'";
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="'+policies+'"><title>'+esc(m.title)+'</title><style>'+paper+css+'</style><\/head><body class="'+theme+' '+layout+'" id="top">'+
 '<a class="skip" href="#article">Skip to text</a><div class="rail"><div class="wrap"><a class="imprint" href="#top"><i aria-hidden="true"></i>'+esc(m.school||'Student work')+'</a><label class="night"><input id="night" type="checkbox">Dark mode</label></div></div>'+
 hero+'<main class="wrap '+(links.length?'columns':'')+'" id="article">'+jump+render(m,true)+'</main><footer class="wrap"><span>'+meta+'</span><a href="#top">Back to top ↑</a></footer><\/body><\/html>';
}

// A visual uses the first and last columns of an explicitly chosen table.
function chartValues(raw,type){
 const input=lines(raw).map(x=>x.trim()).filter(Boolean);
 if(input.length<2||input.length>(type==='flow'?6:8))throw Error(type==='flow'?'Enter 2 to 6 steps, one per line.':'Enter 2 to 8 rows, one per line.');
 return input.map((row,i)=>{
  if(type==='flow'){
    if(row.length>44)throw Error('Keep step '+(i+1)+' under 45 characters.');
    return {label:row};
  }
  const cells=row.replace(/^\||\|$/g,'').split(/\s*[|\t]\s*/);
  const label=cells[0].trim();
  const rawNumber=cells.at(-1).replace(/^(?:Rs\.?|PKR)\s*/i,'').trim();
  if(cells.length<2||!label||label.length>24||!/^[-+]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,4})?$/.test(rawNumber))throw Error('Check row '+(i+1)+'. Use Label | Number with a short label and up to four decimal places.');
  const value=Number(rawNumber.replaceAll(',',''));
  if(!Number.isFinite(value)||Math.abs(value)>1e10)throw Error('Choose smaller values or convert units.');
  return {label,value};
 });
}
