// Calendar math stays independent of the day of the month and timezone.
function monthStep(month, delta) {
    const [year, num] = month.split("-").map(Number);
    const index = year * 12 + num - 1 + delta;
    return String(Math.floor(index / 12)).padStart(4, "0") + "-" + String(index % 12 + 1).padStart(2, "0");
}
function periodDate(month) {
    return new Date(month + "-01T12:00:00");
}
function monthName(month, short = false) {
    return periodDate(month).toLocaleDateString("en-US", short ? {month:"short"} : {month:"long",year:"numeric"});
}
function monthDays(month) {
    const date = periodDate(month);
    date.setMonth(date.getMonth()+1,0);
    return date.getDate();
}
function cashBuckets(rows, month, span) {
    const weeks = span === "week";
    const count = weeks ? Math.ceil(monthDays(month) / 7) : span === "3" ? 3 : 6;
    const buckets = Array.from({length:count}, (_,i) => {
        const key = weeks ? month : monthStep(month, i + 1 - count);
        const start = weeks ? i * 7 + 1 : 1;
        const end = weeks ? Math.min(start + 6, monthDays(key)) : monthDays(key);
        return {month:key, start, end, income:0, expense:0, label:weeks ? start+"–"+end : monthName(key,true)};
    });
    const monthly = new Map(buckets.map(b=>[b.month,b]));
    for (const row of rows) {
        const key = row.date.slice(0,7);
        const bucket = weeks ? key === month && buckets[Math.floor((Number(row.date.slice(8,10))-1)/7)] : monthly.get(key);
        if (bucket && (row.type === "expense" || row.type === "income")) {
            bucket[row.type] = checkedPaisa(bucket[row.type] + toPaisa(row.amount));
        }
    }
    for (const b of buckets) {
        b.income = fromPaisa(b.income);
        b.expense = fromPaisa(b.expense);
    }
    return buckets;
}
function spendingSlices(rows) {
    const sorted = [...expensesByCategory(rows)].sort((a,b)=>b[1]-a[1]);
    const pieces = sorted.slice(0,sorted.length > 5 ? 4 : 5).map(([label,amount])=>({label,amount,group:false}));
    if (sorted.length > 5) pieces.push({label:"More categories",amount:sumMoney(sorted.slice(4), x=>x[1]),group:true});
    return pieces;
}
function graphCeiling(top) {
    if (!(top>0)) return 4;
    const step = Math.pow(10,Math.floor(Math.log10(top / 4)));
    return [1,1.5,2,2.5,3,4,5,6,8,10].find(n=>4*n*step>=top)*step*4;
}
function compactAmount(n) {
    return new Intl.NumberFormat("en-US",{notation:"compact",maximumFractionDigits:2,maximumSignificantDigits:3}).format(n);
}

function monthMovement(rows,month){
    const changes=Array(monthDays(month)+1).fill(0);
    for(const row of rows){
        if(row.date.slice(0,7)!==month)continue;
        const day=Number(row.date.slice(8,10));
        if(day>0 && day<changes.length)changes[day]=checkedPaisa(changes[day]+(row.type==="income"?1:-1)*toPaisa(row.amount));
    }
    let net=0;
    return changes.map(amount=>fromPaisa(net=checkedPaisa(net+amount)));
}

function reportPeriods(iso){
 const month=iso.slice(0,7),last=monthStep(month,-1);
 const start=new Date(iso+'T12:00:00Z');
 start.setUTCDate(start.getUTCDate()-6);
 return {week:[start.toISOString().slice(0,10),iso],month:[month+'-01',iso],last:[last+'-01',last+'-'+monthDays(last)],year:[iso.slice(0,4)+'-01-01',iso]};
}
function sortLedger(records,order){
 const direction=order==='old'?1:-1;
 return [...records].sort((a,b)=>{
    const amount=order==='high'?Number(b.amount)-Number(a.amount):order==='low'?Number(a.amount)-Number(b.amount):0;
    return amount||direction*String(a.date).localeCompare(String(b.date));
 });
}
