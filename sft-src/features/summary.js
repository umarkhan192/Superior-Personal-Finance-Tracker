// All of the date-dependent dashboard widgets share the same selection.
let period = "";
let weekFilter = null;
let masked = false;
const activeMonth = () => period || currentMonth();
const nodeOf = (tag,cls,label) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (label != null) el.textContent = label;
    return el;
};
function choosePeriod(m) {
    period = m === currentMonth() ? "" : m;
    renderDashboard();
}
function updatePeriodPicker(m) {
    const now=currentMonth();
    const months=new Set([m,now]);
    for(let i=1;i<=12;i++)months.add(monthStep(now,-i));
    for (const row of transactions) months.add(row.date.slice(0,7));
    for (const plan of budgets) months.add(plan.month.slice(0,7));
    const choices=[...months].filter(s=>/^\d{4}-(0[1-9]|1[012])$/.test(s)).sort().reverse();
    const picker=$("periodSelect");
    if (picker.dataset.months !== choices.join()) {
        picker.dataset.months=choices.join();
        picker.replaceChildren(...choices.map(key=>new Option(monthName(key),key)));
    }
    picker.value=m;
    $("prevPeriod").disabled=m<="0002-01";
    $("nextPeriod").disabled=m>=choices[0];
    $("thisPeriod").hidden=m===now;
    text("monthCaption",monthName(m));
    $("todayInsights").hidden=m!==now;
}
function goLedger(prefix="transactions",m=activeMonth(),category="",week=null,search="") {
    if (prefix === "transactions") {weekFilter = week;setLedgerKind("");}
    $(prefix+"Month").value=m;
    $(prefix+"Order").value="";
    $(prefix+"Search").value=search;
    $(prefix+"Category").value=category;
    renderFiltered(prefix,prefix==="income"?"income":prefix==="expenses"?"expense":null);
    openPage(prefix);
}
function displayWeekFilter(){
    const badge=$("weekFilter");
    badge.hidden=!weekFilter;
    badge.textContent=weekFilter?(weekFilter.start===weekFilter.end?"Day "+weekFilter.start:"Days "+weekFilter.start+"–"+weekFilter.end)+"   ×":"";
}
on("weekFilter","click",()=>{weekFilter=null;renderFiltered("transactions")});
on("prevPeriod","click",()=>choosePeriod(monthStep(activeMonth(),-1)));
on("nextPeriod","click",()=>choosePeriod(monthStep(activeMonth(),1)));
on("periodSelect","change",e=>choosePeriod(e.target.value));
on("thisPeriod","click",()=>choosePeriod(currentMonth()));
on("mask","click",()=>{masked=!masked;renderSummary();renderFiltered("transactions")});
on("flowSpan","change",()=>drawCashflow(activeMonth()));
for (const id of ["periodRows","viewRows"]) on(id,"click",()=>goLedger());
on("toIncome","click",()=>goLedger("income"));
for (const id of ["toExpenses","categoryAll"]) on(id,"click",()=>goLedger("expenses"));
on("setBudget","click",()=>{
    if (!requireLogin()) return;
    const month=activeMonth();
    const plan=budgets.find(b=>b.category==="Overall" && b.month.startsWith(month));
    openPage("budgets");
    $("budgetMonth").value=month;
    $("budgetCategory").value="Overall";
    $("budgetLimit").value=plan?.amount||"";
    const panel=$("budgetLimit").closest("details");
    if(panel)panel.open=true;
    $("budgetLimit").focus();
});
function renderSummary() {
    const m=activeMonth();
    updatePeriodPicker(m);
    renderGuide();
    $("guestHome").hidden=!!currentUser;
    $("homeBody").hidden=!currentUser;
    $("getStarted").hidden=!db;
    $("activityAction").classList.toggle("primary-demo",!db);
    const rows=transactions.filter(r=>r.date.startsWith(m));
    const summary=totals(rows);
    const limit=Number(budgets.find(b=>b.category==="Overall" && b.month.startsWith(m))?.amount||0);
    const used=limit ? summary.expenses/limit*100 : 0;
    const remaining=subtractMoney(limit,summary.expenses);
    text("netBalance",masked?"••••••":money(summary.balance));
    $("mask").setAttribute("aria-pressed",String(masked));
    $("mask").setAttribute("aria-label",$("mask").title=masked?"Show balance":"Hide balance");
    text("activityCaption",rows.length===1?"1 transaction":rows.length+" transactions");
    text("totalIncome",money(summary.income));
    text("totalExpenses",money(summary.expenses));
    text("budgetAmount",limit ? money(limit) : "—");
    text("budgetPercentage",limit ? used.toFixed(1)+"% used":"No budget for this month");
    text("remainingBalance",limit ? money(Math.abs(remaining)) : "Not set");
    text("remainingCaption",limit ? remaining < 0 ? "over budget":"remaining":"");
    $("budgetProgress").style.width=Math.min(100,Math.max(0,used))+"%";
    document.querySelector(".budget-box").classList.toggle("over-limit",!!limit&&remaining<0);
    drawCashflow(m);
    drawDistribution(rows,summary.expenses);
    drawRecent(rows.slice().sort((a,b)=>b.date.localeCompare(a.date)).slice(0,5));
    const history=cashBuckets(transactions,m,"6");
    drawTrend("Income",history.map(b=>b.income));
    drawTrend("Expenses",history.map(b=>b.expense));
}
