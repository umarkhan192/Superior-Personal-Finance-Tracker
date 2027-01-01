// Finder results are rebuilt from the active session only.
function updateIdentity(name){
    const title = currentUser ? name?.trim() || "My account" : "Guest";
    text("accountName",title);
    text("accountHint",window.SFT_DEMO ? "Sample data" : currentUser ? "View profile" : "Personal account");
    text("avatar",Array.from(title)[0].toLocaleUpperCase());
    $("authOpen").title=window.SFT_DEMO?"Reset demo":currentUser?"Log out":"Sign in";
    $("sampleTag").hidden=!window.SFT_DEMO;
    $("sampleTag").title="Sample data resets on reload";
    $("alerts").hidden=!currentUser;
    document.body.classList.toggle("signed-out",!currentUser);
}
on("alerts","click",()=>openPage("notifications"));
on("guestCalc","click",()=>openPage("calculator"));
on("getStarted","click",()=>$("authOpen").click());
on("railProfile","click",()=>{
    if(currentUser)openPage("profile");
    else $("authOpen").click();
});
function syncTransactionForm(){
    const type=$("transactionType").value;
    for (const b of document.querySelectorAll("[data-kind]")) b.setAttribute("aria-pressed",String(b.dataset.kind===type));
    const defaults=type==="expense"?["Food","Transport","Education","Bills","Shopping"]:["Salary","Allowance","Freelance","Gift"];
    const categories=[...new Set([...transactions.filter(t=>t.type===type).map(t=>t.category),...defaults])].slice(0,5);
    const host=$("suggestions");host.replaceChildren();
    for(const c of categories){
        const b=nodeOf("button","",c);
        b.type="button";b.title=c;
        b.onclick=()=>{$("category").value=c;$("category").focus()};
        host.append(b);
    }
}
for (const b of document.querySelectorAll("[data-kind]")) b.onclick=()=>{
    $("transactionType").value=b.dataset.kind;
    syncTransactionForm();
};
const searchPages=Array.from(document.querySelectorAll("#sidebar a[data-page]"),a=>({key:a.dataset.page,name:a.textContent.trim(),symbol:a.querySelector('svg')}));
function resetFinder(){
    $("findText").value="";
    $("findList").replaceChildren();
    text("findCount","");
}
function showFinder(){
    if(overlay && overlay!==sidebar)return;
    resetFinder();renderFinder();showModal("finder");
}
function renderFinder(){
    const q=value("findText").toLocaleLowerCase();
    const host=$("findList");
    host.replaceChildren();
    let count=0;
    const result=(name,description,handler,icon)=>{
        const button=nodeOf("button","find-result");
        if(icon)button.append(icon.cloneNode(true));
        button.append(nodeOf("b","",name),nodeOf("small","",description));
        button.onclick=()=>{closeModal("finder");handler()};
        host.append(button);
        count++;
    };
    if(currentUser){
        if(!q||"add expense".includes(q))result("Add expense","New",()=>openTransaction("expense"),$("toExpenses").querySelector("svg"));
        if(!q||"add income".includes(q))result("Add income","New",()=>openTransaction("income"),$("toIncome").querySelector("svg"));
    }
    if(!q||"assignment maker".includes(q)) result("Assignment Maker","New tab",()=>$("assignmentLink").click(),$("assignmentLink").querySelector("svg"));
    for(const item of searchPages.filter(p=>p.name.toLowerCase().includes(q)).slice(0,q?19:5)){
        result(item.name,"Page",()=>openPage(item.key),item.symbol);
    }
    if(q && currentUser){
        const matches=transactions.filter(t=>[t.title,t.category,t.date,String(t.amount)].some(v=>v.toLowerCase().includes(q)));
        for (const t of matches.slice(0,12)) {
            result(t.title,t.date+" · "+money(t.amount),()=>openTransaction(t.type,t),$(t.type==="income"?"toIncome":"toExpenses").querySelector("svg"));
        }
    }
    text("findCount",count?count+" results · ↑ ↓ to move, Enter to select":"No matches. Try a page, category or title.");
}
on("quickSearch","click",showFinder);
on("findClose","click",()=>closeModal("finder"));
on("findText","input",renderFinder);
document.addEventListener("keydown",event=>{
    if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==="k"&&(!overlay||overlay===sidebar)){
        event.preventDefault();showFinder();return;
    }
    if(overlay!==$("finder"))return;
    const rows=[...$("findList").children];
    if(!rows.length)return;
    if(event.key==="Enter"&&event.target===$("findText")){
        event.preventDefault();rows[0].click();
    } else if(event.key==="ArrowUp"||event.key==="ArrowDown"){
        event.preventDefault();
        const group=[$("findText"),...rows];
        const pos=group.indexOf(document.activeElement);
        group[(pos+group.length+(event.key==="ArrowDown"?1:-1))%group.length].focus();
    }
});
