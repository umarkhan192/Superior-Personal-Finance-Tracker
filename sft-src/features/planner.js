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
