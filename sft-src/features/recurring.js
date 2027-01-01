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
