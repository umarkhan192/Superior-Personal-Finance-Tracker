// Common page headings and shortcuts. No financial records enter browser history.
const pageNotes={
 wallets:'Track where your money is held and record moves between wallets.',
 income:'Review money received and find payments by source.',
 expenses:'Find purchases by month, category or payment method.',
 transactions:'Search your ledger, sort amounts or import a CSV.',
 budgets:'Plan your month and track category limits.',
 savings:'Check each target and update the amount saved.',
 bills:'Track due dates and mark payments as paid.',
 debts:'See what you owe and what others owe you.',
 recurring:'Manage the payments you expect to repeat.',
 calendar:'Pick a day to see transactions and upcoming payments.',
 analytics:'Explore recorded trends and a separate 30-day estimate.',
 comparison:'Compare the same part of two months.',
 reports:'Choose a date range, then print or download the results.',
 calculator:'Estimate contributions or loan payments.',
 assistant:'Review rule-based insights from your own records.',
 notifications:'Check payment reminders and budget alerts.',
 profile:'Manage your display name and account details.',
 settings:'Change your preferences and manage your data.',
 about:'Explore the student project and its features.'
};
for(const [id,note] of Object.entries(pageNotes)){
 const header=$(id).querySelector('.section-heading'),heading=header?.querySelector('h2');
 if(!heading)continue;
 if(heading.parentNode===header){
    const wrap=nodeOf('div','');heading.before(wrap);wrap.append(heading);
 }
 const title=heading.parentNode;
 title.classList.add('module-label');
 const svg=document.querySelector('#sidebar a[data-page="'+id+'"] svg');
 if(svg){const icon=nodeOf('span','module-symbol');icon.append(svg.cloneNode(true));title.prepend(icon)}
 title.append(nodeOf('p','module-note',note));
}
const rangeButtons=[];
function showReportRanges(){
 const ranges=reportPeriods(today());
 for(const [key,b] of rangeButtons){
   const [start,end]=ranges[key];
   b.setAttribute('aria-pressed',value('reportFrom')===start&&value('reportTo')===end);
 }
}
const reportNav=nodeOf('nav','quick-dates');
reportNav.setAttribute('aria-label','Report dates');
for(const [key,label] of [['week','Last 7 days'],['month','This month'],['last','Last month'],['year','This year']]){
 const b=nodeOf('button','',label);b.type='button';
 b.onclick=()=>{
   const [start,end]=reportPeriods(today())[key];
   $('reportFrom').value=start;$('reportTo').value=end;generateReport();showReportRanges();
 };
 rangeButtons.push([key,b]);reportNav.append(b);
}
$('reports').querySelector('.module-form').before(reportNav);
for(const id of ['reportFrom','reportTo'])on(id,'input',showReportRanges);
for(const prefix of ['income','expenses','transactions']){
 const filters=$(prefix+'Search').parentElement,bar=nodeOf('div','ledger-tools');
 const expand=nodeOf('button','filter-toggle','Filters');
 expand.type='button';expand.id=prefix+'Filters';expand.setAttribute('aria-expanded','false');
 bar.id=prefix+'Tools';expand.setAttribute('aria-controls',prefix+'Month '+prefix+'Category '+bar.id);
 expand.onclick=()=>{
   const open=expand.getAttribute('aria-expanded')!=='true';
   expand.setAttribute('aria-expanded',open?'true':'false');filters.classList.toggle('extended',open);
 };
 $(prefix+'Search').after(expand);
 const sort=nodeOf('select','');
 sort.id=prefix+'Order';sort.setAttribute('aria-label','Sort records');
 for(const [v,label] of [['','Newest first'],['old','Oldest first'],['high','Highest amount'],['low','Lowest amount']])sort.add(new Option(label,v));
 const month=$(prefix+'Month');
 const type=prefix==='expenses'?'expense':prefix==='income'?'income':null;
 sort.onchange=()=>renderFiltered(prefix,type);
 $(prefix+'Search').placeholder='Search records';
 for(const [offset,label] of [[0,'This month'],[-1,'Last month']]){
  const button=nodeOf('button','',label);button.type='button';button.dataset.offset=offset;
  button.onclick=()=>{month.value=monthStep(currentMonth(),offset);month.dispatchEvent(new Event('input'))};
  bar.append(button);
 }
 bar.append(sort);filters.after(bar);
}
function refreshLedgerTools(prefix){
 const current=value(prefix+'Month');
 const tools=$(prefix+'Order')?.parentElement;
 const hiddenCount=[current,value(prefix+'Category'),value(prefix+'Order'),prefix==='transactions'&&weekFilter].filter(Boolean).length;
 const expand=$(prefix+'Filters');
 if(expand)expand.textContent=hiddenCount?'Filters ('+hiddenCount+')':'Filters';
 tools?.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',current===monthStep(currentMonth(),Number(b.dataset.offset))&&!(prefix==='transactions'&&weekFilter)));
}
for(const field of document.querySelectorAll('input[type="number"]'))field.inputMode=field.step==='1'?'numeric':'decimal';
document.querySelectorAll('.modal,.auth-modal').forEach(modal=>{
 modal.addEventListener('focusin',event=>{
  if(!drawerQuery.matches||!event.target.matches('input,textarea,select'))return;
  setTimeout(()=>{if(document.activeElement===event.target)event.target.scrollIntoView({block:'nearest'})},300);
 });
});
function mobileHeight(){
 const viewport=window.visualViewport;
 if(viewport)document.documentElement.style.setProperty("--access-top",Math.round(viewport.offsetTop)+"px");
 if(viewport)document.documentElement.style.setProperty('--available-height',Math.round(viewport.height)+'px');
}
window.visualViewport?.addEventListener('resize',mobileHeight);
window.visualViewport?.addEventListener('scroll',mobileHeight);
mobileHeight();
