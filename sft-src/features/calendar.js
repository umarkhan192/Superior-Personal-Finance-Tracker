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
