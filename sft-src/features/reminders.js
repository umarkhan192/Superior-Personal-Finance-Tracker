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
