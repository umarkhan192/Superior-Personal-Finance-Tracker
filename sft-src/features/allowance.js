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
