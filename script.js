/* SUPERIOR Finance V9 · Phase 10. Generated from sft-src. Run node sft-src/build.mjs after source edits. */
(() => {
"use strict";

/* --- app/money.js --- */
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

/* --- app/calculations.js --- */
function calculateFinanceProjection(
    type, principal, rate, months
) {
    if (
        !Number.isFinite(principal) ||
        principal <= 0 ||
        !Number.isFinite(rate) ||
        rate < 0 ||
        !Number.isInteger(months) ||
        months < 1 ||
        months > 1200
    ) {
        throw new Error("Enter valid calculation values.");
    }

    const r = rate / 1200;
    const growth = months * Math.log1p(r);
    let result;

    if (type === "savings") {
        const contributed = principal * months;

        const total = r === 0
            ? contributed
            : principal * (Math.expm1(growth) / r);

        result = {
            "Total contributions": contributed,
            "Estimated future savings": total,
            "Estimated growth": Math.max(0, total - contributed)
        };
    }

    else if (type === "loan") {
        const payment = r === 0
            ? principal / months
            : principal * (r / -Math.expm1(-growth));

        const total = payment * months;

        result = {
            "Monthly installment": payment,
            "Total repayment": total,
            "Estimated interest": Math.max(0, total - principal)
        };
    }

    else if (type === "compound") {
        const total = principal * Math.exp(growth);

        result = {
            "Initial amount": principal,
            "Estimated future value": total,
            "Estimated growth": Math.max(0, total - principal)
        };
    }

    else {
        throw new Error("Select a valid calculation.");
    }

    if (
        Object.values(result).some(
            amount => !Number.isFinite(amount)
        )
    ) {
        throw new Error(
            "Result is too large. Reduce your input values."
        );
    }

    return result;
}

function csvCell(input) {
    let content = String(input ?? "");

    // Prevent spreadsheet formula injection.
    if (/^[\s]*[=+\-@]/.test(content) ||
        /^[\t\r\n]/.test(content)) {
        content = "'" + content;
    }

    return '"' + content.replace(/"/g, '""') + '"';
}

function getDailyLimit(rows, limits, date) {
    const month = date.slice(0, 7);
    const [y, m, d] = date.split("-").map(Number);

    const days =
        new Date(y, m, 0).getDate() - d + 1;

    const saved = limits.find(b =>
        b.category === "Overall" &&
        String(b.month).slice(0, 7) === month
    );

    const budget = Math.round(
        Number(saved?.amount || 0) * 100
    );

    if (
        !Number.isSafeInteger(budget) ||
        budget <= 0
    ) return null;

    const expenses = rows
        .filter(r =>
            r.type === "expense" &&
            String(r.date).slice(0, 7) === month
        )
        .reduce((sum, r) =>
            sum + Math.max(
                0,
                Math.round(Number(r.amount) * 100) || 0
            ),
            0
        );

    if (!Number.isSafeInteger(expenses)) return null;

    const remaining = budget - expenses;

    return {
        budget: budget / 100,
        expenses: expenses / 100,
        remaining: remaining / 100,
        days,
        daily:
            Math.floor(
                Math.max(remaining, 0) / days
            ) / 100
    };
}
function healthInsights(rows, limits, date) {

    const [year, month, day] = date.split("-").map(Number);

    const previousLast = new Date(year, month - 1, 0);

    const previousMonth =
        String(previousLast.getFullYear()).padStart(4, "0") +
        "-" +
        String(previousLast.getMonth() + 1).padStart(2, "0");

    const monthKey = date.slice(0, 7);

    const matchedDays = Math.min(
        day,
        previousLast.getDate()
    );

    const matchedEnd = String(matchedDays).padStart(2, "0");

    const currentEnd = monthKey + "-" + matchedEnd;
    const previousEnd = previousMonth + "-" + matchedEnd;

    const amount = row => {

        const number = Number(row.amount);

        if (!Number.isFinite(number) || number <= 0) {
            return 0;
        }

        const cents = Math.round(number * 100);

        return Number.isSafeInteger(cents) ? cents : 0;

    };

    const within = (row, month, end) =>
        String(row.date).slice(0, 7) === month &&
        String(row.date) <= end;

    const current = rows.filter(row =>
        within(row, monthKey, date)
    );

    const sum = (list, type) => list
        .filter(row => row.type === type)
        .reduce((total, row) => total + amount(row), 0);

    const income = sum(current, "income");

    const expenses = sum(current, "expense");

    const matchedCurrent = sum(
        current.filter(row =>
            within(row, monthKey, currentEnd)
        ),
        "expense"
    );

    const previous = sum(
        rows.filter(row =>
            within(row, previousMonth, previousEnd)
        ),
        "expense"
    );

    const budget = amount(
        limits.find(row =>
            row.category === "Overall" &&
            String(row.month).slice(0, 7) === monthKey
        ) || {}
    );

    const categories = new Map();

    for (const row of current.filter(
        row => row.type === "expense"
    )) {

        const name = String(
            row.category || "Uncategorized"
        );

        categories.set(
            name,
            (categories.get(name) || 0) + amount(row)
        );

    }

    const top = [...categories]
        .sort((a, b) => b[1] - a[1])[0] || null;

    if (
        ![income, expenses, income - expenses,
            matchedCurrent, previous, budget]
            .every(Number.isSafeInteger)
    ) {
        throw Error("Totals exceed supported range.");
    }

    return {

        income,
        expenses,
        balance: income - expenses,
        budget,
        top,
        matchedCurrent,
        previous,
        matchedDays,

        savingsRate: income > 0
            ? (income - expenses) / income * 100
            : null,

        budgetRate: budget > 0
            ? expenses / budget * 100
            : null,

        change: previous > 0
            ? (matchedCurrent - previous) / previous * 100
            : null,

        count: current.length
    };

}
function buildForecast(
    tx, bills, recurring, dayKey, options
) {

    const DAY = 86400000;

    const day = key => {

        const s = String(key || "").slice(0, 10);

        if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) {
            return NaN;
        }

        const ms = Date.parse(s + "T00:00:00Z");

        return Number.isFinite(ms) &&
            new Date(ms).toISOString().slice(0, 10) === s
                ? ms / DAY
                : NaN;
    };

    const key = n =>
        new Date(n * DAY).toISOString().slice(0, 10);

    const anchor = day(dayKey);
    const start = anchor + 1;
    const horizon = options.days ?? 30;
    if (![7,30,90].includes(horizon) || !Number.isFinite(anchor)) throw Error("Invalid forecast period.");
    const end = anchor + horizon;

    const flows = Array.from(
        { length: horizon },
        () => ({ income: 0, expense: 0, entries: [] })
    );

    let opening = 0;
    let overdueRecurring = 0;
    let eventCount = 0;

    function cents(n) {
        const amount=toPaisa(n);
        if(amount<=0) throw Error("Review non-positive amounts.");
        return amount;
    }

    function add(date, type, amount, source, title) {
        if (date < start || date > end) return;
        const flow=flows[date-start];
        flow[type]=checkedPaisa(flow[type]+amount);
        flow.entries.push({type,source,title:String(title || source),amount:fromPaisa(amount)});
        eventCount++;
    }

    tx.forEach(t => {

        const date = day(t.date);
        const amount = cents(t.amount);

        if (
            !Number.isFinite(date) ||
            amount === null ||
            !["income", "expense"].includes(t.type)
        ) return;

        if (date <= anchor) {

            opening = checkedPaisa(opening + (t.type === "income" ? amount : -amount));

        } else {

            add(date,t.type,amount,"Ledger",t.title);
        }
    });

    if (options.bills) {

        bills.forEach(b => {

            const date = day(b.due_date);
            if(b.status!=="pending") return;
            const amount = cents(b.amount);

            if (
                b.status !== "pending" ||
                !Number.isFinite(date) ||
                amount === null
            ) return;

            add(
                Math.max(start, date),
                "expense",
                amount, date < start ? "Bill due by today" : "Bill", b.title
            );
        });
    }

    if (options.recurring) {

        recurring.forEach(r => {

            const first = day(r.next_date);
            if(!r.active) return;
            const amount = cents(r.amount);

            if (
                !r.active ||
                !Number.isFinite(first) ||
                amount === null ||
                !["income", "expense"].includes(r.type)
            ) return;

            if (first < start) {
                overdueRecurring++;
                return;
            }

            const origin = new Date(first * DAY);

            const next = i => {

                if (r.frequency === "daily") {
                    return first + i;
                }

                if (r.frequency === "weekly") {
                    return first + i * 7;
                }

                const months =
                    r.frequency === "monthly"
                        ? i
                        : r.frequency === "yearly"
                            ? i * 12
                            : NaN;

                if (!Number.isFinite(months)) {
                    return i === 0 ? first : Infinity;
                }

                const target = new Date(Date.UTC(
                    origin.getUTCFullYear(),
                    origin.getUTCMonth() + months,
                    1
                ));

                const last = new Date(Date.UTC(
                    target.getUTCFullYear(),
                    target.getUTCMonth() + 1,
                    0
                )).getUTCDate();

                target.setUTCDate(
                    Math.min(origin.getUTCDate(), last)
                );

                return target.getTime() / DAY;
            };

            for (let i = 0; i < horizon; i++) {

                const date = next(i);

                if (date > end) break;

                add(date,r.type,amount,"Recurring",r.title);
            }
        });
    }

    let balance = opening;
    let lowest = opening;
    let income = 0;
    let expense = 0;

    const points = [{
        label: "Start",
        balance: fromPaisa(opening)
    }];

    flows.forEach((f, i) => {

        income += f.income;
        expense += f.expense;

        balance += f.income - f.expense;

        lowest = Math.min(lowest, balance);

        if (
            ![income, expense, balance, lowest]
                .every(Number.isSafeInteger)
        ) {
            throw new Error("Forecast amounts are too large.");
        }

        points.push({
            label: key(start + i),
            entries:f.entries, balance:fromPaisa(balance)
        });
    });

    return {
        opening: fromPaisa(opening),
        ending: fromPaisa(balance),
        lowest: fromPaisa(lowest),
        income: fromPaisa(income),
        expense: fromPaisa(expense),
        points,
        overdueRecurring,
        eventCount
    };
}

function parseCSV(input) {

    input = input.replace(/^\uFEFF/, "");

    const rows = [];

    let row = [];
    let field = "";
    let state = 0;

    const endField = () => {
        row.push(field);
        field = "";
        state = 0;
    };

    const endRow = () => {

        endField();

        if (row.some(v => v.trim())) {
            rows.push(row);
        }

        row = [];

        if (rows.length > 251) {
            throw Error("Maximum 250 records per import.");
        }
    };

    for (let i = 0; i < input.length; i++) {

        const ch = input[i];

        if (state === 1) {

            if (ch === '"') {

                if (input[i + 1] === '"') {

                    field += '"';
                    i++;

                } else {

                    state = 2;

                }

            } else {

                field += ch;

            }

        } else if (ch === ",") {

            endField();

        } else if (ch === "\r" || ch === "\n") {

            if (ch === "\r" && input[i + 1] === "\n") {
                i++;
            }

            endRow();

        } else if (state === 2) {

            throw Error("Unexpected text after quoted field.");

        } else if (ch === '"') {

            if (field.length) {
                throw Error("Invalid quote in CSV.");
            }

            state = 1;

        } else {

            field += ch;

        }

    }

    if (state === 1) {

        throw Error("Unclosed quotation in CSV.");

    }

    if (field.length || row.length || state === 2) {

        endRow();

    }

    return rows;

}

const headerKey = h =>
    h.trim().toLowerCase().replace(/\s+/g, " ");

function readRows(input) {

    const [headers, ...rows] = parseCSV(input);

    if (!headers || !rows.length) {

        throw Error("CSV has no records.");

    }

    const aliases = {
        "amount (pkr)": "amount",
        "payment method": "payment_method"
    };

    const keys = headers.map(h =>
        aliases[headerKey(h)] || headerKey(h)
    );

    const required = [
        "date",
        "title",
        "type",
        "category",
        "amount",
        "payment_method",
        "notes"
    ];

    if (
        new Set(keys).size !== keys.length ||
        !required.every(k => keys.includes(k))
    ) {

        throw Error(
            "Use the supplied template or exported finance report."
        );

    }

    return rows.map((cols, i) => {

        const line = i + 2;

        if (cols.length !== keys.length) {
            return { line, error: "Incorrect column count" };
        }

        const o = Object.fromEntries(
            keys.map((key, j) => [
                key, cols[j].trim()
            ])
        );

        const type = o.type.toLowerCase();
        const date = o.date;
        const amount = Number(o.amount);

        const validDate =
            /^\d{4}-\d{2}-\d{2}$/.test(date) &&
            Number.isFinite(Date.parse(date + "T00:00:00Z")) &&
            new Date(date + "T00:00:00Z")
                .toISOString().slice(0, 10) === date &&
            !date.startsWith("0000");

        const payment = [
            "Cash",
            "Bank",
            "JazzCash",
            "Easypaisa",
            "Other"
        ].find(p =>
            p.toLowerCase() === o.payment_method.toLowerCase()
        );

        if (!validDate) {

            return {
                line,
                error: "Use a real YYYY-MM-DD date"
            };

        }

        if (!["income", "expense"].includes(type)) {

            return {
                line,
                error: "Invalid transaction type"
            };

        }

        if (
            !/^\d+(\.\d{1,2})?$/.test(o.amount) ||
            amount <= 0 ||
            amount > 999999999999.99
        ) {

            return {
                line,
                error: "Invalid positive PKR amount"
            };

        }

        if (
            !o.title ||
            o.title.length > 120 ||
            !o.category ||
            o.category.length > 80 ||
            o.notes.length > 1000 ||
            !payment
        ) {

            return {
                line,
                error: "Invalid title, category, payment or notes"
            };

        }

        return {

            line,

            record: {
                date,
                title: o.title,
                type,
                category: o.category,
                amount,
                payment_method: payment,
                notes: o.notes
            }

        };

    });

}

const normal = v =>
    String(v ?? "").trim().toLowerCase();

const signature = r => JSON.stringify([
    r.date,
    normal(r.title),
    normal(r.type),
    normal(r.category),
    Math.round(Number(r.amount) * 100),
    normal(r.payment_method),
    normal(r.notes)
]);

function classify(parsed, existing) {

    const seen = new Set(existing.map(signature));

    return parsed.map(item => {

        if (item.error) {

            return { ...item, status: "Invalid" };

        }

        const key = signature(item.record);

        if (seen.has(key)) {

            return { ...item, status: "Duplicate" };

        }

        seen.add(key);

        return { ...item, status: "Ready" };

    });

}

// Evaluate each day's closing balance. A late deposit cannot cover an earlier gap.
function spendingPlan(base, reserve, purchase, daily) {
    const [floor,once,rate]=[reserve,purchase,daily].map(toPaisa);
    if(Math.min(floor,once,rate)<0)throw Error("Use positive amounts or zero.");
    let limit=Infinity;
    const points=base.points.map((point,i)=>{
        if(!i)return {...point};
        const beforeDaily=checkedPaisa(toPaisa(point.balance)-once);
        limit=Math.min(limit,Math.floor(checkedPaisa(beforeDaily-floor)/i));
        return {...point,balance:fromPaisa(checkedPaisa(beforeDaily-checkedPaisa(rate*i)))};
    });
    const low=points.slice(1).reduce((a,b)=>a.balance<=b.balance?a:b);
    const first=points.slice(1).find(p=>toPaisa(p.balance)<floor);
    return {points,low,first,limit:limit<0?null:fromPaisa(limit),ending:points.at(-1).balance,
        extra:fromPaisa(checkedPaisa(once+rate*(points.length-1)))};
}

/* --- app/runtime.js --- */
const $ = id => document.getElementById(id);
const config = window.SUPABASE_CONFIG;

const db = window.SFT_DEMO ? window.SFT_SAMPLE : connectClient();
function connectClient() {
    if (typeof window.supabase?.createClient !== "function" ||
        !config?.url || !config?.publishableKey) return null;
    try {
        return window.supabase.createClient(config.url, config.publishableKey);
    } catch {
        return null;
    }
}

let currentUser = null;
let transactions = [];
let budgets = [];
let editingId = null;
let authMode = "login";
let sessionVersion = 0;

const charts = {};

// UTILITIES

function text(id, content) {
    if ($(id)) $(id).textContent = content;
}

function value(id) {
    return $(id)?.value.trim() || "";
}

function on(id, event, handler) {
    if (event !== "submit") return $(id)?.addEventListener(event, handler);
    // Suppress repeated submits only while the current operation is pending.
    let pending;
    $(id)?.addEventListener("submit", async e => {
        e.preventDefault();
        const version = sessionVersion;
        if (pending === version) return;
        pending = version;
        try { await handler(e); }
        finally { if (pending === version) pending = undefined; }
    });
}

function today() {
    const d = new Date();

    return [
        d.getFullYear(),
        String(d.getMonth() + 1).padStart(2, "0"),
        String(d.getDate()).padStart(2, "0")
    ].join("-");
}

function currentMonth() {
    return today().slice(0, 7);
}

function notify(message) {
    text("appMessage", message);
}

function requireLogin() {
    if (!db) { notify("Sign-in is unavailable. Open Live Demo to try sample data."); return false; }
    if (!currentUser) {
        showModal("authModal");
        notify("Please login first.");
        return false;
    }

    return true;
}

// DARK MODE

function applyTheme(theme) {
    document.body.classList.toggle(
        "dark-mode",
        theme === "dark"
    );

    try { if (!window.SFT_DEMO) localStorage.setItem("theme", theme); } catch { /* Storage can be disabled. */ }

    $("themeToggle").title = theme === "dark" ? "Use light mode" : "Use dark mode";
}

function readTheme() {
    try { if(window.SFT_DEMO)return "light"; return localStorage.getItem("theme") || "light"; } catch { return "light"; }
}
applyTheme(readTheme());

on("themeToggle", "click", () => {
    applyTheme(
        document.body.classList.contains("dark-mode")
            ? "light"
            : "dark"
    );
});

/* --- app/query.js --- */
// DATABASE LOADING


// Keyset pagination. Stop before publishing rows from an earlier session.

async function fetchFinanceRows(
    table,
    userId,
    sortColumn = null,
    ascending = true
) {
    const version = sessionVersion;
    const records = [];
    let cursor = null;

    try {
        while (true) {
            if (
                version !== sessionVersion ||
                currentUser?.id !== userId
            ) {
                return { data: [], error: null };
            }

            let query = db.from(table)
                .select("*")
                .eq("user_id", userId)
                .order("id", { ascending: true })
                .limit(500);

            if (cursor !== null) {
                query = query.gt("id", cursor);
            }

            const { data, error } = await query;

            if (error) throw error;

            if (!Array.isArray(data)) {
                throw new Error("Invalid database response.");
            }

            if (
                version !== sessionVersion ||
                currentUser?.id !== userId
            ) {
                return { data: [], error: null };
            }

            if (data.length === 0) break;
            if (data.some(row => row.user_id !== userId)) {
                throw new Error("Unexpected record owner. Please sign in again.");
            }

            const next = data[data.length - 1].id;

            if (
                (!(typeof next === "string" && next.length) && !Number.isSafeInteger(next)) ||
                (cursor !== null && (typeof next !== typeof cursor || next <= cursor))
            ) {
                throw new Error("Database pagination failed.");
            }

            records.push(...data);
            cursor = next;
        }

        if (sortColumn) {
            records.sort((a, b) => {
                const left = a[sortColumn];
                const right = b[sortColumn];

                if (left === right) return 0;
                if (left == null) return 1;
                if (right == null) return -1;

                const cmp = left < right ? -1 : 1;

                return ascending ? cmp : -cmp;
            });
        }

        return { data: records, error: null };

    } catch (error) {
        return { data: null, error };
    }
}

/* --- features/auth.js --- */
// AUTHENTICATION

let v5OtpEmail = "";
let v5AuthBusy = false;
let v5OtpResendAt = 0;

function v5SetFormVisible(id, visible) {
    const element = $(id);

    if (!element) return;

    element.hidden = !visible;
    element.style.display = visible ? "" : "none";
}

function v5SetAuthBusy(busy) {
    v5AuthBusy = busy;

    document.querySelectorAll(
        "#authModal button, #authForm input, #authOtpCode, #resetEmail"
    ).forEach(element => {
        element.disabled = busy;
    });
    $("authModal").setAttribute("aria-busy",String(busy));
    refreshCountdown();
    if(!busy && !$("authOtpForm").hidden) $("authOtpCode").focus();

}

let codeTimer;
function refreshCountdown(){
    clearTimeout(codeTimer);
    if($("authOtpForm").hidden)return;
    const seconds=Math.max(0,Math.ceil((v5OtpResendAt-Date.now())/1000));
    $("authResendOtp").disabled=v5AuthBusy || seconds>0;
    text("authResendOtp",seconds?"Resend in "+seconds+"s":"Resend code");
    if(seconds)codeTimer=setTimeout(refreshCountdown,1000);
}
function authFeedback(error){
    const code=error?.code;
    if(code==="invalid_credentials")return "Email or password incorrect. Try again or reset your password.";
    if(code==="otp_expired")return "That code is invalid or expired. Request another code.";
    if(code==="weak_password")return "Try a longer password with letters, numbers and symbols.";
    if(/rate_limit/.test(code||""))return "Too many attempts. Wait a moment before trying again.";
    if(/fetch|network|offline/i.test(error?.message||""))return "Check your connection and try again.";
    return "Could not complete this request. Check your details and try again.";
}
function checkMatches(){
    const confirm=$("authConfirmPassword");
    const matches=confirm.value===$("authPassword").value;
    text("matchHint",confirm.value?(matches?"Passwords match":"Passwords do not match"):"");
    $("matchHint").dataset.match=String(matches);
}
function v5UpdatePasswordStrength() {
    checkMatches();
    const password = $("authPassword").value;

    let score = 0;

    if (password.length >= 8) score++;
    if (password.length >= 12) score++;
    if (/[A-Za-z]/.test(password) && /[0-9]/.test(password)) score++;
    if (/[^A-Za-z0-9]/.test(password)) score++;

    $("authStrengthMeter").value =
        password.length >= 8 ? score : 0;

    text(
        "authStrengthText",
        password.length < 8
            ? "Use at least 8 characters."
            : score >= 3
                ? "Better password length and variety."
                : "Try a longer password with numbers and symbols."
    );
}

function v5SyncSignupUi(mode) {
    const signup = mode === "signup";
    const otp = mode === "otp";

    text(
        "authHeading",
        otp ? "Verify your email"
            : signup ? "Create your account"
            : "Welcome back"
    );

    const subtitle = document.querySelector(
        "#authModal .auth-subtitle"
    );

    if (subtitle) {
        subtitle.textContent = otp
            ? "Follow the link in your email or enter the six-digit code if provided."
            : signup
                ? "Keep your budgets and transactions in one place."
                : "Sign in to see your balances and recent activity.";
    }

    $("authNameRow").hidden = !signup;
    $("authConfirmRow").hidden = !signup;
    $("authPasswordGuide").hidden = !signup;

    $("authFullName").required = signup;
    $("authConfirmPassword").required = signup;
    $("authPassword").minLength = signup ? 8 : 6;

    const forgot = document.querySelector(
        '#authModal [data-action="reset-password"]'
    );

    if (forgot) forgot.hidden = signup || otp;

    const tabs = document.querySelector("#authModal .auth-tabs");

    if (tabs) tabs.hidden = otp;

    $("authPassword").placeholder = signup
        ? "Create a password"
        : "Enter your password";

    if (!signup) {
        $("authFullName").value = "";
    }

    $("authConfirmPassword").value = "";

    for (const [inputId, buttonId] of [
        ["authPassword", "toggleAuthPassword"],
        ["authConfirmPassword", "toggleConfirmPassword"]
    ]) {
        $(inputId).type = "password";
        $(buttonId).textContent = "Show";
        $(buttonId).setAttribute("aria-label","Show "+(inputId==="authPassword"?"password":"confirmation password"));
        $(buttonId).setAttribute("aria-pressed", "false");
    }

    v5UpdatePasswordStrength();
}

function v5TogglePassword(inputId, buttonId) {
    const input = $(inputId);
    const button = $(buttonId);

    const show = input.type === "password";

    input.type = show ? "text" : "password";
    button.textContent = show ? "Hide" : "Show";
    button.setAttribute("aria-pressed", String(show));
    button.setAttribute(
        "aria-label",
        (show ? "Hide " : "Show ") + (inputId==="authConfirmPassword"||inputId==="repeatPassword"?"confirmation password":"password")
    );
}

on("toggleAuthPassword", "click", () => {
    v5TogglePassword("authPassword", "toggleAuthPassword");
});

on("toggleConfirmPassword", "click", () => {
    v5TogglePassword(
        "authConfirmPassword",
        "toggleConfirmPassword"
    );
});

on("authPassword", "input", v5UpdatePasswordStrength);

on("authConfirmPassword","input",checkMatches);
for(const id of ["newPassword","repeatPassword"])on("toggle"+id,"click",()=>v5TogglePassword(id,"toggle"+id));
on("authOtpCode","paste",event=>{
    const code=event.clipboardData?.getData("text").replace(/[ -]/g,"").trim();
    if(/^[0-9]{6}$/.test(code)){event.preventDefault();$("authOtpCode").value=code;}
});
v5SyncSignupUi("login");

function setAuthMode(mode) {
    authMode = mode;
    clearTimeout(codeTimer);
    $("resetRequest").hidden=true;
    $("resetRequest").reset();
    $("sendReset").textContent="Send reset link";
    $("loginTab").setAttribute("aria-pressed",String(mode==="login"));
    $("signupTab").setAttribute("aria-pressed",String(mode==="signup"));
    $("authModal").querySelector(".auth-card").scrollTop=0;
    clearFieldErrors();

    v5OtpEmail = "";

    v5SetFormVisible("authForm", true);
    v5SetFormVisible("authOtpForm", false);

    $("loginTab")?.classList.toggle(
        "active", mode === "login"
    );

    $("signupTab")?.classList.toggle(
        "active", mode === "signup"
    );

    const button = document.querySelector(
        "#authForm .auth-submit"
    );

    if (button) {
        button.textContent =
            mode === "login" ? "Sign in" : "Create account";
    }

    $("authPassword").value = "";

    $("authPassword").autocomplete =
        mode === "login"
            ? "current-password"
            : "new-password";

    $("authOtpForm").reset();
    v5SyncSignupUi(mode);

    text("authMessage", "");
}

function v5OpenOtp(email, message) {
    v5OtpEmail = email;

    $("authOtpForm").reset();
    $("authOtpEmail").value = email;
    $("authPassword").value = "";

    v5SetFormVisible("authForm", false);
    v5SetFormVisible("authOtpForm", true);
    v5SyncSignupUi("otp");
    refreshCountdown();

    text("authMessage", message);
}

function v5FinishAuth() {
    $("authForm").reset();
    setAuthMode("login");
    closeModal("authModal");
}

on("loginTab", "click", () => {
    if (!v5AuthBusy && authMode!=="login") {setAuthMode("login");$("authEmail").focus();}
});

on("signupTab", "click", () => {
    if (!v5AuthBusy && authMode!=="signup") {setAuthMode("signup");$("authFullName").focus();}
});

$("createAccount").hidden=!db||!!window.SFT_DEMO;
on("createAccount","click",()=>{
    if(!db||currentUser||v5AuthBusy)return;
    setAuthMode("signup");
    showModal("authModal");
});
on("authOpen", "click", async () => {
    if (v5AuthBusy) return;
    if (!db) return notify("Sign-in is unavailable. Use Live Demo for sample data.");

    if (currentUser) {
        if(window.SFT_DEMO && !confirm("Reset this demo? All sample changes will be cleared."))return;
        const { error } = await db.auth.signOut();

        if (error) notify(error.message);
    } else {
        setAuthMode("login");
        showModal("authModal");
    }
});

on("closeAuth", "click", () => {
    if (v5AuthBusy) return;

    v5FinishAuth();
});

on("authForm", "submit", async event => {
    event.preventDefault();

    if (v5AuthBusy) return;

    const email = value("authEmail").trim().toLowerCase();
    const password = $("authPassword").value;
    const mode = authMode;

    const fullName = $("authFullName").value.trim();

    clearFieldErrors();
    text("authMessage","");
    if(mode==="signup" && fullName.length<2)return fieldError("authFullName","Enter at least two characters.");
    if(!$("authEmail").validity.valid)return fieldError("authEmail","Enter a valid email address.");
    if(!password)return fieldError("authPassword","Enter your password.");
    if(mode==="signup" && password.length<8)return fieldError("authPassword","Use at least 8 characters.");
    if(mode==="signup" && $("authConfirmPassword").value!==password){text("matchHint","");return fieldError("authConfirmPassword","Enter the same password again.");}

    v5SetAuthBusy(true);
    text("authMessage", mode==="login"?"Signing in…":"Creating account…");

    try {
        const result = mode === "login"
            ? await db.auth.signInWithPassword({
                email,
                password
            })
            : await db.auth.signUp({
                email,
                password,
                options: {
                    data: {
                        full_name: fullName
                    }
                }
            });

        if (result.error) {
            if (
                mode === "login" &&
                result.error.code === "email_not_confirmed"
            ) {
                v5OtpResendAt = 0;

                v5OpenOtp(
                    email,
                    "Verify your email or request a new OTP."
                );

                return;
            }

            throw result.error;
        }

        if (result.data.session) {
            v5FinishAuth();
            return;
        }

        if (mode === "signup") {
            v5OtpResendAt = Date.now() + 60000;

            v5OpenOtp(
                email,
                "Check your inbox and spam folder."
            );

            return;
        }

        text("authMessage", "Unable to complete login.");

    } catch (error) {
        text("authMessage", authFeedback(error));
    } finally {
        v5SetAuthBusy(false);
    }
});

on("authOtpForm", "submit", async event => {
    event.preventDefault();

    if (v5AuthBusy || !v5OtpEmail) return;

    const token = $("authOtpCode").value.trim();

    if (!/^[0-9]{6}$/.test(token)) {
        text("authMessage", "Enter a valid 6-digit OTP.");
        return;
    }

    v5SetAuthBusy(true);
    text("authMessage", "Verifying email...");

    try {
        const { data, error } = await db.auth.verifyOtp({
            email: v5OtpEmail,
            token,
            type: "email"
        });

        if (error) throw error;

        if (!data.session) {
            setAuthMode("login");
            text("authMessage","Email verified. Please sign in.");
            return;
        }

        v5FinishAuth();
        notify("Email verified successfully!");

    } catch (error) {
        text("authMessage", authFeedback(error));
    } finally {
        v5SetAuthBusy(false);
    }
});

on("authResendOtp", "click", async () => {
    if (v5AuthBusy || !v5OtpEmail) return;

    const remaining = Math.ceil(
        (v5OtpResendAt - Date.now()) / 1000
    );

    if (remaining > 0) {
        text(
            "authMessage",
            `Please wait ${remaining} seconds.`
        );
        return;
    }

    v5SetAuthBusy(true);
    text("authMessage", "Requesting a new OTP...");

    try {
        const { error } = await db.auth.resend({
            type: "signup",
            email: v5OtpEmail
        });

        if (error) throw error;

        v5OtpResendAt = Date.now() + 60000;
        $("authOtpCode").value = "";

        text(
            "authMessage",
            "OTP requested. Please check your email."
        );

    } catch (error) {
        text("authMessage", authFeedback(error));
    } finally {
        v5SetAuthBusy(false);
    }
});

on("authBackLogin", "click", () => {
    if (!v5AuthBusy){setAuthMode("login");$("authEmail").focus();}
});

// Keep feedback next to its field, including when the mobile keyboard is open.
function clearFieldErrors(){
    for(const field of document.querySelectorAll("#authModal [aria-invalid]")){
        field.removeAttribute("aria-invalid");
        field.removeAttribute("aria-errormessage");
    }
    document.querySelectorAll("#authModal .access-error").forEach(el=>el.remove());
}
function fieldError(id,message){
    clearFieldErrors();
    const field=$(id),hint=document.createElement("small");
    hint.id=id+"Error";
    hint.className="access-error";
    hint.setAttribute("role","alert");
    hint.textContent=message;
    (field.closest(".auth-password-wrap")||field).after(hint);
    field.setAttribute("aria-invalid","true");
    field.setAttribute("aria-errormessage",hint.id);
    field.focus();
    field.scrollIntoView({block:"nearest"});
}
on("authModal","input",event=>{
    if(event.target.hasAttribute("aria-invalid"))clearFieldErrors();
    text("authMessage","");
});
new MutationObserver(()=>{
    if(!$("authModal").hidden && $("authMessage").textContent)
        $("authMessage").scrollIntoView({block:"nearest"});
}).observe($("authMessage"),{childList:true});
function requestPasswordReset(){
    if(!db||v5AuthBusy)return;
    if(currentUser?.email)return sendRecovery(currentUser.email,true);
    const email=value("authEmail");
    setAuthMode("login");
    v5SetFormVisible("authForm",false);
    $("resetRequest").hidden=false;
    document.querySelector("#authModal .auth-tabs").hidden=true;
    document.querySelector('#authModal [data-action="reset-password"]').hidden=true;
    text("authHeading","Reset password");
    document.querySelector("#authModal .auth-subtitle").textContent="Enter your account email to request a reset link.";
    $("resetEmail").value=email;
    $("resetEmail").focus();
}
on("backFromReset","click",()=>{
    const email=value("resetEmail");
    setAuthMode("login");
    $("authEmail").value=email;
    $("authEmail").focus();
});
on("resetRequest","submit",event=>{
    event.preventDefault();
    if(v5AuthBusy)return;
    if(!$("resetEmail").validity.valid)return fieldError("resetEmail","Enter a valid email address.");
    return sendRecovery(value("resetEmail"),false);
});
async function sendRecovery(email,settings){
    const version=sessionVersion;
    const report=msg=>settings?notify(msg):text("authMessage",msg);
    v5SetAuthBusy(true);
    report("Sending reset link…");
    try{
        const {error}=await db.auth.resetPasswordForEmail(email.trim(),{redirectTo:location.origin+location.pathname});
        if(error)throw error;
        if(version!==sessionVersion)return;
        report("If the account exists, check your email for a recovery link.");
        if(!settings)text("sendReset","Send another link");
    }catch(error){
        if(version===sessionVersion)report(authFeedback(error));
    }finally{v5SetAuthBusy(false)}
}

for(const field of document.querySelectorAll(".auth-password-wrap input")){
    const hint=document.createElement("small");
    hint.className="capsHint";
    hint.setAttribute("role","status");
    hint.hidden=true;
    field.parentElement.after(hint);
    const checkCaps=e=>{
        const active=e.getModifierState?.("CapsLock");
        hint.hidden=!active;
        hint.textContent=active?"Caps Lock is on.":"";
    };
    field.addEventListener("keyup",checkCaps);
    field.addEventListener("keydown",checkCaps);
    field.addEventListener("blur",()=>{hint.hidden=true;});
}

/* --- features/transactions.js --- */
// TRANSACTION MANAGEMENT

function openTransaction(type = "expense", item = null) {
    if (!requireLogin()) return;

    $("transactionForm").reset();

    editingId = item?.id || null;

    const fields = {
        transactionType: item?.type || type,
        title: item?.title || "",
        amount: item?.amount || "",
        category: item?.category || "",
        paymentMethod: item?.payment_method || "Cash",
        date: item?.date || today(),
        notes: item?.notes || ""
    };

    Object.entries(fields).forEach(([id, content]) => {
        const field = $(id);

        if (!field) return;

        if (
            field.tagName === "SELECT" &&
            content &&
            !Array.from(field.options).some(
                option => option.value === String(content)
            )
        ) {
            field.add(new Option(content, content));
        }

        if (content !== "" || field.tagName !== "SELECT") {
            field.value = content;
        }
    });

    text(
        "transactionHeading",
        item ? "Edit Transaction" : "Add Transaction"
    );

    syncTransactionForm();
    showModal("transactionModal");
}

on("closeModal", "click", () => {
    closeModal("transactionModal");
});

on("transactionForm", "submit", async event => {
    event.preventDefault();

    if (!requireLogin()) return;

    const amount = formAmount(value("amount"));

    if (!Number.isFinite(amount) || amount <= 0) {
        notify("Enter a valid amount.");
        return;
    }

    const record = {
        user_id: currentUser.id,
        title: value("title"),
        type: value("transactionType"),
        amount,
        category: value("category"),
        payment_method: value("paymentMethod") || "Cash",
        date: value("date"),
        notes: value("notes")
    };

    if (
        !record.title ||
        !record.category ||
        !record.date ||
        !["income", "expense"].includes(record.type)
    ) {
        notify("Complete all required fields.");
        return;
    }

    const version = sessionVersion;

    const button = event.target.querySelector(
        'button[type="submit"]'
    );

    if (button) button.disabled = true;

    try {
        const result = editingId
            ? await db.from("transactions")
                .update(record)
                .eq("id", editingId)
                .eq("user_id", record.user_id)
                .select("id")
                .single()

            : await db.from("transactions")
                .insert(record)
                .select("id")
                .single();

        if (result.error) throw result.error;

        if (version !== sessionVersion) return;

        editingId = null;

        closeModal("transactionModal");

        if(activePage==="dashboard")period=record.date.slice(0,7)===currentMonth()?"":record.date.slice(0,7);
        notify("Transaction saved successfully.");

        await loadData(version);

    } catch (error) {
        if (version === sessionVersion) {
            notify(error.message);
        }
    } finally {
        if (button) button.disabled = false;
    }
});

async function deleteRecord(table, id) {
    if (!requireLogin()) return;

    if (!confirm("Delete this record?")) return;

    const version = sessionVersion;

    try {
        const { error } = await db.from(table)
            .delete()
            .eq("id", id)
            .eq("user_id", currentUser.id)
            .select("id")
            .single();

        if (error) throw error;

        if (version !== sessionVersion) return;

        notify("Record deleted successfully.");

        await loadData(version);

    } catch (error) {
        if (version === sessionVersion) {
            notify(error.message);
        }
    }
}

// REUSABLE UI ELEMENTS

function createButton(label, className, handler) {
    const button = document.createElement("button");

    button.type = "button";
    button.textContent = label;
    button.className = className;

    button.onclick = async () => {
        button.disabled = true;

        try {
            await handler();
        } catch (error) {
            notify(error.message);
        } finally {
            button.disabled = false;
        }
    };

    return button;
}

function createRow(title, details) {
    const row = document.createElement("div");

    row.className = "transaction-item";

    const info = document.createElement("div");

    info.className = "transaction-info";

    const heading = document.createElement("h3");

    heading.textContent = title;

    const description = document.createElement("p");

    description.textContent = details;

    info.append(heading, description);

    const actions = document.createElement("div");

    actions.className = "transaction-right";

    row.append(info, actions);

    return { row, info, actions };
}

// TRANSACTION LISTS

function renderRows(id, records, editable = true) {
    const container = $(id);

    if (!container) return;

    container.replaceChildren();

    if (!records.length) {
        container.textContent = "No transactions found.";
        return;
    }

    records.forEach(item => {
        const { row, actions } = createRow(
            item.title,
            `${item.category} | ${item.date}`
        );

        const amount = document.createElement("strong");

        amount.className = "transaction-amount " + item.type;

        amount.textContent =
            (item.type === "income" ? "+ " : "- ") +
            money(item.amount);

        actions.appendChild(amount);

        if (editable) {
            actions.append(
                createButton(
                    "Edit",
                    "edit-btn",
                    () => openTransaction(item.type, item)
                ),
                createButton(
                    "Delete",
                    "delete-btn",
                    () => deleteRecord("transactions", item.id)
                )
            );
        }

        container.appendChild(row);
    });
}

// SEARCH AND FILTERS

let ledgerKind="";
function setLedgerKind(kind) {
    ledgerKind=kind;
    for(const b of $("kindFilter").querySelectorAll("button")) b.setAttribute("aria-pressed",String(b.dataset.ledgerKind===kind));
}
on("kindFilter","click",event=>{
    const b=event.target.closest("button[data-ledger-kind]");
    if(!b)return;
    setLedgerKind(b.dataset.ledgerKind);
    renderFiltered("transactions");
});
on("compactRows","click",()=>{
    const dense=$("transactionsList").classList.toggle("dense");
    $("compactRows").setAttribute("aria-pressed",String(dense));
});
// Phase 11C: optional ledger range filters (local, read-only).
const ledgerRange = document.createElement("details");
ledgerRange.className = "home-panel";
ledgerRange.innerHTML = '<summary>Advanced filters</summary><div class="transaction-filters"><label>From<input id="ledgerFrom" type="date"></label><label>To<input id="ledgerTo" type="date"></label><label>Minimum PKR<input id="ledgerMin" type="number" min="0" step="0.01"></label><label>Maximum PKR<input id="ledgerMax" type="number" min="0" step="0.01"></label><button type="button" id="ledgerReset">Reset ranges</button></div><p id="ledgerRangeStatus" role="status"></p>';
$("transactionsList").before(ledgerRange);
const ledgerRangeIds = ["ledgerFrom","ledgerTo","ledgerMin","ledgerMax"];
ledgerRangeIds.forEach(id => on(id,"input",()=>renderFiltered("transactions")));
on("ledgerReset","click",()=>{ledgerRangeIds.forEach(id=>$(id).value="");renderFiltered("transactions");});
function renderFiltered(prefix, type = null) {
    if(prefix==="transactions" && ledgerKind)type=ledgerKind;
    const search = value(prefix + "Search").toLowerCase();
    const month = value(prefix + "Month");
    const category = value(prefix + "Category");

    const range = prefix==="transactions" ? ledgerRangeIds.map(id=>$(id).value) : ["","","",""];
    const [from,to,min,max]=range;
    const invalidRange=Boolean((from&&to&&from>to)||(min!==""&&Number(min)<0)||(max!==""&&Number(max)<0)||(min!==""&&max!==""&&Number(min)>Number(max)));
    if (prefix==="transactions")displayWeekFilter();
    const records = transactions.filter(item => {
        if(invalidRange)return false;
        if(from&&item.date<from || to&&item.date>to || min!==""&&Number(item.amount)<Number(min) || max!==""&&Number(item.amount)>Number(max))return false;
        if(prefix==="transactions" && weekFilter){
            const day=Number(item.date.slice(8,10));
            if(day<weekFilter.start || day>weekFilter.end)return false;
        }
        return (
            (!type || item.type === type) &&
            (!month || item.date.startsWith(month)) &&
            (!category || category === "all" ||
                item.category === category) &&
            (
                item.title.toLowerCase().includes(search) ||
                item.category.toLowerCase().includes(search) || String(item.payment_method||"").toLowerCase().includes(search)
            )
        );
    });

    if(prefix==="transactions")$("ledgerRangeStatus").textContent=invalidRange?"Check the date or amount range.":records.length+" matching transactions";
    renderList(prefix + "List", records);
}

function updateCategories() {
    ["income", "expenses", "transactions"].forEach(prefix => {
        const select = $(prefix + "Category");

        if (!select || select.tagName !== "SELECT") return;

        const selected = select.value;

        const categories = [...new Set(
            transactions.map(item => item.category)
        )].sort();

        select.replaceChildren(
            new Option("All Categories", "")
        );

        categories.forEach(category => {
            select.add(new Option(category, category));
        });

        if (categories.includes(selected)) {
            select.value = selected;
        }
    });
}

["income", "expenses", "transactions"].forEach(prefix => {
    ["Search", "Month", "Category"].forEach(suffix => {
        on(prefix + suffix, "input", () => {
            if(prefix==="transactions" && suffix==="Month")weekFilter=null;
            renderFiltered(
                prefix,
                prefix === "income"
                    ? "income"
                    : prefix === "expenses"
                        ? "expense"
                        : null
            );
        });
    });
});

/* --- features/budgets.js --- */
// BUDGET MANAGEMENT

if ($("budgetMonth")) {
    $("budgetMonth").value = currentMonth();
}

on("budgetForm", "submit", async event => {
    event.preventDefault();

    if (!requireLogin()) return;

    const amount = formAmount(value("budgetLimit"));
    const month = value("budgetMonth");

    if (!month || !Number.isFinite(amount) || amount <= 0) {
        notify("Enter a valid budget amount.");
        return;
    }

    const version = sessionVersion;

    const button = event.target.querySelector(
        'button[type="submit"]'
    );

    if (button) button.disabled = true;

    try {
        const { error } = await db.from("budgets").upsert({
            user_id: currentUser.id,
            category: value("budgetCategory") || "Overall",
            amount,
            month: month + "-01"
        }, {
            onConflict: "user_id,category,month"
        });

        if (error) throw error;

        if (version !== sessionVersion) return;

        notify("Budget saved successfully.");

        await loadData(version);

    } catch (error) {
        if (version === sessionVersion) {
            notify(error.message);
        }
    } finally {
        if (button) button.disabled = false;
    }
});

function renderBudgetRows(usage) {
    const container = $("budgetList");

    if (!container) return;

    container.replaceChildren();

    if (!budgets.length) {
        container.textContent = "No budgets created.";
        return;
    }

    budgets.forEach((budget, index) => {
        const spent = usage[index].spent;

        const { row, actions } = createRow(
            budget.category + " | " + budget.month.slice(0, 7),
            money(spent) + " / " + money(budget.amount)
        );

        actions.appendChild(
            createButton(
                "Delete",
                "delete-btn",
                () => deleteRecord("budgets", budget.id)
            )
        );

        container.appendChild(row);
    });
}

/* --- features/calculator.js --- */
function updateCalculatorLabels() {
    const type = value("calculatorType");

    const label = document.querySelector(
        'label[for="calcPrincipal"]'
    );

    const rateLabel = document.querySelector(
        'label[for="calcRate"]'
    );

    if (label) {
        label.textContent =
            type === "savings"
                ? "Monthly contribution (PKR)"
                : type === "loan"
                    ? "Loan amount (PKR)"
                    : "Initial investment (PKR)";
    }

    if (rateLabel) {
        rateLabel.textContent =
            type === "loan"
                ? "Annual loan interest (%)"
                : "Assumed annual return (%)";
    }

    text("calculatorResult", "");
}

on("calculatorType", "change", updateCalculatorLabels);

const savingsOption = $("calculatorType")
    ?.querySelector('option[value="savings"]');

if (savingsOption) {
    savingsOption.textContent = "Monthly savings projection";
}

updateCalculatorLabels();

/* --- features/planner.js --- */
// SAVINGS, BILLS AND DEBT MANAGEMENT

let savingsGoals = [];
let bills = [];
let debts = [];


// SAVE RECORD

async function saveFinanceRecord(table, record, id = null) {
    if (!requireLogin()) return false;

    const version = sessionVersion;
    const userId = currentUser.id;

    try {
        const result = id
            ? await db.from(table)
                .update(record)
                .eq("id", id)
                .eq("user_id", userId)
                .select("id")
                .single()

            : await db.from(table)
                .insert({
                    ...record,
                    user_id: userId
                })
                .select("id")
                .single();

        if (result.error) throw result.error;

        if (version !== sessionVersion) return false;

        await loadFinanceModules();

        if (version !== sessionVersion) return false;

        notify("Record saved successfully.");

        return true;

    } catch (error) {
        if (version === sessionVersion) {
            notify(error.message);
        }

        return false;
    }
}

// DELETE RECORD

async function removeFinanceRecord(table, id) {
    if (!requireLogin()) return;

    if (!confirm("Delete this record?")) return;

    const version = sessionVersion;

    try {
        const { error } = await db.from(table)
            .delete()
            .eq("id", id)
            .eq("user_id", currentUser.id)
            .select("id")
            .single();

        if (error) throw error;

        if (version !== sessionVersion) return;

        await loadFinanceModules();

        if (version === sessionVersion) {
            notify("Record deleted successfully.");
        }

    } catch (error) {
        if (version === sessionVersion) {
            notify(error.message);
        }
    }
}

// REUSABLE FORM HANDLER

function bindFinanceForm(id, handler) {
    const form = $(id);

    if (!form) return;

    on(id, "submit", async event => {
        event.preventDefault();

        if (!requireLogin()) return;

        const button = form.querySelector(
            'button[type="submit"]'
        );

        if (button) button.disabled = true;

        try {
            await handler(form);
        } catch (error) {
            notify(error.message);
        } finally {
            if (button) button.disabled = false;
        }
    });
}

// REUSABLE FINANCE CARD

function financeCard(title, details) {
    const card = document.createElement("div");

    card.className = "module-card";

    const heading = document.createElement("h3");

    heading.textContent = title;

    card.appendChild(heading);

    details.forEach(detail => {
        const paragraph = document.createElement("p");

        paragraph.textContent = detail;

        card.appendChild(paragraph);
    });

    const actions = document.createElement("div");

    actions.className = "module-actions";

    card.appendChild(actions);

    return { card, actions };
}

// PROGRESS BAR

function financeProgress(percent) {
    const track = document.createElement("div");

    track.className = "progress-track";

    const fill = document.createElement("div");

    fill.className = "progress-fill";

    fill.style.width =
        Math.max(0, Math.min(100, percent)) + "%";

    fill.style.background =
        percent >= 100 ? "#10b981" : "#7650e8";

    track.appendChild(fill);

    return track;
}

// SAVINGS GOALS

bindFinanceForm("savingsForm", async form => {
    const title = value("goalTitle");
    const target = formAmount(value("goalTarget"));
    const saved = formAmount(value("goalSaved") || 0);

    if (
        !title ||
        !Number.isFinite(target) ||
        !Number.isFinite(saved) ||
        target <= 0 ||
        saved < 0
    ) {
        notify("Enter valid savings details.");
        return;
    }

    const success = await saveFinanceRecord(
        "savings_goals",
        {
            title,
            target_amount: target,
            saved_amount: saved,
            target_date: value("goalDate") || null
        }
    );

    if (success) form.reset();
});

// RENDER SAVINGS

function renderSavingsRows() {
    const container = $("savingsList");

    if (container) {
        container.replaceChildren();

        if (!savingsGoals.length) {
            container.textContent = "No savings goals yet.";
        }

        savingsGoals.forEach(goal => {
            const target = Number(goal.target_amount);
            const saved = Number(goal.saved_amount);

            const percent = saved / target * 100;

            const { card, actions } = financeCard(
                goal.title,
                [
                    "Target: " + money(target),
                    "Saved: " + money(saved),
                    "Remaining: " +
                        money(Math.max(0, subtractMoney(target, saved))),
                    "Target date: " +
                        (goal.target_date || "Not set"),
                    "Progress: " + percent.toFixed(1) + "%"
                ]
            );

            card.insertBefore(
                financeProgress(percent),
                actions
            );

            actions.append(
                createButton(
                    "Update Savings",
                    "edit-btn",
                    async () => {
                        const input = prompt(
                            "Enter total saved amount:",
                            saved
                        );

                        if (input === null) return;

                        const amount = formAmount(input);

                        if (
                            !input.trim() ||
                            !Number.isFinite(amount) ||
                            amount < 0
                        ) {
                            notify("Invalid savings amount.");
                            return;
                        }

                        await saveFinanceRecord(
                            "savings_goals",
                            { saved_amount: amount },
                            goal.id
                        );
                    }
                ),

                createButton(
                    "Delete",
                    "delete-btn",
                    () => removeFinanceRecord(
                        "savings_goals",
                        goal.id
                    )
                )
            );

            container.appendChild(card);
        });
    }

}

// BILLS MANAGEMENT

bindFinanceForm("billForm", async form => {
    const title = value("billTitle");
    const amount = formAmount(value("billAmount"));
    const dueDate = value("billDue");

    if (
        !title ||
        !dueDate ||
        !Number.isFinite(amount) ||
        amount <= 0
    ) {
        notify("Enter valid bill details.");
        return;
    }

    const success = await saveFinanceRecord(
        "bills",
        {
            title,
            amount,
            category: value("billCategory") || "Utilities",
            due_date: dueDate,
            status: "pending"
        }
    );

    if (success) form.reset();
});

// RENDER BILLS

function renderBillsRows() {
    const container = $("billsList");

    if (!container) return;

    container.replaceChildren();

    if (!bills.length) {
        container.textContent = "No bills added.";
        return;
    }

    bills.forEach(bill => {
        const paid = bill.status === "paid";

        const overdue =
            !paid && bill.due_date < today();

        const status = paid
            ? "Paid"
            : overdue
                ? "Overdue"
                : "Pending";

        const { card, actions } = financeCard(
            bill.title,
            [
                "Amount: " + money(bill.amount),
                "Category: " + bill.category,
                "Due date: " + bill.due_date,
                "Status: " + status
            ]
        );

        card.style.borderLeft =
            "4px solid " +
            (paid
                ? "#10b981"
                : overdue
                    ? "#ef4444"
                    : "#f59e0b");

        actions.append(
            createButton(
                paid ? "Mark Pending" : "Mark Paid",
                "edit-btn",
                () => saveFinanceRecord(
                    "bills",
                    {
                        status: paid ? "pending" : "paid",
                        paid_at: paid
                            ? null
                            : new Date().toISOString()
                    },
                    bill.id
                )
            ),

            createButton(
                "Delete",
                "delete-btn",
                () => removeFinanceRecord(
                    "bills",
                    bill.id
                )
            )
        );

        container.appendChild(card);
    });
}

// DEBT AND LOAN MANAGEMENT

bindFinanceForm("debtForm", async form => {
    const person = value("debtPerson");
    const title = value("debtTitle");
    const type = value("debtType");
    const total = formAmount(value("debtAmount"));
    const paid = formAmount(value("debtPaid") || 0);

    if (
        !person ||
        !title ||
        !["borrowed", "lent"].includes(type) ||
        !Number.isFinite(total) ||
        !Number.isFinite(paid) ||
        total <= 0 ||
        paid < 0 ||
        paid > total
    ) {
        notify("Enter valid debt details.");
        return;
    }

    const success = await saveFinanceRecord(
        "debts",
        {
            person_name: person,
            title,
            type,
            total_amount: total,
            paid_amount: paid,
            due_date: value("debtDue") || null,
            notes: value("debtNotes")
        }
    );

    if (success) form.reset();
});

// RENDER DEBTS

function renderDebtsRows() {
    const container = $("debtsList");

    if (!container) return;

    container.replaceChildren();

    if (!debts.length) {
        container.textContent = "No debts or loans added.";
        return;
    }

    debts.forEach(debt => {
        const total = Number(debt.total_amount);
        const paid = Number(debt.paid_amount);
        const remaining = subtractMoney(total, paid);
        const percent = paid / total * 100;

        const { card, actions } = financeCard(
            debt.title,
            [
                "Person: " + debt.person_name,
                "Type: " +
                    (debt.type === "borrowed"
                        ? "Borrowed"
                        : "Lent"),
                "Total: " + money(total),
                "Paid: " + money(paid),
                "Remaining: " + money(remaining),
                "Due date: " +
                    (debt.due_date || "Not set"),
                "Status: " +
                    (remaining <= 0 ? "Settled" : "Active")
            ]
        );

        card.insertBefore(
            financeProgress(percent),
            actions
        );

        actions.append(
            createButton(
                "Update Payment",
                "edit-btn",
                async () => {
                    const input = prompt(
                        "Enter total repaid amount:",
                        paid
                    );

                    if (input === null) return;

                    const amount = formAmount(input);

                    if (
                        !input.trim() ||
                        !Number.isFinite(amount) ||
                        amount < 0 ||
                        amount > total
                    ) {
                        notify("Invalid repayment amount.");
                        return;
                    }

                    await saveFinanceRecord(
                        "debts",
                        { paid_amount: amount },
                        debt.id
                    );
                }
            ),

            createButton(
                "Delete",
                "delete-btn",
                () => removeFinanceRecord(
                    "debts",
                    debt.id
                )
            )
        );

        container.appendChild(card);
    });
}

/* --- features/recurring.js --- */
// RECURRING TRANSACTIONS

let recurringRecords = [];

async function saveRecurring(record, id = null) {
    if (!requireLogin()) return false;

    const version = sessionVersion;
    const userId = currentUser.id;

    const result = id
        ? await db.from("recurring_transactions")
            .update(record)
            .eq("id", id)
            .eq("user_id", userId)
            .select("id")
            .single()

        : await db.from("recurring_transactions")
            .insert({
                ...record,
                user_id: userId
            })
            .select("id")
            .single();

    if (version !== sessionVersion) return false;

    if (result.error) {
        notify(result.error.message);
        return false;
    }

    await loadRecurring();

    if (version !== sessionVersion) return false;

    notify("Recurring record saved.");
    return true;
}

bindFinanceForm("recurringForm", async form => {
    const record = {
        title: value("recurringTitle"),
        type: value("recurringType"),
        amount: formAmount(value("recurringAmount")),
        category: value("recurringCategory"),
        frequency: value("recurringFrequency"),
        next_date: value("recurringDate"),
        active: true
    };

    if (
        !record.title ||
        !record.category ||
        !record.next_date ||
        !Number.isFinite(record.amount) ||
        record.amount <= 0 ||
        !["income", "expense"].includes(record.type) ||
        !["daily", "weekly", "monthly", "yearly"]
            .includes(record.frequency)
    ) {
        notify("Enter valid recurring details.");
        return;
    }

    if (await saveRecurring(record)) {
        form.reset();
    }
});

function renderScheduleRows() {
    const container = $("recurringList");

    if (!container) return;

    container.replaceChildren();

    if (!recurringRecords.length) {
        container.textContent =
            "No recurring transactions.";
        return;
    }

    recurringRecords.forEach(item => {
        const status = !item.active
            ? "Paused"
            : item.next_date <= today()
                ? "Due"
                : "Active";

        const { card, actions } = financeCard(
            item.title,
            [
                "Type: " + item.type,
                "Amount: " + money(item.amount),
                "Category: " + item.category,
                "Frequency: " + item.frequency,
                "Next date: " + item.next_date,
                "Status: " + status
            ]
        );

        actions.append(
            createButton(
                item.active ? "Pause" : "Activate",
                "edit-btn",
                () => saveRecurring(
                    { active: !item.active },
                    item.id
                )
            ),

            createButton(
                "Change Date",
                "edit-btn",
                async () => {
                    const date = prompt(
                        "Enter next date (YYYY-MM-DD):",
                        item.next_date
                    );

                    if (date === null) return;

                    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
                        notify("Invalid date.");
                        return;
                    }

                    await saveRecurring(
                        { next_date: date },
                        item.id
                    );
                }
            ),

            createButton(
                "Delete",
                "delete-btn",
                async () => {
                    if (!requireLogin()) return;

                    if (!confirm("Delete recurring record?")) {
                        return;
                    }

                    const version = sessionVersion;

                    const { error } = await db
                        .from("recurring_transactions")
                        .delete()
                        .eq("id", item.id)
                        .eq("user_id", currentUser.id)
                        .select("id")
                        .single();

                    if (version !== sessionVersion) return;

                    if (error) {
                        notify(error.message);
                        return;
                    }

                    await loadRecurring();
                }
            )
        );

        container.appendChild(card);
    });
}

/* --- features/reports.js --- */
// FINANCIAL ANALYTICS

if ($("analyticsMonth")) {
    $("analyticsMonth").value = currentMonth();
}

function renderAnalyticsCharts(records) {
    const categories = expensesByCategory(records);
    const dailyIncome = new Map();
    const dailyExpenses = new Map();
    for (const row of records) {
        const group = row.type === "income" ? dailyIncome : dailyExpenses;
        group.set(row.date, addMoney(group.get(row.date) || 0, row.amount));
    }

    analyticsChart(
        "analyticsCategoryChart",
        "doughnut",
        [...categories.keys()],
        [{
            data: [...categories.values()],
            backgroundColor: [
                "#7650e8",
                "#10b981",
                "#ef4444",
                "#f59e0b",
                "#3b82f6",
                "#ec4899"
            ]
        }]
    );

    const dates = [...new Set(
        records.map(item => item.date)
    )].sort();

    analyticsChart(
        "analyticsTrendChart",
        "line",
        dates,
        [
            {
                label: "Income",
                data: dates.map(date =>
                    dailyIncome.get(date) || 0
                ),
                borderColor: "#10b981",
                tension: 0.3
            },
            {
                label: "Expenses",
                data: dates.map(date =>
                    dailyExpenses.get(date) || 0
                ),
                borderColor: "#ef4444",
                tension: 0.3
            }
        ]
    );

}
// FINANCIAL REPORTS

if ($("reportFrom")) {
    $("reportFrom").value = currentMonth() + "-01";
}

if ($("reportTo")) {
    $("reportTo").value = today();
}

function getReportRecords() {
    const from = value("reportFrom");
    const to = value("reportTo");

    if (from && to && from > to) {
        throw new Error("Invalid report date range.");
    }

    return transactions.filter(item =>
        (!from || item.date >= from) &&
        (!to || item.date <= to)
    );
}

function exportReportCSV() {
    try {
        const records = getReportRecords();

        if (!records.length) {
            notify("No records available to export.");
            return;
        }

        const rows = [
            [
                "Date",
                "Title",
                "Type",
                "Category",
                "Amount (PKR)",
                "Payment Method",
                "Notes"
            ],

            ...records.map(item => [
                item.date,
                item.title,
                item.type,
                item.category,
                item.amount,
                item.payment_method,
                item.notes
            ])
        ];

        const csv = rows.map(row =>
            row.map(csvCell).join(",")
        ).join("\r\n");

        const blob = new Blob(
            ["\uFEFF", csv],
            { type: "text/csv;charset=utf-8;" }
        );

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download =
            "SUPERIOR-Finance-Report-" + today() + ".csv";

        document.body.appendChild(link);

        link.click();
        link.remove();

        setTimeout(() => URL.revokeObjectURL(url), 1000);

        notify("Report exported successfully.");

    } catch (error) {
        notify(error.message);
    }
}

// REPORT BUTTONS

document.querySelectorAll("[data-action]").forEach(button => {
    const action = button.dataset.action;

    if (action === "export-csv") {
        button.addEventListener("click", exportReportCSV);
    }

    if (action === "print-report") {
        button.addEventListener("click", () => {
            if (generateReport()) {
                window.print();
            }
        });
    }
});

/* --- features/reminders.js --- */
// SMART FINANCIAL ASSISTANT

function renderAssistantRows() {
    const container = $("assistantInsights");

    if (!container) return;

    container.replaceChildren();

    if (!currentUser) {
        container.textContent =
            "Login to receive personalized financial insights.";
        return;
    }

    const monthly = transactions.filter(item =>
        item.date.startsWith(currentMonth())
    );

    const summary = totals(monthly);
    const insights = [];

    if (!monthly.length) {
        insights.push(
            "Start adding income and expenses to receive insights."
        );
    }

    if (summary.expenses > summary.income) {
        insights.push(
            "Your expenses exceed your income by " +
            money(summary.expenses - summary.income) +
            ". Review unnecessary spending."
        );
    }

    if (summary.income > 0) {
        const rate =
            summary.balance / summary.income * 100;

        insights.push(
            "Your monthly savings rate is " +
            rate.toFixed(1) + "%."
        );

        if (rate >= 20) {
            insights.push(
                "You have retained at least 20% of your income this month."
            );
        } else {
            insights.push(
                "Review your expenses to identify possible savings."
            );
        }
    }

    const categories = expensesByCategory(monthly);

    const highest = [...categories.entries()]
        .sort((a, b) => b[1] - a[1])[0];

    if (highest) {
        insights.push(
            "Your highest spending category is " +
            highest[0] + " (" + money(highest[1]) + ")."
        );
    }

    const budget = budgets.find(item =>
        item.category === "Overall" &&
        item.month.startsWith(currentMonth())
    );

    if (budget) {
        const percent =
            summary.expenses / Number(budget.amount) * 100;

        insights.push(
            "You have used " +
            percent.toFixed(1) +
            "% of your monthly budget."
        );
    } else {
        insights.push(
            "Create a monthly budget to monitor spending."
        );
    }

    insights.forEach((message, index) => {
        const { card, actions } = financeCard(
            "Insight " + (index + 1),
            [message]
        );

        actions.remove();
        container.appendChild(card);
    });
}

// NOTIFICATIONS

let notificationsEnabled = true;

function renderReminderRows() {
    const container = $("notificationList");

    if (!container) return;

    container.replaceChildren();

    if (!currentUser) {
        container.textContent =
            "Login to view notifications.";
        return;
    }

    if (!notificationsEnabled) {
        container.textContent =
            "Notifications are disabled in Settings.";
        return;
    }

    const messages = [];

    const upcoming = new Date();

    upcoming.setDate(upcoming.getDate() + 7);

    const upcomingDate = [
        upcoming.getFullYear(),
        String(upcoming.getMonth() + 1).padStart(2, "0"),
        String(upcoming.getDate()).padStart(2, "0")
    ].join("-");

    bills.forEach(bill => {
        if (
            bill.status === "pending" &&
            bill.due_date <= upcomingDate
        ) {
            messages.push({
                title: bill.due_date < today()
                    ? "Overdue Bill"
                    : "Upcoming Bill",
                message:
                    bill.title + " | " +
                    money(bill.amount) +
                    " | Due: " + bill.due_date
            });
        }
    });

    recurringRecords.forEach(item => {
        if (
            item.active &&
            item.next_date <= upcomingDate
        ) {
            messages.push({
                title: "Recurring Reminder",
                message:
                    item.title + " | " +
                    money(item.amount) +
                    " | Date: " + item.next_date
            });
        }
    });

    debts.forEach(debt => {
        const remaining =
            Number(debt.total_amount) -
            Number(debt.paid_amount);

        if (
            remaining > 0 &&
            debt.due_date &&
            debt.due_date <= upcomingDate
        ) {
            messages.push({
                title: "Debt Reminder",
                message:
                    debt.title + " | Remaining: " +
                    money(remaining) +
                    " | Due: " + debt.due_date
            });
        }
    });

    budgets.forEach(budget => {
        if (!budget.month.startsWith(currentMonth())) {
            return;
        }

        const spent = spentForBudget(budget);

        const percent =
            spent / Number(budget.amount) * 100;

        if (percent >= 80) {
            messages.push({
                title: percent >= 100
                    ? "Budget Limit Reached"
                    : "Budget Warning",
                message:
                    budget.category + " budget is " +
                    percent.toFixed(1) + "% used."
            });
        }
    });

    if (!messages.length) {
        container.textContent = "No new notifications.";
        return;
    }

    messages.forEach(item => {
        const { card, actions } = financeCard(
            item.title,
            [item.message]
        );

        actions.remove();

        card.style.borderLeft =
            "4px solid #f59e0b";

        container.appendChild(card);
    });
}

/* --- features/account.js --- */
// USER PROFILE AND SETTINGS


// SAVE PROFILE

bindFinanceForm("profileForm", async () => {
    const name = value("profileName");

    if (!name || name.length > 100) {
        notify("Enter a valid full name.");
        return;
    }

    const version = sessionVersion;

    const { error } = await db.from("profiles")
        .upsert({
            user_id: currentUser.id,
            full_name: name
        }, {
            onConflict: "user_id"
        });

    if (version !== sessionVersion) return;

    if (error) {
        notify(error.message);
        return;
    }

    updateIdentity(name);
    text("welcomeText", "Welcome, " + name);

    notify("Profile updated successfully.");
});

// SAVE SETTINGS

bindFinanceForm("settingsForm", async () => {
    const theme = value("settingsTheme");

    if (!["light", "dark"].includes(theme)) {
        notify("Invalid theme.");
        return;
    }

    const enabled =
        $("settingsNotifications")?.checked ?? true;

    const version = sessionVersion;

    const { error } = await db
        .from("user_settings")
        .upsert({
            user_id: currentUser.id,
            currency: "PKR",
            theme,
            notifications_enabled: enabled
        }, {
            onConflict: "user_id"
        });

    if (version !== sessionVersion) return;

    if (error) {
        notify(error.message);
        return;
    }

    notificationsEnabled = enabled;

    applyTheme(theme);
    renderNotifications();

    notify("Settings saved successfully.");
});

// JSON DATA BACKUP

async function downloadFinanceBackup() {
    if (!requireLogin()) return;

    const version = sessionVersion;
    const userId = currentUser.id;

    const tables = [
        "transactions",
        "budgets",
        "savings_goals",
        "bills",
        "debts",
        "recurring_transactions",
        "profiles",
        "user_settings"
    ];

    const backup = {
        application: "SUPERIOR Finance Tracker",
        version: 1,
        exported_at: new Date().toISOString(),
        records: {}
    };

    try {
        for (const table of tables) {
            const records = [];
            const size = 500;

            for (let offset = 0; ; offset += size) {
                const key = [
                    "profiles",
                    "user_settings"
                ].includes(table)
                    ? "user_id"
                    : "id";

                const { data, error } = await db
                    .from(table)
                    .select("*")
                    .eq("user_id", userId)
                    .order(key)
                    .range(offset, offset + size - 1);

                if (version !== sessionVersion) return;

                if (error) throw error;

                records.push(...(data || []));

                if (!data || data.length < size) break;
            }

            backup.records[table] = records;
        }

        const blob = new Blob(
            [JSON.stringify(backup, null, 2)],
            { type: "application/json" }
        );

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download =
            "SUPERIOR-Backup-" + today() + ".json";

        document.body.appendChild(link);
        link.click();
        link.remove();

        setTimeout(() => {
            URL.revokeObjectURL(url);
        }, 1000);

        notify(
            "Backup downloaded. Keep this private financial file safe."
        );

    } catch (error) {
        if (version === sessionVersion) {
            notify(error.message);
        }
    }
}


// FINAL ACTION BUTTONS

document.querySelectorAll("[data-action]")
    .forEach(button => {
        const action = button.dataset.action;

        if (action === "refresh-insights") {
            button.addEventListener("click", () => {
                renderAssistant();
                notify("");
            });
        }

        if (action === "backup") {
            button.addEventListener(
                "click",
                downloadFinanceBackup
            );
        }

        if (action === "reset-password") {
            button.addEventListener(
                "click",
                requestPasswordReset
            );
        }

        if (action === "import-legacy") {
            button.addEventListener("click", () => {
                notify(
                    "Legacy import requires a separate data validation step."
                );
            });
        }
    });

on("restoreFile", "change", async event => {
    const input = event.target;
    const file = input.files?.[0];

    if (!file) return;

    if (!requireLogin()) {
        input.value = "";
        return;
    }

    const userId = currentUser.id;
    const version = sessionVersion;
    const sameUser = () => version === sessionVersion && currentUser?.id === userId;

    input.disabled = true;

    try {
        if (file.size > 5 * 1024 * 1024) {
            throw new Error("Backup must be 5 MB or smaller.");
        }

        const backup = JSON.parse(await file.text());

        if (
            backup?.application !== "SUPERIOR Finance Tracker" ||
            backup.version !== 1 ||
            !backup.records ||
            typeof backup.records !== "object" ||
            Array.isArray(backup.records)
        ) {
            throw new Error("Invalid SUPERIOR backup file.");
        }

        const tables = [
            "transactions", "budgets", "savings_goals",
            "bills", "debts", "recurring_transactions",
            "profiles", "user_settings"
        ];

        let total = 0;

        for (const table of tables) {
            const rows = backup.records[table];

            if (!Array.isArray(rows)) {
                throw new Error("Missing backup table: " + table);
            }

            if (rows.some(row =>
                !row || typeof row !== "object" ||
                Array.isArray(row) || row.user_id !== userId
            )) {
                throw new Error(
                    "This backup belongs to another account or contains invalid records."
                );
            }

            total += rows.length;
        }

        if (total > 5000) {
            throw new Error("Backup exceeds 5000 records.");
        }

        if (total === 0) {
            notify("This backup has no records to restore.");
            return;
        }

        if (!sameUser()) return;

        if (!window.confirm(
            "Restore " + total +
            " records? Existing records will not be overwritten or deleted."
        )) return;

        notify("Restoring backup...");

        const { data, error } = await db.rpc(
            "restore_finance_backup",
            { p_backup: backup }
        );

        if (error) throw error;

        if (!sameUser()) return;

        if (data?.success !== true) {
            throw new Error("Restore result could not be confirmed.");
        }

        await refreshWorkspace();

        if (sameUser()) {
            notify(
                "Restore complete: " + data.restored +
                " restored, " + data.skipped + " skipped."
            );
        }

    } catch (error) {
        if (sameUser()) {
            notify(
                "Restore not confirmed: " +
                (error.message || "Please try again.")
            );
        }
    } finally {
        input.value = "";
        input.disabled = false;
    }
});

/* --- features/guide.js --- */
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

/* --- features/summary.js --- */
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

/* --- features/activity.js --- */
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

/* --- ui/toasts.js --- */
(function initializeToastNotifications() {
    "use strict";

    const messageBox = document.getElementById("appMessage");

    if (!messageBox) return;

    const container = document.createElement("div");

    container.id = "toastContainer";
    container.className = "toast-container";

    document.body.appendChild(container);

    function showToast(message, type = "info") {

        if (!message || !message.trim()) return;

        const toast = document.createElement("div");

        toast.className = `toast toast-${type}`;

        toast.setAttribute(
            "role",
            type === "error" ? "alert" : "status"
        );

        const icons = {
            success: "\u2713",
            error: "\u0021",
            warning: "\u26A0",
            info: "\u2139"
        };

        const titles = {
            success: "Success",
            error: "Error",
            warning: "Warning",
            info: "Information"
        };

        const icon = document.createElement("div");

        icon.className = "toast-icon";
        icon.textContent = icons[type] || icons.info;
        icon.setAttribute("aria-hidden", "true");

        const content = document.createElement("div");

        content.className = "toast-content";

        const title = document.createElement("strong");

        title.textContent = titles[type] || titles.info;

        const description = document.createElement("p");

        description.textContent = message;

        content.append(title, description);

        const close = document.createElement("button");

        close.type = "button";
        close.className = "toast-close";
        close.textContent = "\u00D7";
        close.setAttribute("aria-label", "Close notification");

        const progress = document.createElement("div");

        progress.className = "toast-progress";

        toast.append(icon, content, close, progress);

        while (container.children.length >= (matchMedia("(max-width: 680px)").matches ? 1 : 3)) {
            container.firstElementChild.remove();
        }

        container.appendChild(toast);

        let timer;
        let removed = false;

        function removeToast() {

            if (removed) return;

            removed = true;

            clearTimeout(timer);

            toast.classList.add("toast-hide");

            setTimeout(() => {
                toast.remove();
            }, 250);
        }

        close.addEventListener("click", removeToast);

        function startTimer() {
            clearTimeout(timer);
            timer = setTimeout(removeToast, type === "success" ? 2600 : 5000);
        }

        toast.addEventListener("mouseenter", () => {
            clearTimeout(timer);
        });

        toast.addEventListener("mouseleave", startTimer);

        toast.addEventListener("focusin", () => {
            clearTimeout(timer);
        });

        toast.addEventListener("focusout", startTimer);

        startTimer();
    }

    function detectType(message) {

        const text = message.toLowerCase();

        if (
            /error|failed|unable|invalid|could not|cannot/.test(text)
        ) {
            return "error";
        }

        if (
            /warning|overdue|please|required|pending/.test(text)
        ) {
            return "warning";
        }

        if (
            /success|saved|updated|deleted|completed|downloaded/.test(text)
        ) {
            return "success";
        }

        return "info";
    }

    const observer = new MutationObserver(() => {

        const message = messageBox.textContent.trim();

        if (!message) {

            return;
        }

        // Allow repeated notification messages.

        showToast(message, detectType(message));

    });

    observer.observe(messageBox, {
        childList: true,
        characterData: true,
        subtree: true
    });


})();

/* --- ui/loading.js --- */
const showLoading = (function initializeLoadingSystem() {
    "use strict";

    const statusElement = document.getElementById(
        "connectionStatus"
    );

    const dashboardPage = document.getElementById(
        "dashboard"
    );

    if (!statusElement || !dashboardPage) {
        return;
    }

    if (document.getElementById("financeLoading")) {
        return;
    }

    // Create loading indicator

    const loadingIndicator = document.createElement("div");

    loadingIndicator.id = "financeLoading";
    loadingIndicator.className = "finance-loading";
    loadingIndicator.hidden = true;

    loadingIndicator.setAttribute("role", "status");
    loadingIndicator.setAttribute("aria-live", "polite");

    const spinner = document.createElement("span");

    spinner.className = "finance-spinner";
    spinner.setAttribute("aria-hidden", "true");

    const loadingText = document.createElement("span");

    loadingText.textContent =
        "Loading your financial workspace...";

    loadingIndicator.append(spinner, loadingText);

    statusElement.insertAdjacentElement(
        "afterend",
        loadingIndicator
    );

    // Create skeleton cards

    const skeletonGrid = document.createElement("div");

    skeletonGrid.className = "finance-skeleton-grid";
    skeletonGrid.hidden = true;

    skeletonGrid.setAttribute("aria-hidden", "true");

    for (let index = 0; index < 3; index++) {

        const card = document.createElement("div");

        card.className = "finance-skeleton-card";

        const icon = document.createElement("div");

        icon.className =
            "skeleton-block skeleton-icon";

        const label = document.createElement("div");

        label.className =
            "skeleton-block skeleton-label";

        const amount = document.createElement("div");

        amount.className =
            "skeleton-block skeleton-amount";

        card.append(icon, label, amount);

        skeletonGrid.appendChild(card);
    }

    const overview = dashboardPage.querySelector(
        ".overview"
    );

    if (overview) {
        overview.insertAdjacentElement(
            "beforebegin",
            skeletonGrid
        );
    }

    let loading = false;

    // Update loading state

    function setLoading(active) {

        if (loading === active) {
            return;
        }

        loading = active;

        loadingIndicator.hidden = !active;

        skeletonGrid.hidden = !active || !overview;

        dashboardPage.classList.toggle(
            "finance-is-loading",
            active
        );

        dashboardPage.setAttribute(
            "aria-busy",
            String(active)
        );
    }
    return setLoading;
})();

/* --- ui/network.js --- */
(function initializeAppOptimization() {

    "use strict";

    if (window.SFT_DEMO || document.getElementById("networkWarning")) {
        return;
    }

    // NETWORK STATUS

    const networkWarning = document.createElement("div");

    networkWarning.id = "networkWarning";
    networkWarning.className = "network-warning";
    networkWarning.hidden = true;

    networkWarning.setAttribute("role", "status");
    networkWarning.setAttribute("aria-live", "polite");

    document.body.appendChild(networkWarning);

    let networkTimer;

    function updateNetworkStatus(showRestored = false) {

        clearTimeout(networkTimer);

        if (!navigator.onLine) {

            networkWarning.hidden = false;

            networkWarning.classList.remove(
                "network-restored"
            );

            networkWarning.textContent =
                "No internet connection. Online changes may not be saved.";

            return;
        }

        if (showRestored) {

            networkWarning.hidden = false;

            networkWarning.classList.add(
                "network-restored"
            );

            networkWarning.textContent =
                "Internet connection restored.";

            networkTimer = setTimeout(() => {
                networkWarning.hidden = true;
            }, 4000);

        } else {

            networkWarning.hidden = true;
        }
    }

    window.addEventListener("offline", () => {
        updateNetworkStatus(false);
    });

    window.addEventListener("online", () => {
        updateNetworkStatus(true);
    });

    updateNetworkStatus();

    // CONNECTION STATUS ACCESSIBILITY

    const connectionStatus =
        document.getElementById("connectionStatus");

    if (connectionStatus) {

        connectionStatus.setAttribute(
            "role",
            "status"
        );

        connectionStatus.setAttribute(
            "aria-live",
            "polite"
        );
    }

    // GLOBAL ERROR MONITORING

    window.addEventListener("error", function (event) {

        console.error(
            "[Superior Finance] Application error:",
            event.message
        );
    });

    window.addEventListener(
        "unhandledrejection",
        function () {

            console.error(
                "[Superior Finance] Unhandled asynchronous error."
            );
        }
    );

})();

/* --- ui/chart-values.js --- */
// When Chart.js is unavailable the underlying values are still useful.
// Build labels with textContent because category names come from user records.
function chartValues(canvas, labels, datasets) {
    const host = canvas.parentElement;
    canvas.hidden = true;
    const list = document.createElement("div");
    list.className = "chart-values";
    list.tabIndex = 0;
    list.setAttribute("role","region");
    list.setAttribute("aria-label",canvas.getAttribute("aria-label") || "Chart values");
    let max = 1;
    for (const set of datasets) for (const amount of set.data) max = Math.max(max, Math.abs(amount));
    labels.forEach((label,index) => {
        datasets.forEach((set,i) => {
            const amount = Number(set.data[index]);
            if (!Number.isFinite(amount)) return;
            const row = document.createElement("div");
            const name = document.createElement("span");
            const total = document.createElement("strong");
            const bar = document.createElement("span");
            name.textContent = String(label) + (datasets.length > 1 ? " · " + set.label : "");
            total.textContent = money(amount);
            bar.className = "value-bar";
            bar.style.width = Math.min(100,Math.abs(amount) * 100 / max) + "%";
            bar.style.backgroundColor = Array.isArray(set.backgroundColor)
                ? set.backgroundColor[index % set.backgroundColor.length]
                : (i === 0 ? "var(--success)" : "var(--danger)");
            row.append(name,total,bar);
            list.appendChild(row);
        });
    });
    host.appendChild(list);
}

/* --- ui/dashboard.js --- */
const renderSavingsOverview = (() => {
    function element(tag, className, label) {

        const item = document.createElement(tag);

        if (className) {
            item.className = className;
        }

        if (label !== undefined) {
            item.textContent = label;
        }

        return item;
    }

    function action(label, handler) {

        const button = element(
            "button",
            "v62-action",
            label
        );

        button.type = "button";

        button.addEventListener("click", handler);

        return button;
    }

    function miniEmpty(
        container,
        icon,
        heading,
        detail,
        button
    ) {

        container.replaceChildren();

        const box = element(
            "div",
            "v62-mini-empty"
        );

        const mark = element(
            "span",
            "v62-mini-icon",
            icon
        );

        mark.setAttribute("aria-hidden", "true");

        const copy = element(
            "div",
            "v62-mini-copy"
        );

        copy.append(
            element("strong", "", heading),
            element("p", "", detail)
        );

        box.append(mark, copy);

        container.appendChild(box);

        if (button) {
            container.appendChild(button);
        }
    }

    /* ADVANCED SAVINGS OVERVIEW */

    function renderSavingsOverview() {

        const container = $("dashboardSavings");

        if (!container) return;

        if (!savingsGoals.length) {

            miniEmpty(
                container,
                "◎",
                "No savings goals yet",

                currentUser
                    ? "Set a target and track your progress."
                    : "Sign in to track your savings goals.",

                currentUser
                    ? action(
                        "Create a goal",
                        () => openPage("savings")
                    )
                    : null
            );

            return;
        }

        const saved = sumMoney(savingsGoals, item => item.saved_amount);
        const target = sumMoney(savingsGoals, item => item.target_amount);

        const percent = target > 0
            ? Math.max(0, saved / target * 100)
            : 0;

        const header = element(
            "div",
            "v62-savings-header"
        );

        header.append(
            element("strong", "", money(saved)),

            element(
                "span",
                "v62-progress-tag",
                percent.toFixed(0) + "%"
            )
        );

        const track = element(
            "div",
            "v62-progress-track"
        );

        const fill = element(
            "div",
            "v62-progress-fill"
        );

        fill.style.width =
            Math.min(100, percent) + "%";

        track.setAttribute("aria-hidden", "true");

        track.appendChild(fill);

        container.replaceChildren(
            header,

            track,

            element(
                "p",
                "v62-small-text",
                "Saved toward " + money(target)
            ),

            action(
                "View savings goals",
                () => openPage("savings")
            )
        );
    };

    return renderSavingsOverview;
})();

/* --- ui/charts.js --- */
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

/* --- ui/transactions.js --- */
const renderList = (() => {
    const views = {
        incomeList: {
            prefix: "income",
            type: "income"
        },
        expensesList: {
            prefix: "expenses",
            type: "expense"
        },
        transactionsList: {
            prefix: "transactions",
            type: null
        }
    };

    function make(tag, cls, label) {
        const node = document.createElement(tag);

        node.className = cls;

        if (label !== undefined) {
            node.textContent = label;
        }

        return node;
    }

    function isFiltered(prefix) {
        if(prefix==="transactions" && ledgerKind)return true;
        const category = value(prefix + "Category");

        return Boolean(
            value(prefix + "Search") || value(prefix + "Order") || (prefix==="transactions"&&weekFilter) ||
            value(prefix + "Month") ||
            (category && category !== "all")
        );
    }

    function clearFilters(view) {
        if(view.prefix==="transactions")setLedgerKind("");
        if(view.prefix==="transactions")weekFilter=null;
        ["Search", "Month", "Category", "Order"].forEach(suffix => {
            const field = $(view.prefix + suffix);

            if (field) field.value = "";
        });

        renderFiltered(view.prefix, view.type);
    }

    function dateLabel(date) {
        const parsed = new Date(date + "T00:00:00");

        return Number.isNaN(parsed.getTime())
            ? date || "Date unavailable"
            : parsed.toLocaleDateString("en-PK", {
                day: "numeric",
                month: "short",
                year: "numeric"
            });
    }

    function stat(label, amount, cls = "") {
        const box = make("div", "v63-stat " + cls);

        box.append(
            make("span", "", label),
            make("strong", "", amount)
        );

        return box;
    }

    function renderList(id, records, editable = true, limit=50) {
        const view = views[id];

        if (!view) {
            return renderRows(id, records, editable);
        }

        const list = $(id);

        if (!list) return;

        const order=value(view.prefix+"Order");
        refreshLedgerTools(view.prefix);
        const sorted = sortLedger(records,order);
        renderRows(id, sorted.slice(0,limit), editable);
        if(sorted.length>limit){
            const more=make("button","more-ledger","Show more · "+limit+" of "+sorted.length);
            more.type="button";
            const version=sessionVersion;
            more.onclick=()=>{
                if(version!==sessionVersion)return;
                renderList(id,records,editable,limit+50);
                const next=list.querySelectorAll(".transaction-item")[limit];
                if(next){next.tabIndex=-1;next.focus({preventScroll:true});next.scrollIntoView({block:"nearest"})}
            };
            list.append(more);
        }

        const filters = list.parentElement.querySelector(
            ".transaction-filters"
        );

        if (filters) {
            let clear = filters.querySelector(".v63-clear");

            if (!clear) {
                clear = make(
                    "button",
                    "v63-clear",
                    "Clear filters"
                );

                clear.type = "button";

                clear.addEventListener("click", () =>
                    clearFilters(view)
                );

                filters.appendChild(clear);
            }

            clear.disabled = !isFiltered(view.prefix);
        }

        let summary = $(view.prefix + "V63Summary");

        if (!summary) {
            summary = make("div", "v63-summary");

            summary.id = view.prefix + "V63Summary";

            list.before(summary);
        }

        summary.hidden = !currentUser;
        summary.replaceChildren();

        if (currentUser) {
            const combined = totals(sorted);

            summary.appendChild(
                stat("Matching records", String(sorted.length))
            );

            if (!view.type) summary.appendChild(stat("Filtered net",masked?"••••••":money(combined.balance),combined.balance<0?"v63-expense":"v63-income"));
            if (view.type !== "expense") {
                summary.appendChild(
                    stat(
                        "Filtered income",
                        money(combined.income),
                        "v63-income"
                    )
                );
            }

            if (view.type !== "income") {
                summary.appendChild(
                    stat(
                        "Filtered expenses",
                        money(combined.expenses),
                        "v63-expense"
                    )
                );
            }
        }

        if (!sorted.length) {
            list.replaceChildren();

            const empty = make("div", "v63-empty");

            const icon = make(
                "span",
                "v63-empty-icon",
                String.fromCharCode(8644)
            );

            icon.setAttribute("aria-hidden", "true");

            const filtered = isFiltered(view.prefix);

            const heading = !currentUser
                ? "Sign in to view records"
                : filtered
                    ? "No matching transactions"
                    : "No transactions recorded";

            const detail = !currentUser
                ? "Your personal records are private."
                : filtered
                    ? "Try changing or clearing the filters."
                    : "Add a record to start tracking your money.";

            const button = make(
                "button",
                "v63-clear",
                !currentUser
                    ? "Sign in"
                    : filtered
                        ? "Clear filters"
                        : "Add transaction"
            );

            button.type = "button";

            button.addEventListener("click", () => {
                if (!currentUser) {
                    $("authOpen")?.click();
                } else if (filtered) {
                    clearFilters(view);
                } else {
                    openTransaction(view.type || "expense");
                }
            });

            empty.append(
                icon,
                make("strong", "", heading),
                make("p", "", detail),
                button
            );

            list.appendChild(empty);

            return;
        }

        const rows = Array.from(
            list.querySelectorAll(":scope > .transaction-item")
        );

        let previousDate = null;

        rows.forEach((row, index) => {
            const item = sorted[index];

            if (!item) return;

            const date = String(item.date || "").slice(0, 10);

            if (date !== previousDate&&order!=="high"&&order!=="low") {
                row.before(
                    make("h4", "v63-date-heading", dateLabel(date))
                );

                previousDate = date;
            }

            const style = item.type === "income"
                ? "income"
                : "expense";

            const icon = make(
                "span",
                "v63-record-icon v63-" + style,
                String.fromCharCode(
                    style === "income" ? 8601 : 8599
                )
            );

            icon.setAttribute("aria-hidden", "true");

            row.classList.add("v63-record");
            row.prepend(icon);

            const detail = row.querySelector(".transaction-info p");

            if (detail) {
                detail.textContent = item.category +
                    (item.payment_method
                        ? " - " + item.payment_method
                        : "")+((order==="high"||order==="low")?" · "+dateLabel(date):"");
            }
        });
    };

    return renderList;
})();

/* --- ui/planner.js --- */
const { renderBudgets, renderSavings, renderBills, renderDebts } = (() => {
    const node = (tag, cls, label) => {
        const el = document.createElement(tag);

        el.className = cls;

        if (label !== undefined) {
            el.textContent = label;
        }

        return el;
    };

    const plans = [
        ["budgetForm", "budgetList", "Create budget"],
        ["savingsForm", "savingsList", "Create savings goal"],
        ["billForm", "billsList", "Add bill"],
        ["debtForm", "debtsList", "Add debt or loan"]
    ];

    const panels = {};

    plans.forEach(([formId, listId, title]) => {
        const form = $(formId);

        if (!form) return;

        const panel = node("details", "v64-form-panel");

        const heading = node(
            "summary",
            "v64-form-toggle",
            "+ " + title
        );

        form.before(panel);
        panel.append(heading, form);

        panels[listId] = panel;

        $(listId)?.classList.add("v64-grid");
    });

    function overview(id, stats) {
        const list = $(id);

        if (!list) return;

        let box = $(id + "V64Summary");

        if (!box) {
            box = node("div", "v64-summary");
            box.id = id + "V64Summary";

            (panels[id] || list).before(box);
        }

        box.hidden = !currentUser;
        box.replaceChildren();

        if (!currentUser) return;

        stats.forEach(([label, amount, tone]) => {
            const card = node(
                "div",
                "v64-stat " + (tone || "")
            );

            card.append(
                node("span", "", label),
                node("strong", "", amount)
            );

            box.appendChild(card);
        });
    }

    function empty(id, message) {
        const list = $(id);

        if (!list) return;

        const box = node("div", "v64-empty");

        const button = node(
            "button",
            "secondary-button",
            currentUser ? "Add new record" : "Sign in"
        );

        button.type = "button";

        button.onclick = () => {
            if (!currentUser) {
                $("authOpen")?.click();
                return;
            }

            const panel = panels[id];

            if (panel) {
                panel.open = true;

                panel.querySelector("input, select")?.focus();

                panel.scrollIntoView({
                    block: "nearest"
                });
            }
        };

        box.append(
            node(
                "strong",
                "",
                currentUser
                    ? message
                    : "Sign in to view records"
            ),
            button
        );

        list.replaceChildren(box);
    }

    function badge(card, label, tone) {
        const title = card.querySelector("h3");

        if (title) {
            title.after(
                node("span", "v64-badge " + tone, label)
            );
        }
    }

    function progress(card, ratio, label, tone) {
        const track =
            card.querySelector(".progress-track") ||
            node("div", "progress-track");

        const fill =
            track.querySelector(".progress-fill") ||
            node("div", "progress-fill");

        if (!fill.parentElement) {
            track.appendChild(fill);
        }

        const percent = Number.isFinite(ratio)
            ? Math.max(0, ratio)
            : 0;

        const bounded = Math.min(100, percent);

        fill.style.width = bounded + "%";
        fill.style.background = "";

        track.classList.add("v64-track", tone);

        track.setAttribute("role", "progressbar");
        track.setAttribute("aria-label", label);
        track.setAttribute("aria-valuemin", "0");
        track.setAttribute("aria-valuemax", "100");

        track.setAttribute(
            "aria-valuenow",
            String(Math.round(bounded))
        );

        track.setAttribute(
            "aria-valuetext",
            percent.toFixed(1) + "%"
        );

        const wrap = node("div", "v64-progress");

        const row = node("div", "v64-progress-label");

        row.append(
            node("span", "", label),
            node("strong", "", percent.toFixed(1) + "%")
        );

        wrap.append(row, track);

        const actions = card.querySelector(
            ".module-actions, .transaction-right"
        );

        if (actions) {
            actions.before(wrap);
        } else {
            card.appendChild(wrap);
        }
    }

    function details(card) {
        const lines = [
            ...card.querySelectorAll(":scope > p")
        ];

        const group = node("div", "v64-details");

        lines.forEach(p => {
            const i = p.textContent.indexOf(":");

            if (i < 0) return;

            const label = p.textContent.slice(0, i);
            const val = p.textContent.slice(i + 1).trim();

            if (label !== "Status" && label !== "Progress") {
                const item = node("div", "v64-detail");

                item.append(
                    node("span", "", label),
                    node("strong", "", val)
                );

                group.appendChild(item);
            }

            p.remove();
        });

        const actions = card.querySelector(".module-actions");

        if (actions) actions.before(group);
    }

    function sum(rows, key) { return sumMoney(rows, row => row[key]); }

    const remaining = row => Math.max(
        0,
        subtractMoney(row.total_amount, row.paid_amount)
    );

    // PREMIUM BUDGETS

    function renderBudgets() {
        const usage = budgets.map(budget => ({
            spent: spentForBudget(budget),
            limit: Number(budget.amount)
        }));
        renderBudgetRows(usage);

        overview("budgetList", [
            ["Budget plans", String(budgets.length)],
            [
                "Over budget",
                String(
                    usage.filter(b => b.spent > b.limit).length
                ),
                "v64-danger"
            ]
        ]);

        if (!budgets.length) {
            return empty("budgetList", "No budgets created");
        }

        $("budgetList")?.querySelectorAll(
            ".transaction-item"
        ).forEach((card, i) => {
            const b = usage[i];

            if (!b) return;

            const ratio = b.limit > 0
                ? b.spent / b.limit * 100
                : 0;

            const tone = ratio >= 100
                ? "v64-danger"
                : ratio >= 80
                    ? "v64-warning"
                    : "v64-good";

            card.classList.add("v64-budget");

            badge(
                card,
                ratio > 100
                    ? "Over budget"
                    : ratio === 100
                        ? "Limit reached"
                        : ratio >= 80
                            ? "Near limit"
                            : "Within budget",
                tone
            );

            progress(card, ratio, "Budget used", tone);

            const gap = subtractMoney(b.limit, b.spent);

            card.querySelector(".v64-progress")?.appendChild(
                node(
                    "p",
                    "v64-remaining",
                    (gap < 0 ? "Over by " : "Remaining: ") +
                        money(Math.abs(gap))
                )
            );
        });
    };

    // PREMIUM SAVINGS

    function renderSavings() {
        renderSavingsRows();

        overview("savingsList", [
            [
                "Total saved",
                money(sum(savingsGoals, "saved_amount")),
                "v64-good"
            ],
            [
                "Total target",
                money(sum(savingsGoals, "target_amount"))
            ]
        ]);

        if (!savingsGoals.length) {
            return empty("savingsList", "No savings goals yet");
        }

        $("savingsList")?.querySelectorAll(
            ".module-card"
        ).forEach((card, i) => {
            const goal = savingsGoals[i];

            if (!goal) return;

            const ratio = Number(goal.target_amount) > 0
                ? Number(goal.saved_amount) /
                    Number(goal.target_amount) * 100
                : 0;

            const done = ratio >= 100;

            const tone = done
                ? "v64-good"
                : "v64-primary";

            badge(
                card,
                done ? "Goal achieved" : "In progress",
                tone
            );

            details(card);

            progress(card, ratio, "Goal progress", tone);
        });
    };

    // PREMIUM BILLS

    function renderBills() {
        renderBillsRows();

        const pending = bills.filter(b => b.status !== "paid");

        const isOverdue = b =>
            b.status !== "paid" && b.due_date < today();

        overview("billsList", [
            [
                "Pending amount",
                money(sum(pending, "amount"))
            ],
            [
                "Overdue bills",
                String(bills.filter(isOverdue).length),
                "v64-danger"
            ]
        ]);

        if (!bills.length) {
            return empty("billsList", "No bills added");
        }

        $("billsList")?.querySelectorAll(
            ".module-card"
        ).forEach((card, i) => {
            const bill = bills[i];

            if (!bill) return;

            const paid = bill.status === "paid";
            const overdue = isOverdue(bill);

            const tone = paid
                ? "v64-good"
                : overdue
                    ? "v64-danger"
                    : "v64-warning";

            card.style.borderLeft = "";

            badge(
                card,
                paid ? "Paid" : overdue ? "Overdue" : "Pending",
                tone
            );

            details(card);
        });
    };

    // PREMIUM DEBT TRACKER

    function renderDebts() {
        renderDebtsRows();

        overview("debtsList", [
            [
                "You owe",
                money(
                    debts.filter(d => d.type === "borrowed")
                        .reduce((a, d) => addMoney(a, remaining(d)), 0)
                ),
                "v64-danger"
            ],
            [
                "Owed to you",
                money(
                    debts.filter(d => d.type === "lent")
                        .reduce((a, d) => addMoney(a, remaining(d)), 0)
                ),
                "v64-good"
            ]
        ]);

        if (!debts.length) {
            return empty("debtsList", "No debts or loans added");
        }

        $("debtsList")?.querySelectorAll(
            ".module-card"
        ).forEach((card, i) => {
            const debt = debts[i];

            if (!debt) return;

            const settled = remaining(debt) <= 0;

            const overdue =
                !settled &&
                debt.due_date &&
                debt.due_date < today();

            const tone = settled
                ? "v64-good"
                : overdue
                    ? "v64-danger"
                    : "v64-primary";

            const ratio = Number(debt.total_amount) > 0
                ? Number(debt.paid_amount) /
                    Number(debt.total_amount) * 100
                : 0;

            badge(
                card,
                settled ? "Settled" : overdue ? "Overdue" : "Active",
                tone
            );

            details(card);

            progress(card, ratio, "Repayment progress", tone);
        });
    };

    return { renderBudgets, renderSavings, renderBills, renderDebts };
})();

/* --- ui/reports.js --- */
const { analyticsChart, renderAnalytics, generateReport } = (() => {
    const make = (tag, cls, label) => {
        const el = document.createElement(tag);

        el.className = cls;

        if (label !== undefined) {
            el.textContent = label;
        }

        return el;
    };

    // FINANCIAL SUMMARY CARDS

    function metrics(id, records, analytics) {
        const box = $(id);

        if (!box) return;

        const t = totals(records);

        const grid = make("div", "v65-metrics");

        const rate = t.income > 0
            ? (t.balance / t.income * 100).toFixed(1) + "%"
            : "N/A";

        [
            ["Income", money(t.income), "v65-income"],
            ["Expenses", money(t.expenses), "v65-expense"],
            [
                "Net balance",
                money(t.balance),
                t.balance < 0 ? "v65-expense" : "v65-income"
            ],
            analytics
                ? ["Savings rate", rate, ""]
                : ["Transactions", String(records.length), ""]
        ].forEach(([label, amount, tone]) => {

            const tile = make(
                "div",
                "v65-metric " + tone
            );

            tile.append(
                make("span", "", label),
                make("strong", "", amount)
            );

            grid.appendChild(tile);
        });

        box.replaceChildren(grid);
    }

    // PREMIUM CHARTS

    function analyticsChart(id, type, labels, datasets) {

        const canvas = $(id);

        if (!canvas) return;

        const host = canvas.parentElement;

        charts[id]?.destroy();

        delete charts[id];

        host.querySelector(".v65-chart-empty")?.remove();

        const hasData = currentUser && datasets.some(d =>
            Array.isArray(d.data) &&
            d.data.some(n =>
                Number.isFinite(Number(n)) &&
                Number(n) !== 0
            )
        );

        function empty(message) {
            canvas.hidden = true;

            host.appendChild(
                make("div", "v65-chart-empty", message)
            );
        }

        host.querySelector(".chart-values")?.remove();
        if (hasData && !window.Chart) return chartValues(canvas, labels, datasets);
        if (!hasData) {
            return empty(
                !currentUser
                    ? "Sign in to view analytics."
                    : !hasData
                        ? "No matching data for this month."
                        : "Chart unavailable. Refresh to retry."
            );
        }

        canvas.hidden = false;

        const theme = getComputedStyle(document.body);

        const muted =
            theme.getPropertyValue("--muted").trim() ||
            "#667085";

        const border =
            theme.getPropertyValue("--border").trim() ||
            "#dfe4ef";

        const surface =
            theme.getPropertyValue("--surface").trim() ||
            "#ffffff";

        const doughnut = type === "doughnut";

        const colors = [
            "#7950e8",
            "#10b981",
            "#f59e0b",
            "#3b82f6",
            "#ec4899",
            "#64748b",
            "#ef4444"
        ];

        try {
            charts[id] = new window.Chart(canvas, {
                type,

                data: {
                    labels,

                    datasets: datasets.map(d =>
                        doughnut
                            ? {
                                ...d,
                                backgroundColor: labels.map(
                                    (_, i) =>
                                        colors[i % colors.length]
                                ),
                                borderColor: surface,
                                borderWidth: 3,
                                hoverOffset: 5
                            }
                            : {
                                ...d,
                                borderWidth: 2.5,
                                pointRadius: 3,
                                pointHoverRadius: 5,
                                tension: .2
                            }
                    )
                },

                options: {
                    responsive: true,
                    maintainAspectRatio: false,

                    ...(doughnut
                        ? { cutout: "66%" }
                        : {}
                    ),

                    interaction: {
                        mode: doughnut ? "nearest" : "index",
                        intersect: doughnut
                    },

                    plugins: {
                        legend: {
                            position: "bottom",

                            labels: {
                                color: muted,
                                usePointStyle: true,
                                boxWidth: 8,
                                padding: 12
                            }
                        },

                        tooltip: {
                            callbacks: {
                                label: ctx =>
                                    (
                                        doughnut
                                            ? ctx.label
                                            : ctx.dataset.label
                                    ) +
                                    ": " +
                                    money(
                                        doughnut
                                            ? ctx.parsed
                                            : ctx.parsed.y
                                    )
                            }
                        }
                    },

                    ...(doughnut ? {} : {
                        scales: {
                            x: {
                                ticks: {
                                    color: muted,
                                    maxTicksLimit: 6,
                                    maxRotation: 0
                                },
                                grid: {
                                    display: false
                                }
                            },

                            y: {
                                beginAtZero: true,

                                ticks: {
                                    color: muted
                                },

                                grid: {
                                    color: border
                                }
                            }
                        }
                    })
                }
            });

        } catch (error) {
            console.error("Analytics chart:", error);

            empty("Chart unavailable. Refresh to retry.");
        }
    };

    // ANALYTICS LAYOUT

    const analytics = $("analytics");

    const summary = $("analyticsSummary");

    const chartGrid = analytics?.querySelector(".lower-grid");

    if (summary && chartGrid) {
        chartGrid.before(summary);
    }

    [
        [
            "analyticsCategoryChart",
            "Spending by category"
        ],
        [
            "analyticsTrendChart",
            "Income and expenses by date"
        ]
    ].forEach(([id, label]) => {
        const host = $(id)?.parentElement;

        if (!host) return;

        const card = make("div", "v65-chart-card");

        host.before(card);

        card.append(
            make("h3", "", label),
            host
        );
    });

    const reportPeriod = make("p", "v65-report-period");

    $("reportSummary")?.before(reportPeriod);

    // EXPENSE CATEGORY BREAKDOWN

    function categoryList(records) {
        let panel = $("v65Categories");

        if (!panel) {
            panel = make("div", "v65-categories");

            panel.id = "v65Categories";

            analytics?.appendChild(panel);
        }

        const groups = expensesByCategory(records);
        const total = totals(records).expenses;

        panel.hidden = !currentUser || total <= 0;

        panel.replaceChildren();

        if (panel.hidden) return;

        panel.appendChild(
            make("h3", "", "Expense categories")
        );

        [...groups.entries()]
            .sort((a, b) => b[1] - a[1])
            .forEach(([name, amount]) => {

                const row = make("div", "v65-category");

                const line = make("div", "v65-category-line");

                const percent = amount / total * 100;

                line.append(
                    make("span", "", name),

                    make(
                        "strong",
                        "",
                        money(amount) +
                            " - " +
                            percent.toFixed(1) +
                            "%"
                    )
                );

                const track = make("div", "progress-track");

                const fill = make("div", "progress-fill");

                fill.style.width =
                    Math.max(0, Math.min(100, percent)) + "%";

                track.appendChild(fill);

                row.append(line, track);

                panel.appendChild(row);
            });
    }

    function renderAnalytics() {

        const records = currentUser
            ? transactions.filter(t =>
                t.date.startsWith(
                    value("analyticsMonth") || currentMonth()
                )
            )
            : [];

        renderAnalyticsCharts(records);
        if (currentUser) {
            metrics("analyticsSummary", records, true);
        } else {
            text(
                "analyticsSummary",
                "Sign in to view your monthly financial activity."
            );
        }

        categoryList(records);
    };

    $("analyticsMonth")?.addEventListener(
        "change",
        renderAnalytics
    );

    // PROFESSIONAL REPORT GENERATOR

    function setExports(enabled) {
        document.querySelectorAll(
            '#reports [data-action="export-csv"], ' +
            '#reports [data-action="print-report"]'
        ).forEach(button => {
            button.disabled = !enabled;
        });
    }

    function generateReport() {
        const list = $("reportList");

        reportPeriod.textContent = "";

        if (!currentUser) {
            text(
                "reportSummary",
                "Sign in to generate a financial report."
            );

            list?.replaceChildren();

            setExports(false);

            return false;
        }

        try {
            const records = [...getReportRecords()]
                .sort((a, b) =>
                    String(b.date).localeCompare(String(a.date))
                );

            metrics("reportSummary", records, false);

            reportPeriod.textContent =
                (value("reportFrom") || "Any start date") +
                " to " +
                (value("reportTo") || "Any end date");

            renderList("reportList", records, false);

            if (!records.length && list) {
                list.textContent =
                    "No transactions in this date range.";
            }

            setExports(records.length > 0);

            return records.length > 0;

        } catch (error) {

            text(
                "reportSummary",
                "Select a valid date range."
            );

            list?.replaceChildren();

            setExports(false);

            notify(error.message);

            return false;
        }
    };

    document.querySelectorAll(
        '[data-action="generate-report"]'
    ).forEach(button => {

        button.addEventListener("click", generateReport);
    });

    ["reportFrom", "reportTo"].forEach(id =>
        on(id, "change", generateReport)
    );

    return { analyticsChart, renderAnalytics, generateReport };
})();

/* --- ui/tools.js --- */
const { renderAssistant, renderNotifications } = (() => {
    function el(tag, cls, label) {
        const item = document.createElement(tag);

        item.className = cls;

        if (label !== undefined) {
            item.textContent = label;
        }

        return item;
    }

    function link(label, page) {
        const button = el("button", "v66-link", label);

        button.type = "button";

        button.addEventListener("click", () =>
            openPage(page)
        );

        return button;
    }

    function empty(id, message, action, page) {
        const list = $(id);

        if (!list) return;

        const card = el("div", "v66-empty");

        card.appendChild(el("strong", "", message));

        if (action && page) {
            card.appendChild(link(action, page));
        }

        list.replaceChildren(card);
    }

    // PROFESSIONAL SMART ASSISTANT

    function renderAssistant() {
        renderAssistantRows();

        if (!currentUser) {
            return empty(
                "assistantInsights",
                "Sign in to view your personal insights."
            );
        }

        $("assistantInsights")?.querySelectorAll(
            ".module-card"
        ).forEach(card => {

            const h = card.querySelector("h3");
            const p = card.querySelector("p");

            if (!h || !p) return;

            const message = p.textContent;

            let label = "Spending review";
            let tone = "v66-info";
            let page = "expenses";

            if (message.startsWith("Start adding")) {
                label = "Get started";
                page = "transactions";
            }

            else if (
                message.startsWith("Your expenses exceed")
            ) {
                label = "Negative cash flow";
                tone = "v66-danger";
            }

            else if (
                message.startsWith("Your monthly savings rate")
            ) {
                label = "Savings rate";
                page = "analytics";
            }

            else if (
                message.startsWith("You have retained")
            ) {
                label = "Positive savings";
                tone = "v66-good";
                page = "analytics";
            }

            else if (
                message.startsWith("Your highest spending")
            ) {
                label = "Top spending category";
                page = "analytics";
            }

            else if (
                message.startsWith("You have used") ||
                message.startsWith("Create a monthly budget")
            ) {
                label = "Budget overview";
                page = "budgets";
            }

            h.textContent = label;

            card.classList.add("v66-insight", tone);

            card.appendChild(
                link("View details", page)
            );
        });
    };

    // SMART NOTIFICATION CENTER

    function renderNotifications() {
        renderReminderRows();
        $("notificationDot").hidden=!currentUser||!notificationsEnabled||!$("notificationList").querySelector(".module-card");

        const list = $("notificationList");

        if (!list) return;

        $("v66ReminderCount")?.remove();

        if (!currentUser) {
            return empty(
                "notificationList",
                "Sign in to view reminders."
            );
        }

        if (!notificationsEnabled) {
            return empty(
                "notificationList",
                "Notifications are disabled.",
                "Open settings",
                "settings"
            );
        }

        const cards = [
            ...list.querySelectorAll(".module-card")
        ];

        const title = el(
            "p",
            "v66-reminder-count",
            cards.length +
                (cards.length === 1
                    ? " active reminder"
                    : " active reminders")
        );

        title.id = "v66ReminderCount";

        list.before(title);

        if (!cards.length) {
            return empty(
                "notificationList",
                "No active reminders."
            );
        }

        const mappings = {
            "Overdue Bill": [
                "v66-danger", "bills", 0
            ],

            "Budget Limit Reached": [
                "v66-danger", "budgets", 0
            ],

            "Budget Warning": [
                "v66-warning", "budgets", 1
            ],

            "Upcoming Bill": [
                "v66-warning", "bills", 1
            ],

            "Debt Reminder": [
                "v66-warning", "debts", 1
            ],

            "Recurring Reminder": [
                "v66-info", "recurring", 2
            ]
        };

        cards.map(card => {
            const heading =
                card.querySelector("h3")?.textContent;

            const [tone, page, priority] =
                mappings[heading] ||
                ["v66-info", "notifications", 2];

            card.style.borderLeft = "";

            card.classList.add("v66-insight", tone);

            if (page !== "notifications") {
                card.appendChild(
                    link("Open module", page)
                );
            }

            return { card, priority };

        }).sort(
            (a, b) => a.priority - b.priority

        ).forEach(({ card }) => {
            list.appendChild(card);
        });
    };

    // ADVANCED CALCULATOR RESULTS

    const form = $("calculatorForm");
    const resultBox = $("calculatorResult");

    function renderProjection() {

        if (!resultBox) return;

        resultBox.replaceChildren();

        try {
            const type = value("calculatorType");

            const principal = Number(
                value("calcPrincipal")
            );

            const rate = Number(
                value("calcRate")
            );

            const months = Number(
                value("calcMonths")
            );

            const result = calculateFinanceProjection(
                type,
                principal,
                rate,
                months
            );

            const mainKey = type === "loan"
                ? "Monthly installment"
                : type === "savings"
                    ? "Estimated future savings"
                    : "Estimated future value";

            const primary = el(
                "span",
                "v66-calc-main"
            );

            primary.append(
                el("span", "", mainKey),
                el("strong", "", money(result[mainKey]))
            );

            const grid = el(
                "span",
                "v66-calc-grid"
            );

            Object.entries(result)
                .filter(([key]) => key !== mainKey)
                .forEach(([key, amount]) => {

                    const tile = el(
                        "span",
                        "v66-calc-tile"
                    );

                    tile.append(
                        el("span", "", key),

                        el(
                            "strong",
                            "",
                            money(amount)
                        )
                    );

                    grid.appendChild(tile);
                });

            const base = type === "savings"
                ? result["Total contributions"]
                : principal;

            const gain = type === "loan"
                ? result["Estimated interest"]
                : result["Estimated growth"];

            const total = base + gain;

            const pct = total > 0
                ? Math.max(
                    0,
                    Math.min(100, base / total * 100)
                )
                : 100;

            const bar = el(
                "span",
                "v66-calc-bar"
            );

            const start = el(
                "span",
                "v66-calc-base"
            );

            start.style.width = pct + "%";

            bar.appendChild(start);

            const labels = el(
                "span",
                "v66-calc-legend"
            );

            labels.append(

                el(
                    "span",
                    "",
                    (type === "savings"
                        ? "Contributions"
                        : "Principal"
                    ) + ": " + money(base)
                ),

                el(
                    "span",
                    "",
                    (
                        type === "loan"
                            ? "Interest"
                            : "Growth"
                    ) + ": " + money(gain)
                )
            );

            const note = el(
                "span",
                "v66-calc-note",

                (
                    type === "savings"
                        ? "Contributions at each month's end. "
                        : ""
                ) +

                "Fixed rate and monthly compounding. " +
                "Estimates only; fees and taxes are not included."
            );

            resultBox.append(
                primary,
                grid,
                bar,
                labels,
                note
            );

        } catch (error) {
            resultBox.appendChild(
                el(
                    "span",
                    "v66-calc-error",
                    error.message
                )
            );
        }
    }

    form?.addEventListener("submit", event => {

        event.preventDefault();

        renderProjection();

    });

    form?.addEventListener("input", () => {
        resultBox?.replaceChildren();
    });

    return { renderAssistant, renderNotifications };
})();

/* --- ui/account.js --- */
const renderRecurring = (() => {
    const make = (tag, cls, label) => {
        const el = document.createElement(tag);

        el.className = cls;

        if (label !== undefined) {
            el.textContent = label;
        }

        return el;
    };

    // RECURRING TRANSACTION WORKSPACE

    const form = $("recurringForm");
    const list = $("recurringList");

    const summary = make(
        "div",
        "v67-schedule-summary"
    );

    const panel = make(
        "details",
        "v64-form-panel"
    );

    const explanation = make(
        "p",
        "v67-note",
        "Schedule reminders for recurring income and expenses. Records are not posted automatically."
    );

    if (form && list) {

        form.before(
            explanation,
            summary,
            panel
        );

        panel.append(
            make(
                "summary",
                "v64-form-toggle",
                "+ Create recurring schedule"
            ),
            form
        );

        const save = form.querySelector(
            'button[type="submit"]'
        );

        if (save) {
            save.textContent = "Save schedule";
        }

        list.classList.add("v67-schedule-grid");
    }

    function renderRecurring() {
        renderScheduleRows();

        if (!list) return;

        summary.hidden = !currentUser;
        summary.replaceChildren();

        if (currentUser) {

            const active = recurringRecords.filter(
                r => r.active
            );

            [
                [
                    "Active",
                    active.length,
                    "v66-good"
                ],

                [
                    "Due now",
                    active.filter(
                        r => r.next_date <= today()
                    ).length,
                    "v66-warning"
                ],

                [
                    "Paused",
                    recurringRecords.length - active.length,
                    "v66-info"
                ]

            ].forEach(([label, count, tone]) => {

                const tile = make(
                    "div",
                    "v67-count " + tone
                );

                tile.append(
                    make("span", "", label),
                    make("strong", "", String(count))
                );

                summary.appendChild(tile);
            });
        }

        if (!currentUser || !recurringRecords.length) {

            const box = make("div", "v66-empty");

            const action = make(
                "button",
                "secondary-button",
                currentUser
                    ? "Create schedule"
                    : "Sign in"
            );

            action.type = "button";

            action.onclick = () => {

                if (!currentUser) {
                    return $("authOpen")?.click();
                }

                panel.open = true;

                form?.querySelector("input")?.focus();
            };

            box.append(

                make(
                    "strong",
                    "",
                    currentUser
                        ? "No recurring schedules yet."
                        : "Sign in to view schedules."
                ),

                action
            );

            list.replaceChildren(box);

            return;
        }

        list.querySelectorAll(
            ".module-card"
        ).forEach((card, i) => {

            const r = recurringRecords[i];

            if (!r) return;

            const h = card.querySelector("h3");

            const status = !r.active
                ? "Paused"
                : r.next_date <= today()
                    ? "Due"
                    : "Active";

            const tone = !r.active
                ? "v64-primary"
                : status === "Due"
                    ? "v64-warning"
                    : "v64-good";

            h?.after(
                make(
                    "span",
                    "v64-badge " + tone,
                    status
                )
            );

            const body = make(
                "div",
                "v64-details"
            );

            [
                ["Amount", money(r.amount)],
                [
                    "Type",
                    r.type === "income"
                        ? "Income"
                        : "Expense"
                ],
                ["Category", r.category],
                ["Frequency", r.frequency],
                ["Next date", r.next_date]

            ].forEach(([label, val]) => {

                const cell = make(
                    "div",
                    "v64-detail"
                );

                cell.append(
                    make("span", "", label),
                    make(
                        "strong",
                        "",
                        String(val || "")
                    )
                );

                body.appendChild(cell);
            });

            card.querySelectorAll(
                ":scope > p"
            ).forEach(p => p.remove());

            card.querySelector(
                ".module-actions"
            )?.before(body);
        });
    };

    // PREMIUM ACCOUNT PROFILE

    const email = $("profileEmail");

    if (email) {

        const profileCard = make(
            "div",
            "v67-profile"
        );

        const icon = make(
            "span",
            "v67-avatar"
        );

        icon.setAttribute(
            "aria-hidden",
            "true"
        );

        const info = make(
            "div",
            "v67-profile-info"
        );

        const title = make(
            "strong",
            "",
            "Personal account"
        );

        const status = make(
            "span",
            "v67-profile-status"
        );

        email.before(profileCard);

        info.append(
            title,
            email,
            status
        );

        profileCard.append(
            icon,
            info
        );

        const button = make(
            "button",
            "secondary-button"
        );

        button.type = "button";

        button.onclick = () => {
            $("authOpen")?.click();
        };

        profileCard.appendChild(button);

        function refreshProfile() {

            const signedIn = Boolean(currentUser);

            icon.textContent = signedIn
                ? (currentUser.email || "U")
                    .slice(0, 2)
                    .toUpperCase()
                : "U";

            status.textContent = signedIn
                ? "Signed in"
                : "Guest mode";

            button.textContent = signedIn
                ? window.SFT_DEMO ? "Reset demo" : "Logout"
                : "Sign in";
        }

        new MutationObserver(
            refreshProfile
        ).observe(email, {
            childList: true,
            characterData: true,
            subtree: true
        });

        refreshProfile();

        if ($("profileName")) {
            $("profileName").maxLength = 100;
        }

        const save = $("profileForm")?.querySelector(
            'button[type="submit"]'
        );

        if (save) {
            save.textContent = "Save profile";
        }
    }

    // PROFESSIONAL SETTINGS

    const settings = $("settings");

    const settingsForm = $("settingsForm");

    if (settings && settingsForm) {

        settingsForm.before(
            make(
                "h3",
                "v67-section-title",
                "Preferences"
            )
        );

        const save = settingsForm.querySelector(
            'button[type="submit"]'
        );

        if (save) {
            save.textContent = "Save preferences";
        }

        const backup = settings.querySelector(
            ".setting-row"
        );

        if (backup) {

            const group = make(
                "div",
                "v67-settings-card"
            );

            backup.before(group);

            group.append(

                make(
                    "h3",
                    "",
                    "Backup and restore"
                ),

                make(
                    "p",
                    "v67-note",
                    "Backups contain private financial data. Keep the JSON file somewhere safe. Restore only a backup from your own account."
                ),

                backup
            );
        }

        const reset = settings.querySelector(
            '[data-action="reset-password"]'
        );

        if (reset) {

            const group = make(
                "div",
                "v67-settings-card"
            );

            reset.before(group);

            group.append(

                make(
                    "h3",
                    "",
                    "Account security"
                ),

                make(
                    "p",
                    "v67-note",
                    "Request a recovery link by email to change your password."
                ),

                reset
            );
        }

        const legacy = settings.querySelector(
            '[data-action="import-legacy"]'
        );

        if (legacy?.disabled) {
            legacy.hidden = true;
        }
    }

    return renderRecurring;
})();

/* --- features/calendar.js --- */
const renderCalendar = (() => {
    const page = $("calendar");

    if (!page) return;

    const make = (tag, cls, label) => {
        const item = document.createElement(tag);

        item.className = cls;

        if (label !== undefined) {
            item.textContent = label;
        }

        return item;
    };

    const dateKey = (year, month, day) =>
        String(year).padStart(4, "0") + "-" +
        String(month + 1).padStart(2, "0") + "-" +
        String(day).padStart(2, "0");

    let month = new Date();

    month = new Date(
        month.getFullYear(),
        month.getMonth(),
        1
    );

    let selected = today();

    let eventsByDate = new Map();

    // COLLECT ACTUAL FINANCIAL EVENTS

    function collectEvents(prefix) {

        const map = new Map();

        function add(
            date,
            title,
            amount,
            kind,
            description,
            destination
        ) {
            if (
                typeof date !== "string" ||
                !date.startsWith(prefix + "-")
            ) return;

            const key = date.slice(0, 10);

            const items = map.get(key) || [];

            items.push({
                title,
                amount: Number(amount),
                kind,
                description,
                destination
            });

            map.set(key, items);
        }

        transactions.forEach(t => {

            if (!["income", "expense"].includes(t.type)) {
                return;
            }

            add(
                t.date,
                t.title,
                t.amount,
                t.type,
                t.category,
                "transactions"
            );
        });

        bills.filter(
            b => b.status !== "paid"
        ).forEach(b => {

            add(
                b.due_date,
                b.title,
                b.amount,
                "reminder",
                "Unpaid bill",
                "bills"
            );
        });

        debts.forEach(d => {

            const balance =
                subtractMoney(d.total_amount, d.paid_amount);

            if (balance > 0) {

                add(
                    d.due_date,
                    d.title,
                    balance,
                    "reminder",

                    d.type === "lent"
                        ? "Loan receivable"
                        : "Loan repayment",

                    "debts"
                );
            }
        });

        recurringRecords.filter(
            r => r.active
        ).forEach(r => {

            add(
                r.next_date,
                r.title,
                r.amount,
                "reminder",
                "Recurring " + r.type + " reminder",
                "recurring"
            );
        });

        return map;
    }

    // SELECTED DATE DETAILS

    function renderDetails() {

        const host = $("calDetails");

        host.replaceChildren();

        const date = new Date(
            selected + "T00:00:00"
        );

        host.appendChild(
            make(
                "h3",
                "",
                date.toLocaleDateString("en-PK", {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    year: "numeric"
                })
            )
        );

        const events =
            eventsByDate.get(selected) || [];

        if (!events.length) {

            host.appendChild(
                make(
                    "p",
                    "v68-empty",
                    "No financial activity scheduled or recorded."
                )
            );

            return;
        }

        const summary = make(
            "div",
            "v68-summary"
        );

        const income = events.filter(
            e => e.kind === "income"
        ).reduce(
            (s, e) => addMoney(s, e.amount),
            0
        );

        const expense = events.filter(
            e => e.kind === "expense"
        ).reduce(
            (s, e) => addMoney(s, e.amount),
            0
        );

        [
            ["Income", money(income), "v68-income"],

            ["Expenses", money(expense), "v68-expense"],

            [
                "Reminders",

                String(
                    events.filter(
                        e => e.kind === "reminder"
                    ).length
                ),

                "v68-reminder"
            ]

        ].forEach(([label, amount, tone]) => {

            const tile = make(
                "div",
                "v68-stat " + tone
            );

            tile.append(
                make("span", "", label),
                make("strong", "", amount)
            );

            summary.appendChild(tile);
        });

        host.appendChild(summary);

        events.forEach(e => {

            const button = make(
                "button",
                "v68-event v68-" + e.kind
            );

            button.type = "button";

            const copy = make(
                "span",
                "v68-event-copy"
            );

            copy.append(

                make(
                    "strong",
                    "",
                    e.title || "Untitled"
                ),

                make(
                    "small",
                    "",
                    e.description || e.kind
                )
            );

            button.append(
                copy,

                make(
                    "strong",
                    "v68-amount",

                    (
                        e.kind === "income"
                            ? "+ "
                            : e.kind === "expense"
                                ? "- "
                                : ""
                    ) + money(e.amount)
                )
            );

            button.onclick = () =>
                openPage(e.destination);

            host.appendChild(button);
        });
    }

    // CALENDAR GRID

    function renderCalendar() {

        const guest = !currentUser;

        $("calGuest").hidden = !guest;

        $("calWorkspace").hidden = guest;

        if (guest) {

            eventsByDate.clear();

            $("calDays").replaceChildren();

            $("calDetails").replaceChildren();

            $("calMonthTitle").textContent = "";

            return;
        }

        const year = month.getFullYear();
        const m = month.getMonth();

        const prefix = dateKey(
            year,
            m,
            1
        ).slice(0, 7);

        if (!selected.startsWith(prefix + "-")) {
            selected = dateKey(year, m, 1);
        }

        eventsByDate = collectEvents(prefix);

        $("calMonthTitle").textContent =
            month.toLocaleDateString("en-PK", {
                month: "long",
                year: "numeric"
            });

        const grid = $("calDays");

        grid.replaceChildren();

        const offset =
            (month.getDay() + 6) % 7;

        const days =
            new Date(year, m + 1, 0).getDate();

        for (let i = 0; i < offset; i++) {

            grid.appendChild(
                make("span", "v68-blank")
            );
        }

        for (let d = 1; d <= days; d++) {

            const key = dateKey(year, m, d);

            const entries =
                eventsByDate.get(key) || [];

            const button = make(
                "button",
                "v68-day"
            );

            button.type = "button";

            button.dataset.date = key;

            button.classList.toggle(
                "v68-today",
                key === today()
            );

            button.classList.toggle(
                "v68-selected",
                key === selected
            );

            button.setAttribute(
                "aria-pressed",
                String(key === selected)
            );

            button.setAttribute(
                "aria-label",
                key + ", " +
                entries.length +
                " financial events"
            );

            button.appendChild(
                make(
                    "span",
                    "v68-day-num",
                    String(d)
                )
            );

            const dots = make(
                "span",
                "v68-dots"
            );

            dots.setAttribute(
                "aria-hidden",
                "true"
            );

            ["income", "expense", "reminder"]
                .forEach(kind => {

                    if (
                        entries.some(
                            e => e.kind === kind
                        )
                    ) {
                        dots.appendChild(
                            make(
                                "i",
                                "v68-" + kind
                            )
                        );
                    }
                });

            button.appendChild(dots);

            button.onclick = () => {

                selected = key;

                grid.querySelectorAll(
                    ".v68-day"
                ).forEach(cell => {

                    const active =
                        cell.dataset.date === selected;

                    cell.classList.toggle(
                        "v68-selected",
                        active
                    );

                    cell.setAttribute(
                        "aria-pressed",
                        String(active)
                    );
                });

                renderDetails();
            };

            grid.appendChild(button);
        }

        renderDetails();
    }

    // MONTH NAVIGATION

    function step(n) {

        month = new Date(
            month.getFullYear(),
            month.getMonth() + n,
            1
        );

        selected = dateKey(
            month.getFullYear(),
            month.getMonth(),
            1
        );

        renderCalendar();
    }

    on("calPrev", "click", () => step(-1));

    on("calNext", "click", () => step(1));

    on("calToday", "click", () => {

        const now = new Date();

        month = new Date(
            now.getFullYear(),
            now.getMonth(),
            1
        );

        selected = today();

        renderCalendar();
    });

    on("calSignIn", "click", () =>
        $("authOpen")?.click()
    );

    // APPLICATION INTEGRATION

    return renderCalendar;
})();

/* --- features/comparison.js --- */
const renderComparison = (() => {
    const page = $("comparison");
    const input = $("cmpMonth");

    if (!page || !input) return;

    function make(tag, cls, label) {

        const el = document.createElement(tag);

        el.className = cls;

        if (label !== undefined) {
            el.textContent = label;
        }

        return el;
    }

    // ACCURATE COMPARISON PERIODS

    function periods(monthKey, nowKey) {

        const valid =
            /^\d{4}-(0[1-9]|1[0-2])$/.test(monthKey);

        if (
            !valid ||
            monthKey < "1900-02" ||
            monthKey > nowKey.slice(0, 7)
        ) {
            throw new Error(
                "Select a valid past or current month."
            );
        }

        const [year, month] =
            monthKey.split("-").map(Number);

        const previousDate = new Date(
            year,
            month - 2,
            1
        );

        const previousKey =
            previousDate.getFullYear() + "-" +
            String(previousDate.getMonth() + 1)
                .padStart(2, "0");

        const partial =
            monthKey === nowKey.slice(0, 7);

        const selectedDays =
            new Date(year, month, 0).getDate();

        const previousDays =
            new Date(year, month - 1, 0).getDate();

        const day = Number(
            nowKey.slice(8, 10)
        );

        const cutoff = partial
            ? day
            : selectedDays;

        const previousCutoff = partial
            ? Math.min(day, previousDays)
            : previousDays;

        const end = (key, d) =>
            key + "-" +
            String(d).padStart(2, "0");

        return {

            selected: [
                monthKey + "-01",
                end(monthKey, cutoff)
            ],

            previous: [
                previousKey + "-01",
                end(previousKey, previousCutoff)
            ],

            partial
        };
    }

    function within(rows, range) {

        return rows.filter(t =>
            typeof t.date === "string" &&
            t.date.slice(0, 10) >= range[0] &&
            t.date.slice(0, 10) <= range[1]
        );
    }

    const round = n =>
        Math.round(n * 100) / 100;

    function change(
        current,
        previous,
        percent = true
    ) {

        const delta = round(current - previous);

        if (!delta) return "No change";

        let label =
            (delta > 0 ? "Up " : "Down ") +
            money(Math.abs(delta));

        if (
            percent &&
            previous > 0 &&
            current >= 0
        ) {
            label += " (" +
                Math.abs(
                    delta / previous * 100
                ).toFixed(1) +
                "%)";
        }

        else if (
            percent &&
            previous === 0 &&
            current > 0
        ) {
            label += " (new activity)";
        }

        return label;
    }

    // SUMMARY CARDS

    function metric(
        title,
        current,
        previous,
        delta,
        tone
    ) {

        const card = make(
            "div",
            "v69-metric"
        );

        card.append(

            make("span", "v69-label", title),

            make("strong", "v69-value", current),

            make(
                "small",
                "v69-prior",
                "Previous: " + previous
            ),

            make(
                "span",
                "v69-change " + tone,
                delta
            )
        );

        return card;
    }

    function rates(t) {

        return t.income > 0
            ? t.balance / t.income * 100
            : null;
    }

    function rateText(rate) {

        return rate === null
            ? "N/A"
            : rate.toFixed(1) + "%";
    }

    // CATEGORY ANALYSIS

    function spending(rows) {

        const map = new Map();

        rows.filter(
            t => t.type === "expense"
        ).forEach(t => {

            const category =
                t.category || "Uncategorized";

            map.set(
                category,

                addMoney(map.get(category) || 0, t.amount)
            );
        });

        return map;
    }

    function categories(current, previous) {

        const host = $("cmpCategories");

        host.replaceChildren(
            make(
                "h3",
                "",
                "Spending by category"
            )
        );

        const a = spending(current);
        const b = spending(previous);

        const names = [
            ...new Set([
                ...a.keys(),
                ...b.keys()
            ])
        ];

        if (!names.length) {

            host.appendChild(
                make(
                    "p",
                    "v69-empty",
                    "No expenses recorded in either period."
                )
            );

            return;
        }

        const rows = names.map(name => ({

            name,

            a: a.get(name) || 0,

            b: b.get(name) || 0
        }));

        rows.sort((x, y) =>
            Math.abs(y.a - y.b) -
            Math.abs(x.a - x.b)
        );

        const max = rows.reduce(
            (m, r) =>
                Math.max(m, r.a, r.b),
            1
        );

        rows.forEach(r => {

            const card = make(
                "div",
                "v69-category"
            );

            const heading = make(
                "div",
                "v69-category-heading"
            );

            heading.append(

                make("strong", "", r.name),

                make(
                    "span",
                    "",
                    change(r.a, r.b)
                )
            );

            card.appendChild(heading);

            [

                ["Selected", r.a, "v69-bar-current"],

                ["Previous", r.b, "v69-bar-previous"]

            ].forEach(([name, amount, cls]) => {

                const label = make(
                    "div",
                    "v69-bar-label"
                );

                label.append(
                    make("span", "", name),

                    make(
                        "strong",
                        "",
                        money(amount)
                    )
                );

                const track = make(
                    "div",
                    "v69-bar-track"
                );

                const fill = make(
                    "div",
                    cls
                );

                fill.style.width = Math.max(
                    0,
                    Math.min(
                        100,
                        amount / max * 100
                    )
                ) + "%";

                track.appendChild(fill);

                card.append(label, track);
            });

            host.appendChild(card);
        });
    }

    // MAIN COMPARISON RENDERER

    function renderComparison() {

        const guest = !currentUser;

        $("cmpGuest").hidden = !guest;

        $("cmpWorkspace").hidden = guest;

        const host = $("cmpMetrics");

        host.replaceChildren();

        $("cmpCategories").replaceChildren();

        $("cmpPeriod").textContent = "";

        if (guest) return;

        input.max = currentMonth();

        if (!input.value) {
            input.value = currentMonth();
        }

        let range;

        try {
            range = periods(input.value, today());
        }

        catch (error) {

            $("cmpPeriod").textContent =
                error.message;

            return;
        }

        const selected = within(
            transactions,
            range.selected
        );

        const previous = within(
            transactions,
            range.previous
        );

        const a = totals(selected);
        const b = totals(previous);

        const r1 = rates(a);
        const r2 = rates(b);

        const rateChange =
            r1 === null || r2 === null
                ? "Not comparable"
                : (r1 - r2 > 0 ? "+" : "") +
                    (r1 - r2).toFixed(1) +
                    " percentage points";

        $("cmpPeriod").textContent =

            range.selected.join(" to ") +

            " vs " +

            range.previous.join(" to ") +

            (range.partial
                ? " | Month-to-date"
                : " | Full months"
            ) +

            " | Records: " +

            selected.length +

            " vs " +

            previous.length;

        host.append(

            metric(
                "Income",
                money(a.income),
                money(b.income),
                change(a.income, b.income),
                a.income > b.income
                    ? "v69-good"
                    : ""
            ),

            metric(
                "Expenses",
                money(a.expenses),
                money(b.expenses),
                change(a.expenses, b.expenses),
                a.expenses > b.expenses
                    ? "v69-danger"
                    : ""
            ),

            metric(
                "Net balance",
                money(a.balance),
                money(b.balance),
                change(
                    a.balance,
                    b.balance,
                    false
                ),

                a.balance > b.balance
                    ? "v69-good"
                    : a.balance < b.balance
                        ? "v69-danger"
                        : ""
            ),

            metric(
                "Savings rate",
                rateText(r1),
                rateText(r2),
                rateChange,
                ""
            )
        );

        if (!selected.length || !previous.length) {

            host.appendChild(
                make(
                    "p",
                    "v69-empty",
                    "One or both periods have no recorded transactions. Comparison reflects recorded data only."
                )
            );
        }

        categories(selected, previous);
    }

    input.value = currentMonth();

    on(
        "cmpMonth",
        "change",
        renderComparison
    );

    on("cmpCurrent", "click", () => {

        input.value = currentMonth();

        renderComparison();
    });

    on("cmpSignIn", "click", () =>
        $("authOpen")?.click()
    );

    return renderComparison;
})();

/* --- features/allowance.js --- */
const renderDailySpending = (() => {
    const dashboard = $("dashboard");
    const anchor = $("insightPanels");

    if (!dashboard || !anchor) return;
    if ($("v72DailySpending")) return;

    const card = document.createElement("section");

    card.id = "v72DailySpending";
    card.className = "v72-daily-card";

    card.innerHTML = `
        <div class="v72-header">
            <div>
                <h3>Smart Daily Spending</h3>
                <p>Your monthly budget allowance</p>
            </div>
            <span class="v72-status" id="v72Status">
                Budget planner
            </span>
        </div>

        <div id="v72Metrics" hidden>
            <div class="v72-allowance">
                <span>Estimated daily allowance</span>
                <strong id="v72DailyAmount">--</strong>
            </div>

            <div class="v72-progress">
                <div id="v72Progress"></div>
            </div>

            <div class="v72-stats">
                <div>
                    <span>Monthly budget</span>
                    <strong id="v72Budget">--</strong>
                </div>
                <div>
                    <span>Remaining budget</span>
                    <strong id="v72Remaining">--</strong>
                </div>
                <div>
                    <span>Days remaining</span>
                    <strong id="v72Days">--</strong>
                </div>
            </div>
        </div>

        <p id="v72Message" aria-live="polite"></p>

        <button type="button" id="v72BudgetButton">
            Manage monthly budget
        </button>
    `;

    anchor.append(card);

    function emptyState(status, message, button) {
        card.dataset.state = "empty";

        $("v72Metrics").hidden = true;
        for (const id of ["v72DailyAmount","v72Budget","v72Remaining","v72Days"]) text(id, "—");
        $("v72Progress").style.width = "0%";

        text("v72Status", status);
        text("v72Message", message);
        text("v72BudgetButton", button);
    }

    function renderDailySpending() {
        if (!currentUser) {
            emptyState(
                "Guest mode",
                "Sign in to calculate your daily allowance.",
                "Sign in"
            );
            return;
        }

        if (
            ledgerStatus !== "ready"
        ) {
            emptyState(
                "Awaiting data",
                "Daily allowance is available after records load.",
                "Manage monthly budget"
            );
            return;
        }

        const result = getDailyLimit(
            transactions,
            budgets,
            today()
        );

        if (!result) {
            emptyState(
                "Budget required",
                "Create an Overall budget for the current month.",
                "Set monthly budget"
            );
            return;
        }

        $("v72Metrics").hidden = false;

        const used = Math.max(
            0,
            Math.min(
                100,
                result.expenses / result.budget * 100
            )
        );

        card.dataset.state =
            result.remaining <= 0
                ? "danger"
                : used >= 80
                    ? "warning"
                    : "success";

        text("v72DailyAmount", money(result.daily));
        text("v72Budget", money(result.budget));
        text("v72Remaining", money(result.remaining));
        text("v72Days", result.days + (result.days === 1 ? " day" : " days"));

        $("v72Progress").style.width = used + "%";

        text(
            "v72Status",
            result.remaining < 0
                ? "Budget exceeded"
                : result.remaining === 0
                    ? "Budget exhausted"
                    : used >= 80
                        ? "Near budget limit"
                        : "Within budget"
        );

        text(
            "v72Message",
            result.remaining <= 0
                ? "No budget allowance remains this month."
                : "Based on your remaining budget divided by remaining days, including today. Estimate only."
        );

        text("v72BudgetButton", "Manage monthly budget");
    }

    on("v72BudgetButton", "click", () => {
        if (!currentUser) {
            $("authOpen")?.click();
            return;
        }

        openPage("budgets");

        if ($("budgetMonth")) {
            $("budgetMonth").value = currentMonth();
        }

        if ($("budgetCategory")) {
            $("budgetCategory").value = "Overall";
        }

        const input = $("budgetLimit");
        const panel = input?.closest("details");
        if (panel) panel.open = true;
        input?.focus();
    });

    return renderDailySpending;
})();

/* --- features/student.js --- */
const renderStudent = (() => {
    const heading = $("budgets")?.querySelector(".section-heading");
    if (!heading || $("v73Planner")) return;

    const categories = [
        "Hostel Rent",
        "Food",
        "Transport",
        "Education",
        "Internet",
        "Personal"
    ];

    const card = document.createElement("section");

    card.id = "v73Planner";
    card.className = "v73-planner";

    card.innerHTML = `
        <div class="v73-hero">
            <h3>Student & Hostel Budget Planner</h3>
            <p>Plan your monthly pocket money and living expenses.</p>
        </div>

        <form id="v73Form">

            <div class="v73-grid">

                <label>Month
                    <input id="v73Month" type="month" required>
                </label>

                <label>Pocket money (PKR)
                    <input id="v73Funds" type="number"
                        min="0.01" step="0.01"
                        max="999999999999.99" required>
                </label>

                ${categories.map((category, i) => `
                    <label>${category} (PKR)
                        <input id="v73Amount${i}"
                            type="number"
                            min="0"
                            max="999999999999.99"
                            step="0.01"
                            placeholder="0">
                    </label>
                `).join("")}

            </div>

            <div class="v73-summary">
                <div>
                    <span>Planned expenses</span>
                    <strong id="v73Total">Rs. 0</strong>
                </div>

                <div>
                    <span>Unallocated funds</span>
                    <strong id="v73Reserve">Rs. 0</strong>
                </div>
            </div>

            <div class="v73-track">
                <div id="v73Progress"></div>
            </div>

            <p id="v73Message" aria-live="polite"></p>

            <div class="v73-actions">
                <button type="button"
                    class="secondary-button"
                    id="v73Load">
                    Load saved plan
                </button>

                <button type="submit"
                    class="add-button"
                    id="v73Save">
                    Save monthly plan
                </button>
            </div>

            <p id="v73Result" aria-live="polite"></p>
        </form>
    `;

    heading.after(card);

    const form = $("v73Form");
    const month = $("v73Month");
    const funds = $("v73Funds");

    const inputs = categories.map(
        (_, i) => $("v73Amount" + i)
    );

    month.value = currentMonth();

    let busy = false;
    let lastUser = currentUser?.id || null;

    const connected = () =>
        !!currentUser &&
        ledgerStatus === "ready";

    const validMonth = () =>
        /^\d{4}-(0[1-9]|1[0-2])$/.test(month.value) &&
        month.value >= "1900-01" &&
        month.value <= "2100-12";

    function calculate() {

        const read = input => {

            const amount = formAmount(input.value || 0);

            if (!Number.isFinite(amount) ||
                amount < 0 ||
                amount > 999999999999.99) {

                throw new Error("Enter valid amounts.");
            }

            return Math.round(amount * 100);
        };

        const available = read(funds);

        const allocations = inputs.map(read);

        const total = allocations.reduce(
            (a, b) => a + b, 0
        );

        return {
            available,
            allocations,
            total,
            reserve: available - total
        };
    }

    function saved(category) {
        return budgets.find(b =>
            b.category === category &&
            String(b.month).slice(0, 7) === month.value
        );
    }

    function render() {

        let p;

        try {
            p = calculate();
        } catch (error) {
            text("v73Message", error.message);
            $("v73Save").disabled = true;
            return;
        }

        text("v73Total", money(p.total / 100));
        text("v73Reserve", money(p.reserve / 100));

        card.dataset.state =
            p.reserve < 0 ? "danger" : "normal";

        $("v73Progress").style.width = (
            p.available
                ? Math.min(100, p.total / p.available * 100)
                : p.total ? 100 : 0
        ) + "%";

        text(
            "v73Message",
            p.reserve < 0
                ? "Warning: Your plan exceeds your pocket money."
                : !connected()
                    ? "Sign in to save your monthly plan."
                    : "Your plan is within your monthly allowance."
        );

        $("v73Load").disabled =
            busy || !connected() || !validMonth();

        $("v73Save").disabled =
            busy || !connected() || !validMonth() ||
            p.available <= 0 || p.total <= 0 || p.reserve < 0;
    }

    form.addEventListener("input", render);

    $("v73Load").addEventListener("click", () => {

        if (!connected() || busy) return;

        funds.value = saved("Overall")?.amount || "";

        inputs.forEach((input, i) => {
            input.value = saved(categories[i])?.amount || "";
        });

        render();

        text("v73Result", "Saved monthly plan loaded.");
    });

    form.addEventListener("submit", async event => {

        event.preventDefault();

        if (!connected() || busy ||
            !validMonth() || !form.reportValidity()) return;

        let p;

        try {
            p = calculate();
        } catch (error) {
            text("v73Result", error.message);
            return;
        }

        if (p.available <= 0 || p.total <= 0 ||
            p.reserve < 0) return;

        if (categories.some((category, i) =>
            p.allocations[i] === 0 && saved(category))) {

            text("v73Result",
                "Remove unused existing category budgets from the budget list first.");

            return;
        }

        const userId = currentUser.id;
        const version = sessionVersion;
        const selectedMonth = month.value;

        const rows = [{
            user_id: userId,
            category: "Overall",
            month: selectedMonth + "-01",
            amount: p.available / 100
        }];

        categories.forEach((category, i) => {

            if (p.allocations[i] > 0) {

                rows.push({
                    user_id: userId,
                    category,
                    month: selectedMonth + "-01",
                    amount: p.allocations[i] / 100
                });
            }
        });

        if (!confirm(
            "Save monthly plan? Matching existing budgets will be updated."
        )) return;

        busy = true;
        render();

        try {

            const { error } = await db.from("budgets").upsert(
                rows,
                { onConflict: "user_id,category,month" }
            );

            if (error) throw error;

            if (version !== sessionVersion) return;

            await loadData(version);

            if (version !== sessionVersion) return;

            text("v73Result",
                connected()
                    ? "Monthly plan saved successfully!"
                    : "Saved, but records could not be refreshed.");

        } catch (error) {

            if (version === sessionVersion) {
                text("v73Result", error.message);
            }

        } finally {

            busy = false;
            render();
        }
    });

    function refresh() {

        const id = currentUser?.id || null;

        if (id !== lastUser) {

            lastUser = id;
            form.reset();
            month.value = currentMonth();

            text("v73Result", "");
        }

        render();
    }

    return refresh;
})();

/* --- features/forecast.js --- */
const forecast = (() => {
    const page = $("analytics");
    const heading = page?.querySelector(".section-heading");

    if (!heading || $("v74Forecast")) return;

    const card = document.createElement("section");

    card.id = "v74Forecast";
    card.className = "v74-forecast";

    card.innerHTML = `
      <div class="v74-head"><div><h3>Cash flow planner</h3><p id="planDates">From tomorrow</p></div>
      <button type="button" class="secondary-button" id="v74Refresh">Refresh forecast</button></div>
      <div class="planControls">
        <div role="group" aria-label="Forecast length" id="planRange">
          <button type="button" data-days="7" aria-pressed="false">7 days</button>
          <button type="button" data-days="30" aria-pressed="true">30 days</button>
          <button type="button" data-days="90" aria-pressed="false">90 days</button>
        </div>
        <label><input id="v74Bills" type="checkbox" checked> Unpaid bills</label>
        <label><input id="v74Recurring" type="checkbox" checked> Recurring</label>
      </div>
      <p id="v74Status" role="status"></p>
      <div id="v74Metrics" hidden>
        <div class="v74-grid">
          <div><span>Opening balance</span><strong id="v74Opening"></strong></div>
          <div><span>Scheduled in</span><strong id="v74Income"></strong></div>
          <div><span>Scheduled out</span><strong id="v74Expense"></strong></div>
          <div><span>Baseline ending</span><strong id="v74Ending"></strong></div>
        </div>
        <div class="planSplit">
          <div class="planForm">
            <div><h4>What if?</h4><button type="button" id="planReset">Reset</button></div>
            <p>Try amounts in PKR without changing your records.</p>
            <label>Minimum balance to keep<input inputmode="decimal" placeholder="0" id="planFloor" maxlength="15"></label>
            <label>One purchase tomorrow<input inputmode="decimal" placeholder="0" id="planOnce" maxlength="15"></label>
            <label>Extra spending per day<input inputmode="decimal" placeholder="0" id="planDaily" maxlength="15"></label>
            <p id="planError" role="alert"></p>
          </div>
          <div id="planPreview">
            <div class="planFigures"><div>Scenario ending<strong id="planEnd"></strong></div><div>Daily spending ceiling<strong id="planLimit"></strong></div></div>
            <div id="planKey"><span>Baseline</span><span>Scenario</span><span>Minimum</span></div>
            <svg id="planChart" viewBox="0 0 600 176" preserveAspectRatio="none" aria-hidden="true"></svg>
            <input type="range" min="0" step="1" id="planCursor" aria-label="Inspect a forecast day">
            <div id="planDay"></div>
            <p id="v74Risk" aria-live="polite"></p>
          </div>
        </div>
        <details id="planSchedule"><summary>Upcoming payments and income</summary><div id="planList"></div></details>
      </div>
      <details class="v74-note"><summary>How the forecast works</summary>
        Opening balance is recorded income minus expenses through today. Future transactions and selected reminders form the baseline. Unpaid bills due by today fall on tomorrow. Recurring schedules already due are skipped. Debts and unrecorded costs are excluded. The same payment entered in multiple sources may count twice.
        The ceiling is the largest equal daily amount that keeps each projected day-end balance at or above your minimum after the purchase. It replaces the extra daily input. This estimate does not verify your bank balance or intraday timing.
      </details>`;
    heading.after(card);
    let snapshot=null, request=0, days=30, baseline=null, plan=null;
    const fields=["planFloor","planOnce","planDaily"].map(id=>$(id));
    const pretty=key=>key==="Start"?"Today":new Date(key+"T00:00:00Z").toLocaleDateString("en-GB",{day:"numeric",month:"short",timeZone:"UTC"});
    function clear(message){
        baseline=plan=null;
        $("planCursor").removeAttribute("aria-valuetext");
        $("v74Metrics").hidden=true;
        for(const id of ["v74Opening","v74Ending","v74Income","v74Expense","v74Risk","planChart","planEnd","planLimit","planDay","planList","planError","planDates"])$(id).replaceChildren();
        text("v74Status",message);
    }
    function inspect(){
        if(!plan)return;
        const i=Number($("planCursor").value), p=plan.points[i];
        const label=pretty(p.label)+" · "+money(p.balance)+" vs "+money(baseline.points[i].balance)+" baseline";
        text("planDay",label);
        $("planCursor").setAttribute("aria-valuetext",label);
        $("planMarker").setAttribute("x1",600*i/days);
        $("planMarker").setAttribute("x2",600*i/days);
    }
    function simulate(){
        if(!baseline)return;
        plan=null;
        $("planCursor").removeAttribute("aria-valuetext");
        $("planPreview").hidden=true;
        const values=fields.map(el=>{
            const n=formAmount(el.value.trim()||"0");
            el.setAttribute("aria-invalid",String(!Number.isFinite(n)));
            return n;
        });
        if(values.some(n=>!Number.isFinite(n)))return text("planError","Enter non-negative PKR amounts with up to two decimal places.");
        try{
            const floor=values[0];
            plan=spendingPlan(baseline,...values);
            text("planError","");
            text("planEnd",money(plan.ending));
            text("planLimit",plan.limit===null?"Minimum out of reach":money(plan.limit));
            const low=plan.low;
            $("v74Risk").dataset.risk=String(!!plan.first);
            text("v74Risk",(plan.first?"First below minimum on "+pretty(plan.first.label)+". ":"Minimum maintained. ")+"Lowest close "+money(low.balance)+" on "+pretty(low.label)+". Extra cost "+money(plan.extra)+".");
            const all=[floor,...baseline.points.map(p=>p.balance),...plan.points.map(p=>p.balance)];
            const min=Math.min(...all),max=Math.max(...all);
            const y=n=>max===min?88:160-144*(n-min)/(max-min);
            const path=points=>points.map((p,i)=>(i?"L":"M")+600*i/days+" "+y(p.balance)).join(" ");
            $("planChart").innerHTML='<path d="'+path(plan.points)+' L600 176 H0 Z" fill="var(--primary-soft)"/>'+
                '<path d="M0 '+y(floor)+' H600" stroke="var(--danger)" stroke-dasharray="5 5"/>'+
                '<path d="'+path(plan.points)+'" stroke="var(--primary)" fill="none" stroke-width="4"/>'+
                '<path d="'+path(baseline.points)+'" stroke="var(--muted)" fill="none" stroke-width="2" stroke-dasharray="7 5"/>'+
                '<line id="planMarker" y1="0" y2="176" stroke="var(--text)" stroke-width="3"/>';
            $("planPreview").hidden=false;
            inspect();
        }catch(error){plan=null;text("planError",error.message)}
    }
    function render(){
        if(!snapshot||snapshot.version!==sessionVersion||!currentUser)return;
        try{
            const b=buildForecast(snapshot.tx,snapshot.bills,snapshot.recurring,today(),{
                days,bills:$("v74Bills").checked,recurring:$("v74Recurring").checked
            });
            baseline=b;
            $("v74Metrics").hidden=false;
            text("planDates",pretty(b.points[1].label)+" – "+pretty(b.points.at(-1).label)+" · "+days+" days from tomorrow");
            for(const key of ["Opening","Ending","Income","Expense"])text("v74"+key,money(b[key.toLowerCase()]));
            text("v74Status",b.eventCount+(b.eventCount===1?" scheduled entry":" scheduled entries")+(b.overdueRecurring?" · "+b.overdueRecurring+(b.overdueRecurring===1?" recurring schedule skipped":" recurring schedules skipped"):""));
            const list=$("planList");
            list.replaceChildren();
            if(!b.eventCount)list.textContent="No scheduled entries in this period.";
            for(const point of b.points.slice(1)){
                if(!point.entries.length)continue;
                const group=document.createElement("details"),summary=document.createElement("summary");
                summary.textContent=pretty(point.label)+" · "+point.entries.length+" scheduled · Close "+money(point.balance);
                group.append(summary);
                group.ontoggle=()=>{
                    if(!group.open||group.children.length>1)return;
                    for(const e of point.entries){
                        const row=document.createElement("div"),name=document.createElement("span"),amount=document.createElement("b");
                        name.textContent=e.title+" · "+e.source;
                        amount.className=e.type;
                        amount.textContent=(e.type==="income"?"+ ":"− ")+money(e.amount);
                        row.append(name,amount);group.append(row);
                    }
                };
                list.append(group);
            }
            $("planCursor").max=days;
            $("planCursor").value=days;
            simulate();
        }catch(error){clear("Forecast unavailable. "+error.message)}
    }
    for(const field of fields)field.addEventListener("input",simulate);
    on("planCursor","input",inspect);
    on("planReset","click",()=>{fields.forEach(el=>el.value="");simulate()});
    for(const button of card.querySelectorAll("[data-days]"))button.onclick=()=>{
        days=Number(button.dataset.days);
        for(const el of card.querySelectorAll("[data-days]"))el.setAttribute("aria-pressed",String(el===button));
        render();
    };
    async function refresh() {

        const token = ++request;
        const version = sessionVersion;
        const userId = currentUser?.id;

        snapshot = null;

        if (!userId) {

            $("v74Refresh").disabled = false;

            clear("Sign in to view your private forecast.");

            return;
        }

        $("v74Refresh").disabled = true;

        clear("Loading forecast records...");

        const sameSession = () =>
            token === request &&
            sessionVersion === version &&
            currentUser?.id === userId;

        try {

            const results = await Promise.all([

                fetchFinanceRows("transactions", userId),

                fetchFinanceRows("bills", userId),

                fetchFinanceRows(
                    "recurring_transactions",
                    userId
                )
            ]);

            if (!sameSession()) return;

            for (const result of results) {

                if (result.error) throw result.error;
            }

            snapshot = {
                version,
                tx: results[0].data,
                bills: results[1].data,
                recurring: results[2].data
            };

            if (!page.hidden) render();

        } catch (error) {

            if (sameSession()) {

                clear(
                    "Could not load forecast. " +
                    (error.message || "Try again.")
                );
            }

        } finally {

            if (sameSession()) {

                $("v74Refresh").disabled = false;
            }
        }
    }

    on("v74Refresh", "click", () => {

        if (!currentUser) {

            $("authOpen")?.click();

        } else {

            refresh();
        }
    });

    on("v74Bills", "change", render);
    on("v74Recurring", "change", render);

    function invalidate() {
        fields.forEach(el=>el.value="");
        $("planCursor").removeAttribute("aria-valuetext");
        $("planSchedule").open=false;
        request++;
        snapshot = null;
        $("v74Refresh").disabled = false;
        clear(currentUser ? "Refresh to calculate forecast." : "Sign in to view your private forecast.");
    }
    return { invalidate, refresh };
})();

/* --- features/import.js --- */
const clearImport = (() => {
    const page = document.getElementById("transactions");

    const heading = page?.querySelector(".section-heading");

    if (!heading) return;

    // IMPORT INTERFACE

    const launcher = document.createElement("button");

    launcher.type = "button";
    launcher.className = "secondary-button";
    launcher.textContent = "Import CSV";

    heading.append(launcher);

    const dialog = document.createElement("dialog");

    dialog.id = "v77CsvDialog";

    dialog.setAttribute(
        "aria-labelledby",
        "v77ImportHeading"
    );

    dialog.innerHTML = `
        <div class="v77-header">
            <div>
                <h2 id="v77ImportHeading">Import Transactions</h2>
                <p>Upload a CSV file and review records before saving.</p>
            </div>
            <button type="button" id="v77Close"
                aria-label="Close">×</button>
        </div>

        <button type="button"
            class="secondary-button"
            id="v77Template">
            Download CSV Template
        </button>

        <label for="v77File">Choose CSV file</label>

        <input id="v77File"
            type="file"
            accept=".csv,text/csv">

        <button type="button"
            class="add-button"
            id="v77Preview">
            Preview Transactions
        </button>

        <div id="v77Status" role="status"></div>

        <div id="v77Results"></div>

        <button type="button"
            class="add-button"
            id="v77Commit"
            disabled>
            Import Confirmed Records
        </button>
    `;

    document.body.append(dialog);

    const element = id => document.getElementById(id);

    const fileInput = element("v77File");
    const preview = element("v77Preview");
    const commit = element("v77Commit");
    const status = element("v77Status");
    const results = element("v77Results");
    const close = element("v77Close");

    let busy = false;
    let state = null;

    function reset() {

        state = null;
        results.replaceChildren();
        commit.disabled = true;

    }

    function setBusy(value) {

        busy = value;
        preview.disabled = value;
        close.disabled = value;
        fileInput.disabled = value;
        commit.disabled = value || !state;

    }

    function sameSession(owner, version) {

        return currentUser?.id === owner &&
            sessionVersion === version;

    }

    async function existingRows(owner) {

        const result = await fetchFinanceRows(
            "transactions",
            owner
        );

        if (result.error) {
            throw result.error;
        }

        if (!Array.isArray(result.data)) {
            throw Error("Database unavailable.");
        }

        return result.data;

    }

    function renderPreview(rows) {

        results.replaceChildren();

        const ready = rows.filter(
            row => row.status === "Ready"
        );

        const invalid = rows.filter(
            row => row.status === "Invalid"
        ).length;

        const duplicates = rows.filter(
            row => row.status === "Duplicate"
        ).length;

        const summary = document.createElement("div");

        summary.className = "v77-summary";

        summary.textContent =
            ready.length + " ready • " +
            duplicates + " duplicate • " +
            invalid + " invalid";

        results.append(summary);

        for (const row of rows) {

            const item = document.createElement("div");

            item.className = "v77-row";

            const detail = document.createElement("strong");

            detail.textContent = row.record
                ? row.record.title + " — " + money(row.record.amount)
                : "Record " + row.line + ": " + row.error;

            const badge = document.createElement("span");

            badge.className =
                "v77-badge v77-" + row.status.toLowerCase();

            badge.textContent = row.status;

            item.append(detail, badge);
            results.append(item);

        }

        return { ready, invalid, duplicates };

    }

    launcher.onclick = () => {

        if (busy || !requireLogin()) return;

        reset();

        fileInput.value = "";

        status.textContent =
            "Choose a UTF-8 CSV file, up to 250 records.";

        dialog.showModal();

    };

    close.onclick = () => {

        if (!busy) dialog.close();

    };

    dialog.addEventListener("cancel", event => {

        if (busy) event.preventDefault();

    });

    dialog.addEventListener("close", () => {

        reset();
        fileInput.value = "";

    });

    fileInput.addEventListener("change", reset);

    element("v77Template").onclick = () => {

        const csv = [
            "Date,Title,Type,Category,Amount (PKR),Payment Method,Notes",
            today() + ",Sample Lunch,expense,Food,500,Cash,Example",
            today() + ",Sample Allowance,income,Allowance,5000,Bank,Example"
        ].join("\r\n");

        const url = URL.createObjectURL(
            new Blob(["\uFEFF", csv], {
                type: "text/csv;charset=utf-8"
            })
        );

        const link = document.createElement("a");

        link.href = url;
        link.download = "SUPERIOR-Import-Template.csv";
        link.click();

        setTimeout(() => URL.revokeObjectURL(url), 1000);

    };

    // VALIDATE AND PREVIEW

    preview.onclick = async () => {

        if (busy || !currentUser) return;

        reset();

        const file = fileInput.files[0];

        if (!file) {

            status.textContent = "Please select a CSV file.";

            return;

        }

        if (file.size > 524288) {

            status.textContent = "Maximum file size is 512 KB.";

            return;

        }

        const owner = currentUser.id;
        const version = sessionVersion;

        setBusy(true);

        status.textContent = "Validating and checking duplicates...";

        try {

            const parsed = readRows(await file.text());

            const existing = await existingRows(owner);

            if (!sameSession(owner, version)) {

                throw Error("Session changed. Please reopen import.");

            }

            const review = renderPreview(
                classify(parsed, existing)
            );

            if (review.invalid) {

                status.textContent =
                    "Correct invalid records before importing.";

            } else if (!review.ready.length) {

                status.textContent =
                    "No new records available.";

            } else {

                state = {
                    owner,
                    version,
                    records: review.ready.map(row => row.record)
                };

                status.textContent =
                    "Review the new records and confirm import.";

            }

        } catch (error) {

            status.textContent = error.message;

        } finally {

            setBusy(false);

        }

    };

    // SAVE CONFIRMED RECORDS

    commit.onclick = async () => {

        if (busy || !state) return;

        const { owner, version, records } = state;

        if (!sameSession(owner, version)) {

            reset();

            status.textContent = "Session changed. Preview again.";

            return;

        }

        if (!confirm(
            "Import " + records.length +
            " transactions into your account?"
        )) return;

        setBusy(true);

        status.textContent = "Rechecking database...";

        try {

            const existing = await existingRows(owner);

            if (!sameSession(owner, version)) {

                throw Error("Session changed.");

            }

            const seen = new Set(existing.map(signature));

            if (records.some(row => seen.has(signature(row)))) {

                throw Error(
                    "Records changed in the database. Preview again."
                );

            }

            state = null;

            status.textContent = "Saving transactions...";

            const payload = records.map(record => ({
                ...record,
                user_id: owner
            }));

            const { data, error } = await db
                .from("transactions")
                .insert(payload)
                .select("id");

            if (error) throw error;

            if (!sameSession(owner, version)) return;

            if (!Array.isArray(data) ||
                data.length !== payload.length) {

                throw Error(
                    "Import result uncertain. Preview again before retrying."
                );

            }

            reset();

            status.textContent =
                data.length + (data.length === 1 ? " transaction imported." : " transactions imported.");

            notify(status.textContent);

            await loadData(version);

        } catch (error) {

            reset();

            status.textContent =
                error.message + " Preview again before retrying.";

        } finally {

            setBusy(false);

        }

    };

    function clearImport() {
        reset();
        fileInput.value = "";
        status.textContent = "";
        if (dialog.open) dialog.close();
    }

    return clearImport;
})();

/* --- features/insights.js --- */
const renderInsights = (() => {
    const dashboard = $("dashboard");
    const anchor = $("v72DailySpending") || $("insightPanels");

    if (!dashboard || !anchor || $("v78Insights")) return;

    const card = document.createElement("section");

    card.id = "v78Insights";
    card.className = "v78-insights";

    card.innerHTML = `
        <div class="v78-header">
            <div>
                <h3>Financial Health Insights</h3>
                <p id="v78Period">Month-to-date analysis</p>
            </div>
            <span id="v78Badge">Insights</span>
        </div>

        <p id="v78Status" role="status"></p>

        <div id="v78Metrics" hidden>

            <div class="v78-grid">

                <div class="v78-metric">
                    <span>Net savings rate</span>
                    <strong id="v78Savings">--</strong>
                    <small id="v78Balance"></small>
                </div>

                <div class="v78-metric">
                    <span>Spending change</span>
                    <strong id="v78Change">--</strong>
                    <small>Compared with previous month</small>
                </div>

                <div class="v78-metric">
                    <span>Top expense category</span>
                    <strong id="v78Category">--</strong>
                    <small id="v78CategoryAmount"></small>
                </div>

                <div class="v78-metric">
                    <span>Budget utilization</span>
                    <strong id="v78Budget">--</strong>
                    <small id="v78BudgetRemaining"></small>
                </div>

            </div>

            <div class="v78-comparison">

                <h4>Spending comparison</h4>

                <p id="v78ComparePeriod"></p>

                <div class="v78-bar-label">
                    <span>Current month</span>
                    <b id="v78CurrentAmount"></b>
                </div>

                <div class="v78-track">
                    <div id="v78CurrentBar"></div>
                </div>

                <div class="v78-bar-label">
                    <span>Previous month</span>
                    <b id="v78PreviousAmount"></b>
                </div>

                <div class="v78-track">
                    <div id="v78PreviousBar"></div>
                </div>

            </div>

            <p class="v78-note">
                Based on recorded transactions through today.
                Figures are not a credit score or prediction.
                Unrecorded activity is not included.
            </p>

        </div>
    `;

    anchor.after(card);

    const formatMoney = cents => money(cents / 100);

    const percent = value =>
        value === null ? "N/A" : value.toFixed(1) + "%";

    function empty(message) {

        $("v78Metrics").hidden = true;

        text("v78Status", message);
        text("v78Period", "Month-to-date analysis");
        text("v78Badge", "Insights");

        [
            "v78Savings",
            "v78Balance",
            "v78Change",
            "v78Category",
            "v78CategoryAmount",
            "v78Budget",
            "v78BudgetRemaining",
            "v78CurrentAmount",
            "v78PreviousAmount"
        ].forEach(id => text(id, "--"));

        $("v78CurrentBar").style.width = "0%";
        $("v78PreviousBar").style.width = "0%";

    }

    function renderInsights() {

        if (!currentUser) {

            empty("Sign in to view your financial insights.");

            return;

        }

        if (
            ledgerStatus !== "ready"
        ) {

            empty("Waiting for your financial records.");

            return;

        }

        try {

            const owner = currentUser.id;

            const result = healthInsights(

                transactions.filter(row =>
                    row.user_id === owner
                ),

                budgets.filter(row =>
                    row.user_id === owner
                ),

                today()

            );

            if (!result.count) {

                empty("Add transactions to unlock this month's insights.");

                return;

            }

            $("v78Metrics").hidden = false;

            text("v78Status", "");

            text("v78Period",
                "Through " + new Date().toLocaleDateString("en-GB", {day:"numeric",month:"short",year:"numeric"})
            );

            text("v78Badge",
                result.balance >= 0
                    ? "Income covers expenses"
                    : "Expenses exceed income"
            );

            text("v78Savings", percent(result.savingsRate));

            text("v78Balance",
                "Net balance: " + formatMoney(result.balance)
            );

            $("v78Savings").dataset.tone =
                result.balance < 0 ? "danger" : "success";

            text("v78Change",
                result.change === null
                    ? "N/A"
                    : (result.change > 0 ? "+" : "") +
                        result.change.toFixed(1) + "%"
            );

            $("v78Change").dataset.tone =
                result.change === null
                    ? "neutral"
                    : result.change > 0
                        ? "warning"
                        : "success";

            text("v78Category",
                result.top ? result.top[0] : "None"
            );

            text("v78CategoryAmount",
                result.top
                    ? formatMoney(result.top[1])
                    : "No recorded expenses"
            );

            text("v78Budget", percent(result.budgetRate));

            text("v78BudgetRemaining",
                result.budget > 0
                    ? formatMoney(result.budget - result.expenses) +
                        " remaining"
                    : "No Overall budget set"
            );

            $("v78Budget").dataset.tone =
                result.budgetRate === null
                    ? "neutral"
                    : result.budgetRate > 100
                        ? "danger"
                        : "neutral";

            text("v78ComparePeriod",
                "First " + result.matchedDays +
                " days of each month"
            );

            text("v78CurrentAmount",
                formatMoney(result.matchedCurrent)
            );

            text("v78PreviousAmount",
                formatMoney(result.previous)
            );

            const max = Math.max(
                result.matchedCurrent,
                result.previous,
                1
            );

            $("v78CurrentBar").style.width =
                result.matchedCurrent / max * 100 + "%";

            $("v78PreviousBar").style.width =
                result.previous / max * 100 + "%";

        } catch (error) {

            console.warn("Financial insights:", error);

            empty("Unable to calculate insights.");

        }

    }

    return renderInsights;
})();

/* --- app/workspace.js --- */
// All request results go through one owner/version check at the point of use.
// A refresh of one section cannot wipe or repopulate another section.
const requestIds = new Map();
const failedSections = new Set();
let spendingIndex = new Map();
let ledgerStatus = "guest";
let activePage = "dashboard";
const spentForBudget = budget => budgetUsage(spendingIndex, budget);

function setLedgerStatus(status) {
    ledgerStatus = status;
    showLoading(status === "loading");
    updateStatus();
    renderDailySpending();
    renderStudent();
    renderInsights();
}

function updateStatus() {
    const messages = {
        guest: "Guest mode",
        unavailable: "Sign-in unavailable · Live Demo is available",
        loading: "Loading records…",
        ready: "Database connected",
        failed: "Records could not be refreshed"
    };
    const errors = [...failedSections];
    const message = errors.length ? "Refresh failed · " + errors.join(", ") : messages[ledgerStatus];
    text("connectionStatus", message);
    $("connectionStatus").dataset.state = errors.length ? "failed" : ledgerStatus;
    $("retryData").hidden = !currentUser || !errors.length;
}

async function readSection(name, task, accept) {
    if (!currentUser) return false;
    const owner = currentUser.id;
    const version = sessionVersion;
    const ticket = (requestIds.get(name) || 0) + 1;
    requestIds.set(name, ticket);
    const current = () => version === sessionVersion && owner === currentUser?.id &&
        ticket === requestIds.get(name);
    try {
        const responses = await task(owner);
        if (!current()) return false;
        for (const response of responses) {
            if (response.error) throw response.error;
        }
        failedSections.delete(name);
        accept(...responses.map(item => item.data));
        updateStatus();
        return true;
    } catch (error) {
        if (!current()) return false;
        failedSections.add(name);
        if (name === "transactions & budgets") setLedgerStatus("failed");
        else updateStatus();
        console.warn("Unable to refresh " + name, error?.name || "Data error");
        return false;
    }
}

function loadData(version = sessionVersion) {
    if (!currentUser || version !== sessionVersion) return false;
    if (ledgerStatus !== "loading") setLedgerStatus("loading");
    return readSection("transactions & budgets", owner => Promise.all([
        fetchFinanceRows("transactions", owner, "date", false),
        fetchFinanceRows("budgets", owner)
    ]), (rows, plans) => {
        // Validate the pair before replacing the last complete ledger.
        const index = indexSpending(rows);
        totals(rows);
        for (const plan of plans) {
            toPaisa(plan.amount);
            budgetUsage(index, plan);
        }
        spendingIndex = index;
        transactions = rows;
        budgets = plans;
        ledgerStatus = "ready";
        showLoading(false);
        renderLedger();
    });
}

function loadFinanceModules() {
    return readSection("financial plans", owner => Promise.all([
        fetchFinanceRows("savings_goals", owner, "created_at", false),
        fetchFinanceRows("bills", owner, "due_date", true),
        fetchFinanceRows("debts", owner, "created_at", false)
    ]), (goals, due, loans) => {
        savingsGoals = goals;
        bills = due;
        debts = loans;
        renderFinanceModules();
        refreshReminders();
    });
}

function loadRecurring() {
    return readSection("recurring", owner => Promise.all([
        fetchFinanceRows("recurring_transactions", owner, "next_date")
    ]), rows => {
        recurringRecords = rows;
        renderRecurring();
        refreshReminders();
    });
}

function loadAccountDetails() {
    return readSection("profile", owner => Promise.all(["profiles", "user_settings"].map(
        name => db.from(name).select("*").eq("user_id", owner).maybeSingle()
    )), (profile, settings) => {
        for (const row of [profile, settings]) {
            if (row && row.user_id !== currentUser.id) throw new Error("Unexpected account record");
        }
        $("profileName").value = profile?.full_name || "";
        updateIdentity(profile?.full_name);
        if (profile?.full_name) text("welcomeText", "Welcome, " + profile.full_name);
        const theme = settings?.theme || readTheme();
        notificationsEnabled = settings?.notifications_enabled ?? true;
        $("settingsNotifications").checked = notificationsEnabled;
        $("settingsTheme").value = theme;
        applyTheme(theme);
        renderNotifications();
    });
}

function refreshReminders() {
    renderNotifications();
    if (activePage === "calendar") renderCalendar();
}

function renderFinanceModules() {
    renderSavings();
    renderSavingsOverview();
    renderBills();
    renderDebts();
}

function renderDashboard() {
    renderSummary();

    renderSavingsOverview();
    renderDailySpending();
    renderInsights();
}

function renderLedger() {
    if(activePage==="wallets")void wallets.refresh();
    updateCategories();
    renderFiltered("income", "income");
    renderFiltered("expenses", "expense");
    renderFiltered("transactions");
    renderBudgets();
    renderDashboard();
    renderStudent();
    renderAssistant();
    refreshReminders();
    if (activePage === "reports") generateReport();
    if (activePage === "analytics") renderAnalytics();
    if (activePage === "comparison") renderComparison();
}

async function refreshWorkspace() {
    const version = sessionVersion;
    // Limit concurrent queries on small devices. Each group can recover independently.
    for (const load of [loadData, loadFinanceModules, loadRecurring, loadAccountDetails]) {
        if (!currentUser || version !== sessionVersion) return;
        await load();
    }
    if (version === sessionVersion && activePage === "analytics") await forecast.refresh();
}

function clearWorkspace() {
    wallets.clear();
    period="";weekFilter=null;masked=false;setLedgerKind("");$("flowDetails").open=false;
    for(const key of ["income","expenses","transactions"])$(key+"Order").value="";
    $("flowSpan").value="6";
    if (overlay===sidebar)setDrawer(false);
    closeModal("finder");
    resetFinder();
    $("suggestions").replaceChildren();
    for (const b of document.querySelectorAll(".filter-toggle")){
        b.setAttribute("aria-expanded","false");b.closest(".transaction-filters").classList.remove("extended");
    }
    updateIdentity("");
    failedSections.clear();
    $("retryData").disabled = false;
    text("v73Result", "");
    spendingIndex = new Map();
    transactions = [];
    budgets = [];
    savingsGoals = [];
    bills = [];
    debts = [];
    recurringRecords = [];
    editingId = null;
    notificationsEnabled = true;
    closeModal("transactionModal");
    closeRecovery();
    clearImport();
    forecast.invalidate();
    for (const form of document.querySelectorAll("main form, #transactionForm")) form.reset();
    for (const details of document.querySelectorAll("main details[open]")) details.open = false;
    for (const field of document.querySelectorAll(".transaction-filters input, .transaction-filters select, #restoreFile")) field.value = "";
    $("profileName").value = "";
    $("settingsNotifications").checked = true;
    $("settingsTheme").value = readTheme();
    $("date").value = today();
    $("reportFrom").value = currentMonth() + "-01";
    $("reportTo").value = today();
    for (const id of ["budgetMonth","analyticsMonth","cmpMonth","v73Month"]) $(id).value = currentMonth();
    updateCalculatorLabels();
    text("appMessage", "");
    $("toastContainer")?.replaceChildren();
    ledgerStatus = !db ? "unavailable" : currentUser ? "loading" : "guest";
    showLoading(ledgerStatus === "loading");
    updateStatus();
    renderLedger();
    renderFinanceModules();
    renderRecurring();
    // Purge even hidden views on account change. Waiting for a page visit leaves
    // previous titles, notes and chart data visible in the document.
    if (activePage !== "reports") generateReport();
    if (activePage !== "analytics") renderAnalytics();
    if (activePage !== "calendar") renderCalendar();
    if (activePage !== "comparison") renderComparison();
}

async function handleSession(session, event) {
    const next = session?.user || null;
    const sameUser = next && currentUser?.id === next.id;
    if (sameUser && ["TOKEN_REFRESHED","USER_UPDATED","SIGNED_IN","INITIAL_SESSION"].includes(event)) {
        currentUser = next;
        text("profileEmail", next.email || "");
        if (ledgerStatus === "failed" && event === "SIGNED_IN") await refreshWorkspace();
        return;
    }
    sessionVersion++;
    currentUser = next;
    text("authOpen", window.SFT_DEMO ? "Reset demo" : currentUser ? "Log out" : "Sign in");
    text("profileEmail", currentUser?.email || "Not signed in");
    text("welcomeText", currentUser ? "Your financial workspace" : "Sign in to manage your finances.");
    if (currentUser || event === "SIGNED_OUT") v5FinishAuth();
    clearWorkspace();
    if (currentUser) await refreshWorkspace();
}

on("retryData", "click", async () => {
    const button = $("retryData");
    if (button.disabled || !currentUser) return;
    const version = sessionVersion;
    button.disabled = true;
    try { await refreshWorkspace(); }
    finally { if (version === sessionVersion) button.disabled = false; }
});

/* --- features/wallets.js --- */
// A transfer is a single, independent record. No writes to transactions.
const wallets=(()=>{
    const format=new Intl.NumberFormat("en-PK",{minimumFractionDigits:2,maximumFractionDigits:2});
    const money=n=>"Rs. "+(Number.isInteger(Number(n))?pkrFormat:format).format(n);
    const from=$("walletFrom"),to=$("walletTo"),form=$("walletForm"),filter=$("walletFilter"),kind=$("walletKind");
    for(const n of walletNames)for(const select of [from,to,filter])select.add(new Option(n,n));
    const pkDate=date=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Karachi"}).format(date);
    const sample=window.SFT_DEMO?[{source:"Bank",destination:"Cash",amount:6000,created_at:new Date().toISOString(),note:"ATM withdrawal",id:"example"}]:[];
    const shortDate=key=>new Date(key+"T00:00:00Z").toLocaleDateString("en-GB",{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"});
    let ticket=0,book=null,history=[],moves=[],limit=6,busy=false,review=null,pending=null;
    const info=msg=>text("walletFeedback",msg);
    function controls(){
        const locked=busy||!!review;
        for(const id of ["walletFrom","walletTo","walletAmount","walletNote","walletMax","walletSwap"])$(id).disabled=locked;
        for(const id of ["walletSend","walletRefresh","walletAdd"])$(id).disabled=busy;
        $("walletEdit").hidden=!review||busy||!!pending;
        text("walletSend",busy?"Recording…":pending?"Retry same transfer":review?"Confirm "+money(review.amount):"Review transfer");
        for(const button of $("walletCards").children)button.disabled=locked;
    }
    function clear(){
        ticket++;book=null;history=[];moves=[];review=pending=null;busy=false;
        form.reset();filter.value=kind.value="";limit=6;
        $("walletBody").hidden=true;
        for(const id of ["walletTotal","walletDate","walletCards","walletPreview","walletList","walletFeedback","walletState"])$(id).replaceChildren();
        controls();
    }
    function cards(){
        const host=$("walletCards");host.replaceChildren();
        for(const [i,name] of walletNames.entries()){
            const b=nodeOf("button","wallet-card");b.type="button";
            b.setAttribute("aria-pressed",String(name===from.value));
            b.setAttribute("aria-label","Transfer from "+name+", "+money(book.balances[name]));
            const mark=nodeOf("i","",["₨","B","J","E","•••"][i]);
            const amount=nodeOf("strong","",money(book.balances[name]));
            if(book.balances[name]<0)amount.className="wallet-negative";
            b.append(mark,nodeOf("span","",name),amount);
            b.onclick=()=>{
                if(review||busy)return;
                const previous=from.value;
                from.value=name;if(to.value===name)to.value=previous;
                filter.value=name;limit=6;activity();preview();
                for(const btn of host.children)btn.setAttribute("aria-pressed",String(btn===b));
            };
            host.append(b);
        }
    }
    function activity(){
        const list=$("walletList");list.replaceChildren();
        const rows=history.filter(r=>(!filter.value||r.names.includes(filter.value))&&(!kind.value||kind.value===r.type));
        for(const r of rows.slice(0,limit)){
            const line=nodeOf("div","wallet-line "+r.type),caption=nodeOf("div","");
            caption.append(nodeOf("b","",r.title),nodeOf("small","",shortDate(r.day)+" · "+r.detail));
            line.append(caption,nodeOf("strong","",(r.type==="income"?"+ ":r.type==="expense"?"− ":"")+money(r.amount)));
            list.append(line);
        }
        if(!rows.length)list.append(nodeOf("p","","No entries for this selection."));
        $("walletMore").hidden=rows.length<=limit;
        $("walletExport").disabled=!moves.length;
    }
    function preview(){
        if(!book||busy||review)return;
        const host=$("walletPreview");host.replaceChildren();info("");text("walletState","");
        const a=from.value,b=to.value;
        let change;
        try{
            if(value("walletAmount"))change=previewMove(book,a,b,value("walletAmount"));
            else if(a===b)throw Error("Choose two different wallets.");
        }catch(e){info(e.message)}
        for(const [name,after] of [[a,change?.out],[b,change?.into]]){
            const row=nodeOf("div","");
            row.append(nodeOf("span","",name),nodeOf("b","",money(book.balances[name])+(change?" → "+money(after):"")));
            host.append(row);
        }
        return change;
    }
    async function refresh(message=""){
        if(busy)return;
        const mine=++ticket,owner=currentUser?.id,version=sessionVersion;
        $("walletBody").hidden=true;book=null;
        if(!owner){text("walletState","Sign in to see your wallets.");return}
        text("walletState","Loading wallet activity…");
        const current=()=>mine===ticket&&version===sessionVersion&&owner===currentUser?.id;
        try{
            const rows=await fetchFinanceRows("transactions",owner);
            if(!current())return;
            if(rows.error)throw rows.error;
            const result=window.SFT_DEMO?{data:sample.slice()}:await fetchFinanceRows("sft_wallet_transfers",owner);
            if(!current())return;
            if(result.error)throw result.error;
            const day=pkDate(new Date());
            moves=result.data.sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at));
            book=walletBook(rows.data,moves,day);
            if(pending&&moves.some(m=>m.id===pending.p_request)){
                pending=review=null;form.reset();message="Transfer recorded.";
            }
            if(!pending)review=null;
            if(!pending)text("walletFeedback","");
            if(from.value===to.value){
                from.value=walletNames.reduce((a,b)=>book.balances[a]>=book.balances[b]?a:b);
                to.value=from.value==="Cash"?"Bank":"Cash";
            }
            history=moves.map(m=>({names:[m.source,m.destination],title:m.source+" → "+m.destination,day:pkDate(new Date(m.created_at)),amount:m.amount,type:"transfer",detail:m.note||"Transfer"}));
            for(const r of rows.data){
                if(r.date>day)continue;
                const name=walletName(r.payment_method);
                history.push({names:[name],title:r.title,day:r.date,amount:r.amount,type:r.type,detail:name});
            }
            history.sort((a,b)=>b.day.localeCompare(a.day));
// Phase 11D: monthly wallet cash flow, excluding internal transfers.
            let analytics=$("walletMonthlyAnalytics");
            if(!analytics){
                analytics=nodeOf("section","home-panel");
                analytics.id="walletMonthlyAnalytics";
                $("walletCards").after(analytics);
            }
            analytics.replaceChildren(nodeOf("h3","","Wallet cash flow · "+day.slice(0,7)),nodeOf("p","","Month to date · Internal transfers excluded"));
            const totals=new Map(walletNames.map(name=>[name,{income:0n,expense:0n}]));
            for(const row of history){
                if(row.type!=="income"&&row.type!=="expense" || !row.day.startsWith(day.slice(0,7)))continue;
                const match=String(row.amount).match(/^(\d+)(?:\.(\d{1,2}))?$/);
                const entry=totals.get(row.names[0]);
                if(!match||!entry)continue;
                entry[row.type]+=BigInt(match[1])*100n+BigInt((match[2]||"").padEnd(2,"0"));
            }
            const formatMinor=n=>{const sign=n<0n?"−":"";const abs=n<0n?-n:n;return sign+"PKR "+(abs/100n).toLocaleString("en-PK")+"."+String(abs%100n).padStart(2,"0")};
            for(const [name,t] of totals){
                const line=nodeOf("div","wallet-card");
                line.style.cssText="display:grid;gap:6px;margin:8px 0;min-width:0";
                line.append(nodeOf("strong","",name),nodeOf("span","","Income: "+formatMinor(t.income)),nodeOf("span","","Expenses: "+formatMinor(t.expense)),nodeOf("span","","Net: "+formatMinor(t.income-t.expense)));
                analytics.append(line);
            }

            text("walletTotal",money(book.total));
            text("walletDate","All entries through "+shortDate(day)+" · PKT");
            limit=6;cards();activity();controls();preview();
            text("walletState",pending?"Unconfirmed transfer. Retry the same request or refresh to check.":message);
            $("walletBody").hidden=false;
            if(message)info(message);
        }catch(e){
            if(!current())return;
            book=null;
            text("walletState",(message?message+" ":"")+"Wallets unavailable. Check the connection and Phase 10 SQL setup, then refresh.");
        }
    }
    on("walletRefresh","click",()=>{if(requireLogin())refresh()});
    on("walletAdd","click",()=>{openTransaction();$("paymentMethod").value=from.value});
    for(const el of [filter,kind])el.onchange=()=>{limit=6;activity()};
    on("walletMore","click",()=>{limit+=10;activity()});
    on("walletSwap","click",()=>{[from.value,to.value]=[to.value,from.value];cards();preview()});
    on("walletMax","click",()=>{$("walletAmount").value=String(Math.max(0,book.balances[from.value]));preview()});
    from.onchange=()=>{cards();preview()};
    to.onchange=preview;
    on("walletAmount","input",preview);
    on("walletEdit","click",()=>{review=null;controls();preview();$("walletAmount").focus()});
    on("walletForm","submit",async()=>{
        if(!book||busy||!currentUser)return;
        if(!review){
            const change=preview();
            if(!change)return;
            review={...change,source:from.value,destination:to.value,note:value("walletNote")};
            controls();$("walletSend").focus();info("Record "+money(change.amount)+" from "+from.value+" to "+to.value+"? Total stays "+money(book.total)+".");
            return;
        }
        const version=sessionVersion;
        if(!pending){
            const bytes=crypto.getRandomValues(new Uint8Array(16));
            bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
            const id=Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("").replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/,"$1-$2-$3-$4-$5");
            pending={p_owner:currentUser.id,p_request:id,p_source:review.source,p_destination:review.destination,p_amount:review.amount,p_note:review.note};
        }
        busy=true;controls();
        try{
            if(window.SFT_DEMO){
                sample.push({...review,id:pending.p_request,created_at:new Date().toISOString()});
            }else{
                const response=await db.rpc("sft_record_transfer",pending);
                if(version!==sessionVersion)return;
                if(response.error)throw response.error;
                if(response.data!==pending.p_request)throw Error("Unknown response");
            }
            if(version!==sessionVersion)return;
            const msg=money(review.amount)+" recorded · "+review.source+" → "+review.destination+".";
            pending=review=null;busy=false;
            $("walletAmount").value=$("walletNote").value="";
            filter.value=kind.value="";controls();await refresh(msg);
        }catch(e){
            if(version!==sessionVersion)return;
            busy=false;
            if(/INSUFFICIENT_BALANCE|INVALID_TRANSFER|SESSION_CHANGED|REQUEST_CHANGED/.test(e.message||"")){
                pending=review=null;controls();await refresh("Transfer declined. Check the latest balance and details.");
            }else{
                controls();info("Confirmation missing. Refresh or retry with the same reference before starting another transfer.");
            }
        }
    });
    on("walletExport","click",()=>{
        if(!currentUser||!book||!moves.length)return;
        const a=document.createElement("a");
        a.download="Superior-Transfers-"+today()+".json";
        a.href=URL.createObjectURL(new Blob([JSON.stringify(moves.map(({id,source,destination,amount,note,created_at})=>({id,source,destination,amount,note,created_at})),null,2)],{type:"application/json"}));
        a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
    });
    return {refresh,clear};
})();

