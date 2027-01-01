const { analyticsChart, renderAnalytics, generateReport } = (() => {
    const make = (tag, cls, label) => {
        const el = document.createElement(tag);

        el.className = cls;

        if (label !== undefined) {
            el.textContent = label;
        }

        return el;
    };

    // FINANCIAL SUMMARY CARDS

    function metrics(id, records, analytics) {
        const box = $(id);

        if (!box) return;

        const t = totals(records);

        const grid = make("div", "v65-metrics");

        const rate = t.income > 0
            ? (t.balance / t.income * 100).toFixed(1) + "%"
            : "N/A";

        [
            ["Income", money(t.income), "v65-income"],
            ["Expenses", money(t.expenses), "v65-expense"],
            [
                "Net balance",
                money(t.balance),
                t.balance < 0 ? "v65-expense" : "v65-income"
            ],
            analytics
                ? ["Savings rate", rate, ""]
                : ["Transactions", String(records.length), ""]
        ].forEach(([label, amount, tone]) => {

            const tile = make(
                "div",
                "v65-metric " + tone
            );

            tile.append(
                make("span", "", label),
                make("strong", "", amount)
            );

            grid.appendChild(tile);
        });

        box.replaceChildren(grid);
    }

    // PREMIUM CHARTS

    function analyticsChart(id, type, labels, datasets) {

        const canvas = $(id);

        if (!canvas) return;

        const host = canvas.parentElement;

        charts[id]?.destroy();

        delete charts[id];

        host.querySelector(".v65-chart-empty")?.remove();

        const hasData = currentUser && datasets.some(d =>
            Array.isArray(d.data) &&
            d.data.some(n =>
                Number.isFinite(Number(n)) &&
                Number(n) !== 0
            )
        );

        function empty(message) {
            canvas.hidden = true;

            host.appendChild(
                make("div", "v65-chart-empty", message)
            );
        }

        host.querySelector(".chart-values")?.remove();
        if (hasData && !window.Chart) return chartValues(canvas, labels, datasets);
        if (!hasData) {
            return empty(
                !currentUser
                    ? "Sign in to view analytics."
                    : !hasData
                        ? "No matching data for this month."
                        : "Chart unavailable. Refresh to retry."
            );
        }

        canvas.hidden = false;

        const theme = getComputedStyle(document.body);

        const muted =
            theme.getPropertyValue("--muted").trim() ||
            "#667085";

        const border =
            theme.getPropertyValue("--border").trim() ||
            "#dfe4ef";

        const surface =
            theme.getPropertyValue("--surface").trim() ||
            "#ffffff";

        const doughnut = type === "doughnut";

        const colors = [
            "#7950e8",
            "#10b981",
            "#f59e0b",
            "#3b82f6",
            "#ec4899",
            "#64748b",
            "#ef4444"
        ];

        try {
            charts[id] = new window.Chart(canvas, {
                type,

                data: {
                    labels,

                    datasets: datasets.map(d =>
                        doughnut
                            ? {
                                ...d,
                                backgroundColor: labels.map(
                                    (_, i) =>
                                        colors[i % colors.length]
                                ),
                                borderColor: surface,
                                borderWidth: 3,
                                hoverOffset: 5
                            }
                            : {
                                ...d,
                                borderWidth: 2.5,
                                pointRadius: 3,
                                pointHoverRadius: 5,
                                tension: .2
                            }
                    )
                },

                options: {
                    responsive: true,
                    maintainAspectRatio: false,

                    ...(doughnut
                        ? { cutout: "66%" }
                        : {}
                    ),

                    interaction: {
                        mode: doughnut ? "nearest" : "index",
                        intersect: doughnut
                    },

                    plugins: {
                        legend: {
                            position: "bottom",

                            labels: {
                                color: muted,
                                usePointStyle: true,
                                boxWidth: 8,
                                padding: 12
                            }
                        },

                        tooltip: {
                            callbacks: {
                                label: ctx =>
                                    (
                                        doughnut
                                            ? ctx.label
                                            : ctx.dataset.label
                                    ) +
                                    ": " +
                                    money(
                                        doughnut
                                            ? ctx.parsed
                                            : ctx.parsed.y
                                    )
                            }
                        }
                    },

                    ...(doughnut ? {} : {
                        scales: {
                            x: {
                                ticks: {
                                    color: muted,
                                    maxTicksLimit: 6,
                                    maxRotation: 0
                                },
                                grid: {
                                    display: false
                                }
                            },

                            y: {
                                beginAtZero: true,

                                ticks: {
                                    color: muted
                                },

                                grid: {
                                    color: border
                                }
                            }
                        }
                    })
                }
            });

        } catch (error) {
            console.error("Analytics chart:", error);

            empty("Chart unavailable. Refresh to retry.");
        }
    };

    // ANALYTICS LAYOUT

    const analytics = $("analytics");

    const summary = $("analyticsSummary");

    const chartGrid = analytics?.querySelector(".lower-grid");

    if (summary && chartGrid) {
        chartGrid.before(summary);
    }

    [
        [
            "analyticsCategoryChart",
            "Spending by category"
        ],
        [
            "analyticsTrendChart",
            "Income and expenses by date"
        ]
    ].forEach(([id, label]) => {
        const host = $(id)?.parentElement;

        if (!host) return;

        const card = make("div", "v65-chart-card");

        host.before(card);

        card.append(
            make("h3", "", label),
            host
        );
    });

    const reportPeriod = make("p", "v65-report-period");

    $("reportSummary")?.before(reportPeriod);

    // EXPENSE CATEGORY BREAKDOWN

    function categoryList(records) {
        let panel = $("v65Categories");

        if (!panel) {
            panel = make("div", "v65-categories");

            panel.id = "v65Categories";

            analytics?.appendChild(panel);
        }

        const groups = expensesByCategory(records);
        const total = totals(records).expenses;

        panel.hidden = !currentUser || total <= 0;

        panel.replaceChildren();

        if (panel.hidden) return;

        panel.appendChild(
            make("h3", "", "Expense categories")
        );

        [...groups.entries()]
            .sort((a, b) => b[1] - a[1])
            .forEach(([name, amount]) => {

                const row = make("div", "v65-category");

                const line = make("div", "v65-category-line");

                const percent = amount / total * 100;

                line.append(
                    make("span", "", name),

                    make(
                        "strong",
                        "",
                        money(amount) +
                            " - " +
                            percent.toFixed(1) +
                            "%"
                    )
                );

                const track = make("div", "progress-track");

                const fill = make("div", "progress-fill");

                fill.style.width =
                    Math.max(0, Math.min(100, percent)) + "%";

                track.appendChild(fill);

                row.append(line, track);

                panel.appendChild(row);
            });
    }

    function renderAnalytics() {

        const records = currentUser
            ? transactions.filter(t =>
                t.date.startsWith(
                    value("analyticsMonth") || currentMonth()
                )
            )
            : [];

        renderAnalyticsCharts(records);
        if (currentUser) {
            metrics("analyticsSummary", records, true);
        } else {
            text(
                "analyticsSummary",
                "Sign in to view your monthly financial activity."
            );
        }

        categoryList(records);
    };

    $("analyticsMonth")?.addEventListener(
        "change",
        renderAnalytics
    );

    // PROFESSIONAL REPORT GENERATOR

    function setExports(enabled) {
        document.querySelectorAll(
            '#reports [data-action="export-csv"], ' +
            '#reports [data-action="print-report"]'
        ).forEach(button => {
            button.disabled = !enabled;
        });
    }

    function generateReport() {
        const list = $("reportList");

        reportPeriod.textContent = "";

        if (!currentUser) {
            text(
                "reportSummary",
                "Sign in to generate a financial report."
            );

            list?.replaceChildren();

            setExports(false);

            return false;
        }

        try {
            const records = [...getReportRecords()]
                .sort((a, b) =>
                    String(b.date).localeCompare(String(a.date))
                );

            metrics("reportSummary", records, false);

            reportPeriod.textContent =
                (value("reportFrom") || "Any start date") +
                " to " +
                (value("reportTo") || "Any end date");

            renderList("reportList", records, false);

            if (!records.length && list) {
                list.textContent =
                    "No transactions in this date range.";
            }

            setExports(records.length > 0);

            return records.length > 0;

        } catch (error) {

            text(
                "reportSummary",
                "Select a valid date range."
            );

            list?.replaceChildren();

            setExports(false);

            notify(error.message);

            return false;
        }
    };

    document.querySelectorAll(
        '[data-action="generate-report"]'
    ).forEach(button => {

        button.addEventListener("click", generateReport);
    });

    ["reportFrom", "reportTo"].forEach(id =>
        on(id, "change", generateReport)
    );

    return { analyticsChart, renderAnalytics, generateReport };
})();
