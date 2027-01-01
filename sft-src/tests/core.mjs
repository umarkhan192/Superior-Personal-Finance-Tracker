// Standalone checks. Uses only Node, synthetic data and the same source as the app.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import {build} from "../build.mjs";
const source = name => readFileSync(new URL("../"+name,import.meta.url),"utf8").replaceAll("\r\n","\n");
const functions = "walletBook, previewMove, formAmount, money, toPaisa, fromPaisa, addMoney, subtractMoney, sumMoney, totals, expensesByCategory, indexSpending, budgetUsage, getDailyLimit, calculateFinanceProjection, healthInsights, buildForecast, spendingPlan, csvCell, readRows, classify";
const core = vm.runInNewContext(source("app/money.js")+"\n"+source("app/calculations.js")+"\n({"+functions+"})");
const {formAmount, money, toPaisa, fromPaisa, addMoney, subtractMoney, sumMoney, totals, expensesByCategory, indexSpending, budgetUsage, getDailyLimit, calculateFinanceProjection:calc, healthInsights, buildForecast, spendingPlan, csvCell, readRows, classify}=core;
const copy = value=>JSON.parse(JSON.stringify(value));
const row=(amount,type="expense",date="2026-12-01",category="Food")=>({amount,type,date,category});
const limit=(amount,category="Overall",month="2026-12-01")=>({amount,category,month});
const example=[row("0.10"),row(0.20),row("0.30","income")];
let passes=0;
async function test(title,body) {
    try { await body(); passes++; console.log("PASS", title); }
    catch(e) {console.error("FAIL",title);throw e;}
}
await test("Decimal income and expenses balance exactly",()=>{
    assert.deepEqual(copy(totals(example)),{income:0.3,expenses:0.3,balance:0});
    assert.equal(addMoney(0.1,0.2),0.3);
    assert.equal(subtractMoney(0.3,0.1),0.2);
});
await test("Negative balance and PKR precision",()=>{
    assert.equal(totals([row(0.01)]).balance,-0.01);
    assert.equal(toPaisa("999999999999.99"),99999999999999);
    assert.equal(fromPaisa(-4),-0.04);
    assert.equal(money(-0.00001),"Rs. 0");
    assert.equal(toPaisa("19.2300"),1923);
});
await test("Reject invalid inputs, fractions of paisa and unsafe totals",()=>{
    for (const input of ["Infinity", "0x10", "-1", "0.009", "1e2", "", "1000000000000"]) assert(Number.isNaN(formAmount(input)));
    assert.equal(formAmount(".25"),0.25);
    for (const amount of [NaN,Infinity,"",null,"1.011"]) assert.throws(()=>toPaisa(amount));
    assert.throws(()=>totals(Array(100).fill(row("999999999999.99"))));
});
await test("Bulk sum and category totals",()=>{
    assert.equal(sumMoney(Array(10000).fill(row("0.01")),r=>r.amount),100);
    assert.equal(expensesByCategory(example).get("Food"),0.3);
    assert.equal(expensesByCategory([row(10,"expense","2026-11-05","__proto__")]).get("__proto__"),10);
});
await test("Budget index isolates months and counts Overall only once",()=>{
    const idx=indexSpending([...example,row(3,"expense","2026-12-01","Overall"),row(4,"expense","2026-11-01")]);
    assert.equal(budgetUsage(idx,limit(20)),3.3);
    assert.equal(budgetUsage(idx,limit(20,"Food")),0.3);
    assert.equal(budgetUsage(idx,limit(20,"Food","2026-11-01")),4);
    assert.equal(budgetUsage(idx,limit(20,"Rent")),0);
});
await test("Exact daily limit, budget exhaustion, no budget",()=>{
    assert.equal(getDailyLimit(example,[limit(.3)],"2026-12-31").daily,0);
    assert.equal(getDailyLimit(example,[limit(.1)],"2026-12-31").remaining,-.2);
    assert.equal(getDailyLimit([],[],"2026-12-01"),null);
    assert.equal(getDailyLimit([],[limit(10)],"2026-12-29").daily,3.33);
});
await test("Leap year day count",()=>{
    const r=getDailyLimit([],[limit(10,"Overall","2024-02-01")],"2024-02-28");
    assert.equal(r.days,2); assert.equal(r.daily,5);
});
await test("Month-to-date comparison handles year change and future rows",()=>{
    const r=healthInsights([row(100,"expense","2025-12-02"),row(110,"expense","2026-01-02"),row(20,"income","2026-01-03")],[],"2026-01-02");
    assert.equal(r.change,10); assert.equal(r.income,0); assert.equal(r.savingsRate,null);
});
await test("Unequal month lengths use comparable periods",()=>{
    const r=healthInsights([row(10,"expense","2024-02-29"),row(11,"expense","2024-03-31")],[],"2024-03-31");
    assert.equal(r.matchedDays,29); assert.equal(r.matchedCurrent,0); assert.equal(r.expenses,1100);
});
await test("Zero rate loans and regular contributions",()=>{
    assert.equal(calc("loan",1200,0,12)["Monthly installment"],100);
    assert.equal(calc("savings",20,0,5)["Estimated future savings"],100);
});
await test("Monthly compounding and invalid projection terms",()=>{
    assert(Math.abs(calc("compound",100,12,2)["Estimated future value"]-102.01)<1e-8);
    for(const term of [0,-1,1201,1.5])assert.throws(()=>calc("loan",1,1,term));
    assert.throws(()=>calc("loan",1,-1,12));
});
await test("30-day forecast counts due items once, excludes paid and inactive",()=>{
    const r=buildForecast([row(500,"income"),row(100,"expense","2027-01-01")],
        [{amount:120,due_date:"2026-12-01",status:"pending"},{amount:120,due_date:"2027-01-02",status:"paid"}],
        [{type:"income",amount:1,frequency:"daily",next_date:"2027-01-01",active:true},{type:"expense",amount:5,frequency:"daily",next_date:"2027-01-01",active:false}],
        "2026-12-31",{bills:true,recurring:true});
    assert.equal(r.opening,500);assert.equal(r.ending,310);assert.equal(r.points.length,31);assert.equal(r.eventCount,32);
});
await test("Monthly schedule clamps to February end",()=>{
    const r=buildForecast([],[],[{type:"expense",amount:1,frequency:"monthly",next_date:"2024-01-31",active:true}],
      "2024-01-30",{recurring:true});
    assert.equal(r.expense,2); assert.equal(r.points.at(-1).label,"2024-02-29");
});
const header="Date,Title,Type,Category,Amount (PKR),Payment Method,Notes\r\n";
const entry='2024-02-29,"Food, books",expense,Food,10.25,Cash,"Hello ""team"""';
await test("UTF-8 CSV supports BOM, quotes and duplicates",()=>{
    const list=readRows("\uFEFF"+header+entry+"\n"+entry);
    assert.equal(list[0].record.notes,'Hello "team"');
    assert.equal(list[0].record.title,"Food, books"); assert.equal(classify(list,[])[1].status,"Duplicate");
    assert.equal(classify(list,[list[0].record])[0].status,"Duplicate");
});
await test("CSV validation rejects bad dates, columns, amounts and oversized imports",()=>{
    for(const e of [entry.replace("2024","2023"),entry.replace("10.25","-5"),entry.replace("10.25","0.009"),entry+",extra"])assert(readRows(header+e)[0].error);
    assert.throws(()=>readRows("date,type\nx,y"));assert.throws(()=>readRows(header+Array(251).fill(entry).join("\n")));
});
await test("CSV export escapes quotes and formula prefixes",()=>{
    for(const item of ["=x","+1","-1","@x","   +2","\tvalue"])assert(csvCell(item).startsWith('"\''));
    assert.equal(csvCell('a"b'),'"a""b"');
});
async function readPages(pages) {
    const rt={currentUser:{id:"a"},sessionVersion:1,db:{from(){
        const q={select(){return q},eq(){return q},limit(){return q},gt(){return q},order(){return q},then(ok){const part=pages.shift();ok({data:part||[]})}};
        return q;
    }}};
    return await vm.runInNewContext(source("app/query.js")+'\nfetchFinanceRows("transactions","a","date",false)',rt);
}
await test("Pagination and sorting across 501 rows",async()=>{
    const rows=Array.from({length:501},(_,i)=>({user_id:"a",id:String(i).padStart(5,"0"),date:i}));
    const out=await readPages([rows.slice(0,500),rows.slice(500)]);
    assert.equal(out.data.length,501); assert.equal(out.data[0].date,500);
});
await test("Mismatched owner and stalled cursor fail closed",async()=>{
    const one=[{user_id:"a",id:"1"}];
    assert((await readPages([[{user_id:"b",id:"2"}]])).error);
    assert((await readPages([one,one])).error);
});
await test("Page structure and navigation coverage",()=>{
    const html=source("../index.html");
    const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]);
    assert.equal(new Set(ids).size,ids.length);
    const pages=new Set([...html.matchAll(/data-view="([^"]+)"/g)].map(x=>x[1]));
    assert.equal(pages.size,20);
    for(const m of html.matchAll(/data-page="([^"]+)"/g)) assert(pages.has(m[1]));
});
await test("Reproducible bundles with one lifecycle and one auth subscription",()=>{
    const built=build();
    for(const [name,s] of Object.entries(built))assert(source("../"+name)===s,name+" out of date");
    const js=built["script.js"];
    assert.equal(js.match(/db\.auth\.onAuthStateChange\(/g).length,1);
    assert(!/\b(?:openPage|renderAll|renderDashboard|handleSession)\s*=\s*(async )?function/.test(js));
    for (const file of ["pwa.js","sw.js"]) new vm.Script(source("../"+file));
    assert(JSON.parse(source("../manifest.webmanifest")).icons.length>=2);
});
await test("Numeric row IDs and inconsistent cursors",async()=>{
    const row=id=>[{user_id:"a",id}];
    const result=await readPages([row(2),row(11)]);
    assert.equal(result.data.length,2);
    assert((await readPages([row(2),row("11")])).error);
});
const assignment=vm.runInNewContext(source("assignment/format.js")+"\n"+source("assignment/word.js")+"\n({model,rich,render,wordParts,zipParts,website,tidy,chartValues})",{Blob,TextEncoder,atob});
const report=assignment.model({title:'Test <report>',author:'A & B',school:'University',content:'# Section one\n\n| Name | Score |\n| A | 5 |\n<img src=x>\n# Conclusion\n**Done**',refs:'One reference',number:'4',clo:'Outcome',size:'12',font:'Georgia',spacing:'1.5',numbered:true,coverOn:true,theme:'editorial'});
await test("Assignment text, headings, tables and basic formatting",()=>{
    assert.equal(assignment.rich("**Done** and *more*"),"<strong>Done</strong> and <em>more</em>");
    assert.equal(assignment.tidy("Introduction:\nA   line"),"# Introduction\nA line");
    assert.equal(report.headings.length,2);
    const html=assignment.render(report);
    assert(html.includes("<td>5</td>") && html.includes("A &amp; B"));
});
await test("Assignment website escapes markup and links to headings",()=>{
    const html=assignment.website(report,"");
    assert(!html.includes("<img"));assert(html.includes("&lt;img src=x&gt;"));
    assert(html.includes('href="#section-2"')&&html.includes('id="section-2"'));
});
await test("Word package uses A4, a cover break and XML text escaping",async()=>{
    const parts=assignment.wordParts(report);
    const xml=parts["word/document.xml"];
    assert(xml.includes("<w:pageBreakBefore/>") && xml.includes('w:w="11906"'));
    assert(xml.includes("A &amp; B") && !xml.includes("<img"));
    const bytes=new Uint8Array(await assignment.zipParts(parts).arrayBuffer());
    assert.equal(bytes[0],80);assert.equal(bytes[1],75);
    assert.equal(bytes[bytes.length-22],80);assert.equal(bytes[bytes.length-21],75);
});
const chart=vm.runInNewContext(source("app/money.js")+"\n"+source("features/activity.js")+"\n({monthStep,monthDays,cashBuckets,graphCeiling,spendingSlices,monthMovement,sortLedger,reportPeriods})");
await test("Date picker crosses years and handles leap days",()=>{
    assert.equal(chart.monthStep("2027-01",-1),"2026-12");
    assert.equal(chart.monthStep("2026-12",1),"2027-01");
    assert.equal(chart.monthDays("2024-02"),29);
});
await test("Six-month bars include zero months and exclude future records",()=>{
    const bars=chart.cashBuckets([row(10,"expense","2026-08-02"),row(100,"income","2026-12-01"),row(20,"expense","2027-01-01")],"2026-12","6");
    assert.equal(bars[0].month,"2026-07");
    assert.equal(bars[0].expense,0);
    assert.equal(bars[1].expense,10);
    assert.equal(bars[5].income,100);
    assert.equal(bars.reduce((n,r)=>n+r.expense,0),10);
});
await test("Week boundaries cover every day once including the final short week",()=>{
    const dates=Array.from({length:29},(_,i)=>row("0.50","income","2024-02-"+String(i+1).padStart(2,"0")));
    const bars=chart.cashBuckets(dates,"2024-02","week");
    assert.deepEqual(copy(bars.map(b=>b.income)),[3.5,3.5,3.5,3.5,.5]);
    assert.equal(chart.cashBuckets([],"2025-02","week").length,4);
});
await test("Category ring keeps the exact total and folds small categories",()=>{
    const cats=chart.spendingSlices(Array.from({length:7},(_,i)=>row(i+1,"expense","2026-12-09","Cat "+i)));
    assert.equal(cats.length,5);assert.equal(cats[0].amount,7);
    assert.equal(cats.at(-1).amount,6);
    assert.equal(cats.reduce((n,r)=>n+r.amount,0),28);
});
await test("Daily net includes same-day entries and resets every month",()=>{
    const movement=chart.monthMovement([...example,row(400,"income","2026-11-03"),row(1,"expense","2026-12-31")],"2026-12");
    assert.equal(movement[1],0);assert.equal(movement[30],0);assert.equal(movement[31],-1);
});
await test("Small and large cash flow scales stay finite",()=>{
    for(const n of [0,.01,.1,1,8,30,110,45000,12000000,999999999999.99]){
        const top=chart.graphCeiling(n);assert(Number.isFinite(top)&&top>0&&top>=n);
    }
});
await test("Demo runs without external scripts, styles or live configuration",()=>{
    const html=source("../demo.html");
    assert(html.includes('connect-src \'none\''));
    assert(!html.includes('supabase-config.js'));
    assert(!/<script\s+src=|<link\s+rel="stylesheet"/.test(html));
    assert(html.includes("window.SFT_DEMO=true"));
});
await test("Phase 10 public cache excludes the finance home and account settings",()=>{
    const sw=source("../sw.js");
    assert(sw.includes('v9.0-p10'));
    const files=sw.split('const publicFiles = [')[1].split('].map(url)')[0];
    assert(!files.includes("index.html")&&!files.includes("supabase-config"));
    assert(files.includes("assignment.html")&&files.includes("demo.html"));
});
await test("Worksheet rows, headings, indentation and literal code",()=>{
    const source="Discussion:\n\tIndented\nDay\tFare\nMonday\t160\n~~~\nA\tB\n~~~".replaceAll("~~~",String.fromCharCode(96).repeat(3));
    const clean=assignment.tidy(source);
    assert(clean.includes("# Discussion\nIndented\n| Day | Fare |\n| Monday | 160 |"));
    assert(clean.includes("\nA\tB\n"));
    assert.equal(assignment.tidy(clean),clean);
});
await test("Website hides submission fields and supports an optional byline",()=>{
    const withDetails=assignment.model({...report,roll:"PRIVATE-ID",group:"PRIVATE-GROUP",teacher:"PRIVATE-INSTRUCTOR",term:"PRIVATE-TERM"});
    const html=assignment.website(withDetails,"");
    assert(!html.includes("A &amp; B")&&!html.includes("PRIVATE-"));
    const signed=assignment.website({...withDetails,byline:true},"");
    assert(signed.includes("A &amp; B")&&!signed.includes("PRIVATE-"));
});
await test("Both website layouts include navigation and escape the summary",()=>{
    for(const webLayout of ["feature","handbook"]){
      const html=assignment.website({...report,webLayout,dek:"<svg onload=1> & words"},"");
      assert(html.includes("editorial "+webLayout)&&html.includes('href="#sources"'));
      assert(html.includes("&lt;svg onload=1&gt; &amp; words"));
      assert(!/<script|https?:\/\//i.test(html));
    }
});
await test("Selected margins determine A4 and Word table widths",()=>{
    const m=assignment.model({...report,margin:"25.4"});
    const xml=assignment.wordParts(m)["word/document.xml"];
    assert(xml.includes('w:left="1440"')&&xml.includes('w:tblW w:w="9026"'));
    assert(assignment.render(m).includes("--margin:25.4mm"));
    assert.equal(assignment.model({...report,margin:"0"}).margin,"20");
});
await test("Word section links have corresponding bookmarks and repeated table headers",()=>{
    const xml=assignment.wordParts({...report,toc:true})['word/document.xml'];
    for(const n of [1,2])assert(xml.includes('w:anchor="Section'+n+'"')&&xml.includes('w:name="Section'+n+'"'));
    assert(xml.includes('<w:tblHeader/>'));
});
await test("Reused figures keep numbering, captions and a single binary part",async()=>{
    const m=assignment.model({...report,images:{1:{data:"data:image/jpeg;base64,/9j/2Q==",width:120,height:100}},content:"![First <title>](figure:1)\n![Repeat](figure:1)"});
    const parts=assignment.wordParts(m);
    assert.equal(m.figures,2);
    assert.equal(Object.keys(parts).filter(k=>k.startsWith("word/media")).length,1);
    assert.deepEqual([...parts["word/media/figure1.jpg"]],[255,216,255,217]);
    assert(parts['word/document.xml'].includes('Figure 2'));
    assert(assignment.website(m,"").includes("First &lt;title&gt;"));
    assert((await assignment.zipParts(parts).arrayBuffer()).byteLength>256);
});
await test("Missing image tokens are visible and unused media stays out of exports",()=>{
    const report2=assignment.model({...report,images:{3:{data:'private-data'}},content:"![Some image](figure:4)\n![URL](https://invalid.example/a.jpg)"});
    assert.equal(report2.missing.length,1);
    const html=assignment.website(report2,"");
    assert(html.includes("Missing figure 4")&&!html.includes("<img")&&!html.includes("private-data"));
    assert(!Object.keys(assignment.wordParts(report2)).some(k=>k.startsWith("word/media")));
});
await test("Generated editor includes print layout, local web styling and isolated preview",()=>{
    const html=source("../assignment.html");
    assert(html.includes("function paginate(m)")&&html.includes("class=\"switcher\""));
    assert(html.includes("sandbox=\"allow-same-origin\"")&&!html.includes("allow-scripts"));
    assert(!html.includes("/* WEB-CSS */")&&html.includes(".handbook .lead"));
    assert(html.includes("connect-src 'none'")&&!/<script\s+src=/.test(html));
});
import {makeBrief} from '../ai/prompt.mjs';
import {generate,localModels} from '../ai/server.mjs';
const spec={topic:'Compare two bus fares',notes:'Use simple examples.',mode:'draft',kind:'case',target:'500',language:'English',passage:''};
const okReply=value=>({ok:true,json:async()=>value});
await test("Generation brief keeps only the topic and explicit notes",()=>{
 const brief=makeBrief({...spec,teacher:'NO-A',roll:'NO-B',transactions:'NO-C',key:'NO-D',images:'NO-E'});
 assert.deepEqual(JSON.parse(brief.input),{topic:spec.topic,notes:spec.notes});
 assert(!JSON.stringify(brief).includes('NO-'));
 assert.match(brief.instructions,/do not invent/i);
});
await test("Brief enforces task, length, topic, language and passage",()=>{
 for(const override of [{topic:''},{mode:'bad'},{kind:'constructor'},{language:'bad'},{notes:'x'.repeat(6001)},{target:'999999'},{mode:'revise'},{passage:'auto copy'}]){
  assert.throws(()=>makeBrief({...spec,...override}));
 }
 for(const mode of ['revise','critique'])assert.equal(JSON.parse(makeBrief({...spec,mode,passage:'Example.'}).input).passage,'Example.');
});
await test("OpenAI adapter handles multiple output items with storage off using a fixture",async()=>{
 const request=async(url,init)=>{
  assert.equal(url,'https://api.openai.com/v1/responses');
  assert.equal(init.redirect,'error');
  const body=JSON.parse(init.body);
  assert.equal(body.store,false);assert(!init.body.includes('dummy-test-secret'));
  return okReply({status:'completed',output:[{type:'reasoning'},{type:'message',role:'assistant',content:[{type:'output_text',text:'# Section'},{type:'output_text',text:'A paragraph.'}]}]});
 };
 assert.equal(await generate({request,key:'dummy-test-secret',provider:'openai',model:'test'},spec),'# Section\nA paragraph.');
});
await test("Incomplete, empty or refused model responses never replace the document",async()=>{
 for(const data of [{status:'incomplete'},{status:'completed',output:[]},{status:'completed',output:[{type:'message',role:'assistant',content:[{type:'refusal'}]}]}]){
  await assert.rejects(generate({provider:'openai',key:'fake',model:'test',request:async()=>okReply(data)},spec));
 }
});
await test("Local adapter excludes remote models and sends no API key",async()=>{
 const request=async(url,init)=>{
  assert(url.startsWith('http://127.0.0.1:11434/api/'));
  if(url.endsWith('tags'))return okReply({models:[{name:'test:1b',size:1200000},{name:'test:cloud',size:1900000},{name:'remote',size:1300000,remote_host:'other'}]});
  assert(!init.headers.Authorization);assert.equal(JSON.parse(init.body).stream,false);
  return okReply({done:true,message:{content:'Local test output'}});
 };
 assert.deepEqual(await localModels(request),['test:1b']);
 assert.equal(await generate({provider:'ollama',model:'test:1b',request},spec),'Local test output');
 await assert.rejects(generate({provider:'ollama',model:'test:cloud',request},spec));
});
await test("Service errors omit provider response bodies",async()=>{
 for(const status of [401,403,404,429,500]){
  await assert.rejects(generate({provider:'openai',model:'test',key:'dummy',request:async()=>({ok:false,status,text:()=>{throw Error('private')}})},spec),e=>e.public&&!e.message.includes('private'));
 }
});
await test("University theme renders department only in A4 and Word",()=>{
 const university=assignment.model({...report,theme:'academy',department:'Computing & Software'});
 assert(assignment.render(university).includes('Computing &amp; Software'));
 assert(assignment.wordParts(university)['word/document.xml'].includes('Computing &amp; Software'));
 assert(!assignment.website(university,'').includes('Computing &amp; Software'));
});
await test("Academic heading cleanup preserves numbered list content",()=>{
 assert.equal(assignment.tidy('1. Introduction\n### Details\n1. Add water\n2. Conclusion'), '# Introduction\n## Details\n1. Add water\n# Conclusion');
});
await test("Chart data supports table cells, signed values and PKR",()=>{
 const items=assignment.chartValues('| A | 10 | Rs. 1,250.75 |\nB\t-0.51\nC | 0','bar');
 assert.deepEqual(copy(items.map(i=>i.value)),[1250.75,-.51,0]);
});
await test("Visuals reject invalid numbers, ambiguous rows and oversized processes",()=>{
 for(const v of ['a | 2\nb | missing','a | 3\nb | 1,1','a | 1e18\nb | 1','a | 1'])assert.throws(()=>assignment.chartValues(v,'line'));
 assert.throws(()=>assignment.chartValues('A\nB\nC\nD\nE\nF\nG','flow'));
 assert.equal(assignment.chartValues('Assess\nPlan\nTest','flow').length,3);
});
await test("Report presets respect leap days, year boundaries and inclusive weeks",()=>{
 assert.deepEqual(copy(chart.reportPeriods('2024-03-01').last),['2024-02-01','2024-02-29']);
 assert.deepEqual(copy(chart.reportPeriods('2027-01-02').week),['2026-12-27','2027-01-02']);
 assert.deepEqual(copy(chart.reportPeriods('2027-01-02').last),['2026-12-01','2026-12-31']);
});
await test("Ledger amount and date sort never mutate loaded records",()=>{
 const list=[row(8,'expense','2026-01-02'),row(2,'income','2026-02-01'),row(55,'expense','2026-01-01')];
 for(const [order,amount] of [['high',55],['low',2],['old',55],['',2]])assert.equal(chart.sortLedger(list,order)[0].amount,amount);
 assert.equal(list[0].amount,8);
});
await test("University emblem sizing and AI control styles are present in the editor",()=>{
    const styles=source("assignment/studio.css");
    assert(styles.includes(".academy .crest")&&styles.includes(".ai-lead")&&styles.includes("height:17mm"));
    assert(!styles.includes("getElementById")&&!styles.includes("function "));
    assert(source("../assignment.html").includes(styles.trim()));
});
const brief=vm.runInNewContext(source("app/money.js")+"\n"+source("features/activity.js").split("function cashBuckets")[0]+"\n"+source("features/guide.js").split("function renderGuide")[0]+"\nguideAnswer");
const checkGuide=(topic,rows,prior=[],plan=0,caps=[])=>brief(topic,rows,prior,plan,"2026-12",caps);
await test("Brief shows missing records",()=>assert.match(checkGuide("summary",[]),/No transactions/));
await test("Brief handles zero income",()=>assert.match(checkGuide("summary",[row(25)]),/exceeded income by Rs. 25/));
await test("Brief counts budget overruns exactly",()=>assert.match(checkGuide("budget",[row(20.25)],[],20,[limit(20,"Food")]),/Food is over by Rs. 0.25/));
await test("Brief handles missing comparison history",()=>assert.match(checkGuide("compare",[row(20)]),/No transactions/));
await test("Brief handles zero baseline",()=>assert.doesNotMatch(checkGuide("compare",[row(20)],[row(12,"income")]),/NaN|Infinity|%/));
await test("Scenario preserves the ledger",()=>{
 const data=[row(100,"income"),row(25),row(15)]; const before=copy(data);
 assert.match(checkGuide("scenario",data),/Rs. 64/);assert.deepEqual(data,before);
});
await test("Live reload finds only the outer document closing tags",()=>{
 const output=build();
 for (const name of ["assignment.html","demo.html"]) {
    for (const tag of ["body","html","head"]) {
        assert.equal(output[name].toLowerCase().split("</"+tag+">").length,2,name+" closing "+tag);
    }
    assert(output[name].lastIndexOf("</script>") < output[name].indexOf("</body>"));
 }
});
const outlook=(tx,days=7)=>buildForecast(tx,[],[],"2026-12-31",{days});
await test("7 and 90 days include only their own dates",()=>{
 const tx=[row(1,"income","2027-01-08"),row(9,"income","2027-03-31"),row(10,"income","2027-04-01")];
 assert.equal(outlook(tx).ending,0);
 assert.equal(outlook(tx,90).ending,10);
 assert.throws(()=>outlook(tx,91));
});
await test("A late deposit cannot fund an earlier purchase",()=>{
 const b=outlook([row(50,"income"),row(500,"income","2027-01-03")]);
 const p=core.spendingPlan(b,10,10,16);
 assert.equal(p.limit,15);assert.equal(p.first.label,"2027-01-02");assert.equal(p.low.balance,8);assert.equal(p.ending,428);
});
await test("Daily ceiling rounds down to paisa and leaves records intact",()=>{
 const b=outlook([row(1,"income")]),before=JSON.stringify(b);
 const p=core.spendingPlan(b,0,0,.14);
 assert.equal(p.limit,.14);assert.equal(p.ending,.02);assert.equal(JSON.stringify(b),before);
});
await test("Reserve distinguishes a zero ceiling from an impossible floor",()=>{
 const b=outlook([]);
 assert.equal(core.spendingPlan(b,0,0,0).limit,0);
 assert.equal(core.spendingPlan(b,1,0,0).limit,null);
 assert.throws(()=>core.spendingPlan(b,0,-1,0));
 assert.throws(()=>core.spendingPlan(b,0,.001,0));
});
await test("90 daily reminders plus a pending bill reconcile to timeline",()=>{
 const b=buildForecast([],[{status:"pending",amount:2,due_date:"2026-12-30"}],[{next_date:"2027-01-01",active:true,type:"expense",frequency:"daily",amount:.1}],"2026-12-31",{days:90,bills:true,recurring:true});
 assert.equal(b.eventCount,91);assert.equal(b.expense,11);assert.equal(b.points[1].entries.length,2);
});
const walletDay="2026-12-31",move={source:"Bank",destination:"Cash",amount:"10.21",id:"first"};
const walletRows=[{...row(100,"income"),payment_method:"bank "},{...row(0.1,"expense"),payment_method:"Cash"},row(1,"income","2027-01-01")];
await test("Wallets preserve the combined ledger and exclude future entries",()=>{
 const b=core.walletBook(walletRows,[move],walletDay);
 assert.equal(b.balances.Bank,89.79);assert.equal(b.balances.Cash,10.11);assert.equal(b.total,99.90);
 assert.equal(b.total,core.walletBook(walletRows,[],walletDay).total);
});
await test("Legacy methods stay in Other and negative balances stay visible",()=>{
 const b=core.walletBook([...walletRows,row(2,"income")],[],walletDay);
 assert.equal(b.balances.Other,2);assert.equal(b.balances.Cash,-0.1);
});
await test("Reject duplicate, unknown and same-wallet transfers",()=>{
 for(const list of [[move,move],[{...move,destination:"Bank"}],[{...move,source:"Unlisted"}]])assert.throws(()=>core.walletBook(walletRows,list,walletDay));
});
await test("Transfer preview enforces available funds and exact paisa",()=>{
 const b=core.walletBook(walletRows,[],walletDay);
 for(const amount of ["-1","0","0.001","100.01","1e3"])assert.throws(()=>core.previewMove(b,"Bank","Cash",amount));
 const preview=core.previewMove(b,"Bank","Cash","100");
 assert.equal(preview.out,0);assert.equal(preview.into,99.9);assert.equal(b.balances.Bank,100);
});
await test("A reverse transfer cancels the wallet movement only",()=>{
 const b=core.walletBook(walletRows,[move,{...move,id:"return",source:"Cash",destination:"Bank"}],walletDay);
 assert.equal(b.balances.Bank,100);assert.equal(b.balances.Cash,-0.1);assert.equal(b.total,99.9);
});
console.log("PASS",passes,"checks. No external requests.");