/* --- app/navigation.js --- */
// One navigation path for the desktop sidebar, mobile tabs and in-app actions.
const sidebar = $("sidebar");
const drawerQuery = window.matchMedia("(max-width: 900px)");
const navLinks = [...document.querySelectorAll("[data-page]")];
const screens = new Map([...document.querySelectorAll("section.page")].map(page => [page.id, page]));
const main = $("mainContent");
let overlay = null;
let returnFocus = null;

function focusables(root) {
    return [...root.querySelectorAll('a[href],button,input,select,textarea,[tabindex="0"]')]
        .filter(el => el.getClientRects().length && !el.disabled && el.tabIndex >= 0);
}

function syncRail() {
    sidebar.inert = overlay !== sidebar && (!!overlay || drawerQuery.matches);
}
syncRail();
function setOverlay(element) {
    overlay = element;
    main.inert = !!overlay;
    syncRail();
    document.body.classList.toggle("overlay-open", !!overlay);
}

function setDrawer(open, trigger, restore = true) {
    if (overlay && overlay !== sidebar) return;
    if (open && !drawerQuery.matches) return;
    if (open) returnFocus = trigger || document.activeElement;
    sidebar.classList.toggle("open", open);
    $("drawerShade").hidden = !open;
    for (const id of ["menuToggle", "mobileMore"]) $(id).setAttribute("aria-expanded", String(open));
    if (open) {
        setOverlay(sidebar);
        $("drawerClose").focus({preventScroll:true});
    } else if (overlay === sidebar) {
        setOverlay(null);
        if (restore) returnFocus?.focus({preventScroll:true});
        returnFocus = null;
    }
}

