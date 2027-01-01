function drawTrend(name, values){
    const svg=$("spark"+name);
    const change=$("change"+name),last=values.at(-1),prior=values.at(-2);
    const delta=prior ? (last-prior)/prior*100 : null;
    change.className="trend";
    change.replaceChildren();
    if(delta===null)change.textContent=last?"No prior total":"No activity";
    else {
        const rounded=Math.abs(delta).toLocaleString("en-US",{maximumFractionDigits:1});
        const chip=nodeOf("b","",delta===0?"0%":(delta>0?"↑ ":"↓ ")+rounded+"%");
        change.append(chip," vs last month");
        if(delta!==0)change.classList.add((delta>0)===(name==="Income")?"positive":"negative");
    }
    const max=Math.max(...values);
    const lo=Math.min(...values),range=max-lo||1;
    const pts=values.map((value,i)=>[i*19+2,27-23*(value-lo)/range]);
    // Smooth monotone segments, one point per month. No overshoot between values.
    let path="M"+pts[0].join(" ");
    for(let i=1;i<pts.length;i++){
        const [x,y]=pts[i], p=pts[i-1];
        path+=" C"+(x-10)+" "+p[1]+" "+(x-9)+" "+y+" "+x+" "+y;
    }
    const id="tint"+name;
    svg.innerHTML='<defs><linearGradient id="'+id+'" x1="0" y1="0" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".22"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs><path d="'+path+' L97 30 L2 30 Z" fill="url(#'+id+')"/><path d="'+path+'" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/>';
    svg.style.display=max>0?"":"none";
}
function chartEmpty(host,heading,help) {
    const box=nodeOf("div","blank-chart");
    box.append(nodeOf("strong","",heading),nodeOf("span","",help));
    host.replaceChildren(box);
}
function drawCashflow(month) {
    const range=$("flowSpan").value;
    const host=$("cashChart"),hint=$("flowHint");
    const bars=cashBuckets(transactions,month,range);
    const max=Math.max(...bars.flatMap(b=>[b.income,b.expense]));
    const detailsPanel=$("flowDetails");
    const body=$("flowValues").tBodies[0];
    body.replaceChildren();
    detailsPanel.hidden=masked||range==="daily"||!max;
    if(!detailsPanel.hidden) for(const item of bars){
        const row=body.insertRow();
        const week=range==="week";
        const key=nodeOf("th");key.scope="row";
        const open=nodeOf("button","flow-drill",week?item.label:monthName(item.month,true)+" "+item.month.slice(2,4));
        open.type="button";
        open.setAttribute("aria-label","Open transactions for "+(week?"days "+item.label+" of ":"")+monthName(item.month));
        open.onclick=()=>goLedger("transactions",item.month,"",week?item:null);
        key.append(open);row.append(key);
        const net=subtractMoney(item.income,item.expense);
        for(const n of [item.income,item.expense,net])row.insertCell().textContent=money(n);
        row.lastElementChild.className=net<0?"net-down":"net-up";
    }
    host.replaceChildren();
    hint.textContent="";
    hint.parentElement.classList.toggle("daily",range==="daily");
    if(range==="daily")return drawDailyCurve(month,host,hint);
    if (!max) return chartEmpty(host,"No cash flow in this period","Record income or an expense to start the chart.");
    const ceiling=graphCeiling(max);
    const grid=nodeOf("div","cash-lines"),groups=nodeOf("div","cash-groups");
    for(let n=4;n>=0;n--)grid.append(nodeOf("div","cash-line",compactAmount(ceiling*n/4)));
    for(const bucket of bars) {
        const week=range==="week";
        const slot=nodeOf("button","cash-pair");
        const label=(week?"Days "+bucket.label+" · ":"")+monthName(bucket.month);
        const details=label+" · Income "+money(bucket.income)+" · Expenses "+money(bucket.expense);
        slot.setAttribute("aria-label",details+". Open transactions.");
        const labelEl=nodeOf("span","bar-name",bucket.label);
        const amount=nodeOf("span","bar-tip");
        amount.append(nodeOf("b","",label),nodeOf("span","","Income  "+money(bucket.income)),nodeOf("span","","Expenses  "+money(bucket.expense)));
        for(const key of ["income","expense"]){
            const bar=nodeOf("span","bar "+key);
            bar.style.height=bucket[key]?Math.max(1,bucket[key]*100/ceiling)+"%":"0%";
            slot.append(bar);
        }
        slot.append(labelEl,amount);
        slot.onclick=()=>goLedger("transactions",bucket.month,"",week?bucket:null);
        groups.append(slot);
    }
    host.append(grid,groups);
}
function drawDistribution(rows,total){
    const host=$("distribution");
    host.replaceChildren();
    if(!total)return chartEmpty(host,"No expenses for this month","Add an expense to see your categories.");
    const parts=spendingSlices(rows);
    const ring=nodeOf("div","spend-ring"),legend=nodeOf("div","spend-keys");
    const colors=[getComputedStyle(document.body).getPropertyValue("--flow").trim(),getComputedStyle(document.body).getPropertyValue("--teal").trim(),"#ffa961","#f27c99","#93a7e9"];
    let offset=0;
    const ns="http://www.w3.org/2000/svg";
    const svg=document.createElementNS(ns,"svg");
    svg.setAttribute("viewBox","0 0 120 120");svg.setAttribute("aria-hidden","true");
    for(const [i,part] of parts.entries()){
        const percent=100*part.amount/total;
        const arc=document.createElementNS(ns,"circle");
        const gap=parts.length===1?0:Math.min(0.78,percent/4);
        for(const [key,value] of Object.entries({cx:60,cy:60,r:51,fill:"none",stroke:colors[i],"stroke-width":15,pathLength:100,"stroke-dasharray":(percent-gap)+" "+(100-percent+gap),"stroke-dashoffset":-offset,transform:"rotate(-90 60 60)"}))arc.setAttribute(key,value);
        svg.append(arc);
        const item=nodeOf("button","slice-key");
        const dot=nodeOf("i");
        dot.style.backgroundColor=colors[i];
        const label=nodeOf("span","",part.label);
        item.append(dot,label,nodeOf("b","",money(part.amount)));
        const details=part.label+" · "+percent.toFixed(1)+"% · "+money(part.amount);
        item.title=details;
        item.setAttribute("aria-label",details+(part.group?". See all categories.":". View expenses."));
        const drill=()=>goLedger("expenses",activeMonth(),part.group?"":part.label);
        item.onclick=arc.onclick=drill;
        const title=document.createElementNS(ns,"title");
        title.textContent=details;arc.append(title);
        for(const event of ["mouseenter","focus"])item.addEventListener(event,()=>arc.classList.add("spot"));
        for(const event of ["mouseleave","blur"])item.addEventListener(event,()=>arc.classList.remove("spot"));
        legend.append(item);
        offset+=percent;
    }
    const center=nodeOf("div");
    center.append(nodeOf("small","","Spent"),nodeOf("b","",total>=1000000?"Rs. "+compactAmount(total):money(total)));
    ring.append(svg,center);host.append(ring,legend);
}
function drawRecent(rows){
    const host=$("recentTransactions");host.replaceChildren();
    if (!rows.length) return chartEmpty(host,"No transactions","Choose another month or add your first record.");
    for (const row of rows) {
        const item=nodeOf("button","recent-line "+row.type);
        const date=new Date(row.date+"T12:00:00").toLocaleDateString("en-GB",{day:"numeric",month:"short"});
        const symbol=nodeOf("span","symbol");
        symbol.append($(row.type==="income"?"toIncome":"toExpenses").querySelector("svg").cloneNode(true));
        const info=nodeOf("span","recent-main");
        info.append(nodeOf("b","",row.title),nodeOf("small","",row.category+" · "+date));
        item.append(symbol,info,nodeOf("span","method",row.payment_method||""),nodeOf("strong","",(row.type==="income"?"+ ":"− ")+money(row.amount)));
        item.title="Edit "+row.title;
        item.onclick=()=>openTransaction(row.type,row);
        host.append(item);
    }
}

