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