let restoringView=false;
function recordView(page) {
    if(restoringView||!/^(https?:|file:)$/.test(location.protocol)||location.search||location.hash)return;
    try{
        const here=screens.has(activePage)?activePage:"dashboard";
        if(here===page)return;
        if(!history.state?.sftPage)history.replaceState({sftPage:here},"");
        history.pushState({sftPage:page},"");
    }catch{/* Private browsing may disable history writes. */}
}
window.addEventListener("popstate",event=>{
    const page=event.state?.sftPage;
    if(!screens.has(page))return;
    if(overlay&&overlay!==sidebar)return;
    restoringView=true;
    try{openPage(page)}finally{restoringView=false}
});
function openPage(page, focus = true) {
    if (!screens.has(page) || (overlay && overlay !== sidebar)) return;
    if(focus)recordView(page);
    activePage = page;
    $("toastContainer")?.replaceChildren();
    text("appMessage", "");
    for (const [name, section] of screens) section.hidden = name !== page;
    for (const link of navLinks) {
        const active = link.dataset.page === page;
        link.classList.toggle("active", active);
        if (active) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
    }
    $("mobileMore").classList.toggle("active", !$("mobileTabbar").querySelector("a.active"));
    const link = navLinks.find(item => item.dataset.page === page);
    const title = link?.dataset.title || link?.textContent.replace(link.querySelector(".nav-icon")?.textContent || "", "").trim();
    text("pageTitle", title || "Dashboard");
    document.title = (title || "Dashboard") + " · SUPERIOR Finance" + (window.SFT_DEMO?" Demo":"");
    setDrawer(false, null, false);
    if (focus) {
        $("pageTitle").focus({preventScroll:true});
        window.scrollTo({top:0, behavior:"instant"});
    }
    switch (page) {
        case "wallets": void wallets.refresh(); break;
        case "dashboard": renderDashboard(); break;
        case "analytics": renderAnalytics(); void forecast.refresh(); break;
        case "comparison": renderComparison(); break;
        case "reports": generateReport(); showReportRanges(); break;
        case "notifications": renderNotifications(); break;
        case "calendar": renderCalendar(); break;
        case "assistant": renderAssistant(); break;
    }
}

