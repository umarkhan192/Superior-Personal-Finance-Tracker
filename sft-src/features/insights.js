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
