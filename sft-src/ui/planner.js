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