for (const link of navLinks) link.addEventListener("click", event => {
    event.preventDefault();
    openPage(link.dataset.page);
});
document.querySelector(".logo").addEventListener("click", event => {
    event.preventDefault();
    openPage("dashboard");
});
for (const id of ["menuToggle","mobileMore"]) on(id, "click", event => setDrawer(true, event.currentTarget));
for (const id of ["drawerShade","drawerClose"]) on(id, "click", () => setDrawer(false));
drawerQuery.addEventListener("change", () => { if (!drawerQuery.matches) setDrawer(false); syncRail(); });

function showModal(id) {
    const element = $(id);
    if (!element || overlay === element) return;
    if (overlay === sidebar) setDrawer(false);
    if (overlay) closeModal(overlay.id);
    returnFocus = document.activeElement;
    element.hidden = false;
    setOverlay(element);
    (focusables(element).find(el => el.tagName === "INPUT" && !el.readOnly) || focusables(element)[0])?.focus();
}

function closeModal(id) {
    const element = $(id);
    if (!element) return;
    element.hidden = true;
    if(id==="finder")resetFinder();
    if (overlay !== element) return;
    setOverlay(null);
    if (returnFocus?.isConnected) returnFocus.focus({preventScroll:true});
    returnFocus = null;
}

document.addEventListener("keydown", event => {
    if (!overlay) return;
    if (event.key === "Escape") {
        event.preventDefault();
        if (overlay === sidebar) setDrawer(false);
        else if (overlay.id === "authModal") $("closeAuth").click();
        else if (overlay.id === "recoveryModal") $("closeRecovery").click();
        else closeModal(overlay.id);
    }
    if (event.key !== "Tab") return;
    const items = focusables(overlay);
    if (!items.length) return event.preventDefault();
    const next = items.indexOf(document.activeElement) + (event.shiftKey ? -1 : 1);
    if (next < 0 || next >= items.length) {
        event.preventDefault();
        items[next < 0 ? items.length - 1 : 0].focus();
    }
});
for (const button of document.querySelectorAll('[data-action^="add-"]')) {
    button.addEventListener("click", () => openTransaction(button.dataset.action === "add-income" ? "income" : "expense"));
}
document.addEventListener("visibilitychange", () => {
    if (!document.hidden && activePage === "dashboard") renderDashboard();
});
new MutationObserver(() => {
    const dark = document.body.classList.contains("dark-mode");
    if (dark === ($("themeToggle").getAttribute("aria-pressed") === "true")) return;
    $("themeToggle").setAttribute("aria-pressed", String(dark));
    if (activePage === "dashboard") renderDashboard();
    if (activePage === "analytics") renderAnalytics();
}).observe(document.body, {attributes:true, attributeFilter:["class"]});
$("themeToggle").setAttribute("aria-pressed", String(document.body.classList.contains("dark-mode")));

