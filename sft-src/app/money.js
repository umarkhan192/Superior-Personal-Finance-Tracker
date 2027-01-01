// PKR records have two decimal places. Convert before accumulating, including
// numeric strings from the API. Loan/rate projections retain full precision.
const pkrFormat = new Intl.NumberFormat("en-PK", { maximumFractionDigits: 2 });

function money(amount) {
    const number = Number(amount);
    if (!Number.isFinite(number)) return "—";
    return "Rs. " + pkrFormat.format(Math.abs(number) < 0.005 ? 0 : number);
}

function formAmount(raw) {
    const value = String(raw).trim();
    if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(value)) return NaN;
    const amount = Number(value);
    return amount <= 999999999999.99 ? amount : NaN;
}

function checkedPaisa(amount) {
    if (!Number.isSafeInteger(amount)) throw new RangeError("Total outside the supported PKR range.");
    return amount;
}

function toPaisa(raw) {
    const value = String(raw).trim();
    const parts = /^([+-]?)(\d+)(?:\.(\d+))?$/.exec(value);
    if (!parts || /[1-9]/.test((parts[3] || "").slice(2))) {
        throw new RangeError("Invalid PKR amount. Use up to two decimal places.");
    }
    const cents = Number((parts[3] || "").slice(0, 2).padEnd(2, "0"));
    const scaled = Number(parts[2]) * 100 + cents;
    return checkedPaisa(parts[1] === "-" ? -scaled : scaled);
}

function fromPaisa(value) {
    const result = checkedPaisa(value) / 100;
    if (Math.round(result * 100) !== value) throw new RangeError("Amount loses precision.");
    return result;
}

function addMoney(a, b) { return fromPaisa(toPaisa(a) + toPaisa(b)); }
function subtractMoney(a, b) { return fromPaisa(toPaisa(a) - toPaisa(b)); }

function sumMoney(rows, read) {
    let total = 0;
    for (const row of rows) total = checkedPaisa(total + toPaisa(read(row)));
    return fromPaisa(total);
}

function totals(rows) {
    let income = 0, expenses = 0;
    for (const row of rows) {
        if (row.type === "income") income = checkedPaisa(income + toPaisa(row.amount));
        else if (row.type === "expense") expenses = checkedPaisa(expenses + toPaisa(row.amount));
    }
    return {income: fromPaisa(income), expenses: fromPaisa(expenses), balance: fromPaisa(income - expenses)};
}

function expensesByCategory(rows) {
    const result = new Map();
    for (const row of rows) {
        if (row.type !== "expense") continue;
        result.set(row.category, addMoney(result.get(row.category) || 0, row.amount));
    }
    return result;
}

// Index both the overall and category totals once for all monthly budget views.
function indexSpending(rows) {
    const months = new Map();
    for (const row of rows) {
        if (row.type !== "expense") continue;
        const month = row.date.slice(0, 7);
        if (!months.has(month)) months.set(month, new Map());
        const amounts = months.get(month);
        const value = toPaisa(row.amount);
        for (const key of row.category === "Overall" ? ["Overall"] : ["Overall", row.category]) {
            amounts.set(key, checkedPaisa((amounts.get(key) || 0) + value));
        }
    }
    return months;
}

function budgetUsage(index, budget) {
    return fromPaisa(index.get(budget.month.slice(0, 7))?.get(budget.category) || 0);
}

const walletNames=["Cash","Bank","JazzCash","Easypaisa","Other"];
function walletName(method){
    const key=String(method??"").trim().toLowerCase();
    return walletNames.find(name=>name.toLowerCase()===key)||"Other";
}
function walletBook(rows,moves,day){
    const balances=Object.fromEntries(walletNames.map(n=>[n,0]));
    const ids=new Set();
    let total=0;
    for(const row of rows){
        if(row.date>day)continue;
        if(!["income","expense"].includes(row.type)||!row.date)throw Error("Invalid transaction");
        const key=walletName(row.payment_method);
        const delta=toPaisa(row.amount)*(row.type==="income"?1:-1);
        balances[key]=checkedPaisa(balances[key]+delta);
        total=checkedPaisa(total+delta);
    }
    for(const move of moves){
        const {source,destination,id}=move;
        const amount=toPaisa(move.amount);
        if(!id||ids.has(id)||amount<=0||source===destination||!walletNames.includes(source)||!walletNames.includes(destination))throw Error("Invalid transfer");
        ids.add(id);
        balances[source]=checkedPaisa(balances[source]-amount);
        balances[destination]=checkedPaisa(balances[destination]+amount);
    }
    for(const name of walletNames)balances[name]=fromPaisa(balances[name]);
    return {balances,total:fromPaisa(total)};
}
function previewMove(book,from,to,raw){
    if(from===to||!walletNames.includes(from)||!walletNames.includes(to))throw Error("Choose two different wallets.");
    const amount=formAmount(raw);
    if(!Number.isFinite(amount)||amount<=0)throw Error("Enter a positive amount with up to two decimal places.");
    if(amount>book.balances[from])throw Error("Not enough recorded funds in "+from+".");
    return {amount,out:subtractMoney(book.balances[from],amount),into:addMoney(book.balances[to],amount)};
}
