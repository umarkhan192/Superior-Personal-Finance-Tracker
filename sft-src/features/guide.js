// Local answers use the same month and paisa arithmetic as the ledger.
let guideTopic = "summary";
function guideAnswer(topic, rows, previous, plan, month, caps) {
    const {income,expenses,balance} = totals(rows);
    const top = [...expensesByCategory(rows)].sort((a,b)=>b[1]-a[1])[0];
    const share = (part,total) => (100*part/total).toFixed(1).replace(/\.0$/,"")+"%";
    const net = balance<0 ? "Expenses exceeded income by "+money(-balance)+"."
        : income ? money(balance)+" left after expenses ("+share(balance,income)+" of income)."
        : "No income recorded.";
    const cat = top && expenses ? top[0]+" was the largest expense category at "+money(top[1])+" ("+share(top[1],expenses)+")." : "No expenses recorded.";
    const diff = subtractMoney(plan,expenses);
    const budget = plan ? diff<0 ? money(-diff)+" over the overall budget." : diff===0 ? "Overall budget fully used." : money(diff)+" left in the overall budget." : "No overall budget set.";
    if (topic==="budget") {
        const index=indexSpending(rows);
        const warnings=caps.filter(b=>b.category!=="Overall" && b.month.startsWith(month) && Number(b.amount)>0)
            .map(b=>[b.category,subtractMoney(budgetUsage(index,b),b.amount)])
            .filter(([,n])=>n>=0).sort((a,b)=>b[1]-a[1]);
        return budget+" "+warnings.map(([name,n])=>name+(n?" is over by "+money(n):" is at its limit")+".").join(" ");
    }
    if (!rows.length) return "No transactions recorded for "+monthName(month)+".";
    if (topic==="compare") {
        const label=monthName(monthStep(month,-1));
        if (!previous.length) return "No transactions in "+label+" to compare with.";
        const old=totals(previous).expenses;
        const change=subtractMoney(expenses,old);
        return "Recorded expenses for "+monthName(month)+" are "+money(expenses)+", "+(change ? money(Math.abs(change))+(change>0?" higher":" lower")+(old?" ("+share(Math.abs(change),old)+")":"") : "unchanged")+" compared with "+label+" ("+money(old)+").";
    }
    if (topic==="saving") return "Income "+money(income)+" minus expenses "+money(expenses)+". "+net+" This measures cash flow. Goal deposits are tracked separately.";
    if (topic==="scenario") {
        if (!top || !expenses) return "Record an expense first to try a scenario.";
        const cut=fromPaisa(Math.round(toPaisa(top[1])/10));
        return "With 10% less spent on "+top[0]+", expenses would fall by "+money(cut)+" and net balance would be "+money(addMoney(balance,cut))+". This example leaves your records unchanged.";
    }
    if (topic==="top") return "Total spending "+money(expenses)+". "+cat;
    if (topic==="summary") return net+" "+cat;
    if(topic==="unsupported") return "The example uses a fixed 10% cut in the largest category. Choose the 10% option to try it.";
    return "Try asking about spending, budget limits, savings, or the previous month.";
}
function renderGuide() {
    const month=activeMonth();
    const rows=transactions.filter(t=>t.date.startsWith(month));
    const plan=Number(budgets.find(b=>b.category==="Overall"&&b.month.startsWith(month))?.amount||0);
    const spent=totals(rows).expenses;
    const pct=plan?spent/plan*100:0;
    const locked=masked||!currentUser;
    $("guideMeter").hidden=locked||!plan;
    $("guideMeter").classList.toggle("excess",spent>plan);
    $("guideBar").style.width=locked?"0%":Math.min(100,pct)+"%";
    text("guidePct",locked?"":pct.toFixed(1)+"% used");
    text("guideLabel",monthName(month));
    text("guideReply",locked?"Show your balance to view the monthly breakdown.":guideAnswer(guideTopic,rows,
        guideTopic==="compare"?transactions.filter(t=>t.date.startsWith(monthStep(month,-1))):[],plan,month,budgets));
    $("guideToggle").disabled=locked;
    if(locked) {guideOpen(false);$("guideInput").value="";guideTopic="summary";}
    document.querySelectorAll("[data-guide]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.guide===guideTopic)));
}
function guideOpen(show) {
    $("guideTools").hidden=!show;
    $("guideToggle").setAttribute("aria-expanded",String(show));
    text("guideToggle",show?"Close ×":"Ask Finance  ↗");
}
on("guideToggle","click",()=>{
    const show=$("guideTools").hidden;
    guideOpen(show);
    if(!show){guideTopic="summary";$("guideInput").value="";renderGuide();}
});
on("guideTools","click",e=>{
    const btn=e.target.closest("[data-guide]");
    if(btn){guideTopic=btn.dataset.guide;$("guideInput").value="";renderGuide();}
});
on("guideTools","submit",e=>{
    e.preventDefault();
    const q=$("guideInput").value.trim().toLowerCase();
    guideTopic=/\d+\s*%/.test(q) && !/\b10\s*%/.test(q) ? "unsupported" : /what if|10\s*%|reduce|kam kar|kam kr/.test(q)?"scenario":
        /compare|previous|last month|pichl|difference|farq|پچھل/.test(q)?"compare":
        /budget|limit|بجٹ/.test(q)?"budget":
        /sav|bach|balance|left|income|بچت/.test(q)?"saving":
        /top|largest|most|kharch|spen|expense|zyada|خرچ/.test(q)?"top":
        /summary|overview|halat/.test(q)?"summary":"unknown";
    renderGuide();$("guideInput").value="";
});