// Colour is a device preference, independent of the account's light/dark setting.
const palettes = {forest:"Forest",ocean:"Ocean",iris:"Iris",clay:"Clay"};
const paletteKey = window.SFT_DEMO ? "sft.demo.palette" : "sft.palette";
const presetButtons = [];
function applyPalette(key,save=false) {
    if(!Object.hasOwn(palettes,key)) key="forest";
    document.body.dataset.palette=key;
    document.querySelector("[data-palette-name]").textContent=palettes[key];
    for(const item of presetButtons) item.setAttribute("aria-pressed",String(item.dataset.swatch===key));
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content',getComputedStyle(document.body).getPropertyValue('--accent').trim());
    if(save){
        try{
            localStorage.setItem(paletteKey,key);
            text("paletteStatus",palettes[key]+" saved on this browser.");
        }catch{
            text("paletteStatus","Preview only. Browser storage is unavailable.");
        }
        if(activePage==="dashboard") renderDashboard();
        if(activePage==="analytics") renderAnalytics();
    }
}
for(const group of document.querySelectorAll(".swatches,.preset-grid")){
    for(const [key,name] of Object.entries(palettes)){
        const item=document.createElement("button");
        item.type="button";
        item.dataset.swatch=key;
        item.title=name;
        item.setAttribute("aria-label",name);
        if(group.classList.contains("preset-grid"))item.textContent=name;
        item.addEventListener("click",()=>applyPalette(key,true));
        group.append(item);
        presetButtons.push(item);
    }
}
let initialPalette;
try {initialPalette=localStorage.getItem(paletteKey)} catch { /* Use the default palette. */ }
applyPalette(initialPalette);

