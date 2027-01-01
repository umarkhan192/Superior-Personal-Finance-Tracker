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