// Running net change starting at zero on the first of the selected month.
function drawDailyCurve(m,host,hint){
    const net=monthMovement(transactions,m),end=net.length-1;
    const floor=Math.min(...net),peak=Math.max(...net),span=peak-floor||1;
    const y=v=>(12+100*(peak-v)/span).toFixed(2);
    const x=day=>(3+394*day/end).toFixed(2);
    const points=net.map((v,i)=>x(i)+","+y(v)).join(" ");
    const box=nodeOf("div","daily-curve");
    box.innerHTML='<svg viewBox="0 0 400 124" aria-hidden="true" preserveAspectRatio="none"><line x1="0" x2="400" y1="'+y(0)+'" y2="'+y(0)+'" stroke="var(--muted)" stroke-dasharray="4 4"/><polyline points="'+points+'" fill="none" stroke="var(--flow)" stroke-linejoin="round" stroke-width="2.8" vector-effect="non-scaling-stroke"/><line id="netGuide" y1="0" y2="124" stroke="var(--flow)" opacity=".42"/><circle id="netPoint" fill="var(--flow)" r="4"/></svg>';
    const slider=nodeOf("input");
    slider.type="range";slider.min=1;slider.max=end;
    slider.value=m===currentMonth()?Number(today().slice(-2)):end;
    slider.setAttribute("aria-label","Inspect daily net change");
    const detail=nodeOf("button","text-link");
    function refresh(){
        const i=Number(slider.value);
        hint.textContent=monthName(m,true)+" "+i+" · "+money(net[i]);
        slider.setAttribute("aria-valuetext",hint.textContent);
        const point=box.querySelector("#netPoint"),guide=box.querySelector("#netGuide");
        point.setAttribute("cx",x(i));point.setAttribute("cy",y(net[i]));
        guide.setAttribute("x1",x(i));guide.setAttribute("x2",x(i));
        detail.textContent="Day "+i+" transactions →";
        detail.onclick=()=>goLedger("transactions",m,"",{start:i,end:i});
    }
    slider.oninput=refresh;
    refresh();
    box.append(slider,detail);
    host.replaceChildren(box);
}