/* --- ui/actions.js --- */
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

/* --- ui/modules.js --- */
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

/* --- app/start.js --- */
// Defer network calls until the auth event callback has returned.
function reportLoadError() {
    showLoading(false);
    text("connectionStatus", "Could not open this workspace. Reload to try again.");
}
let recoveryVersion = null;

function closeRecovery() {
    recoveryVersion = null;
    $("recoveryForm").reset();
    for(const id of ["newPassword","repeatPassword"]){$(id).type="password";const btn=$("toggle"+id);btn.textContent="Show";btn.setAttribute("aria-pressed","false");btn.removeAttribute("aria-label");}
    $("savePassword").disabled = false;
    text("recoveryMessage", "");
    closeModal("recoveryModal");
}
on("closeRecovery", "click", closeRecovery);
on("recoveryForm", "submit", async event => {
    event.preventDefault();
    const version = recoveryVersion;
    if (!currentUser || version !== sessionVersion || $("savePassword").disabled) return;
    const password = $("newPassword").value;
    if (password.length < 8 || password !== $("repeatPassword").value) {
        return text("recoveryMessage", "Use at least 8 characters and enter the same password twice.");
    }
    $("savePassword").disabled = true;
    try {
        const {error} = await db.auth.updateUser({password});
        if (version !== sessionVersion || version !== recoveryVersion) return;
        if (error) throw error;
        closeRecovery();
        notify("Password updated successfully.");
    } catch {
        if (version === recoveryVersion) text("recoveryMessage", "Could not update the password. Try again or request a fresh recovery link.");
    } finally {
        if (version === recoveryVersion) $("savePassword").disabled = false;
    }
});

if (db) {
    showLoading(true);
    db.auth.onAuthStateChange((event, session) => {
        setTimeout(() => {
            handleSession(session, event).catch(reportLoadError);
            if (event === "PASSWORD_RECOVERY" && currentUser) {
                recoveryVersion = sessionVersion;
                showModal("recoveryModal");
            }
        }, 0);
    });
} else {
    handleSession(null, "UNAVAILABLE").catch(reportLoadError);
    $("authOpen").textContent = "Live demo";
    $("authOpen").addEventListener("click", () => { window.location.href = "demo.html"; });
}

})();
