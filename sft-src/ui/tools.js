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
