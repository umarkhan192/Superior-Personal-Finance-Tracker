// FINANCIAL ANALYTICS

if ($("analyticsMonth")) {
    $("analyticsMonth").value = currentMonth();
}

function renderAnalyticsCharts(records) {
    const categories = expensesByCategory(records);
    const dailyIncome = new Map();
    const dailyExpenses = new Map();
    for (const row of records) {
        const group = row.type === "income" ? dailyIncome : dailyExpenses;
        group.set(row.date, addMoney(group.get(row.date) || 0, row.amount));
    }

    analyticsChart(
        "analyticsCategoryChart",
        "doughnut",
        [...categories.keys()],
        [{
            data: [...categories.values()],
            backgroundColor: [
                "#7650e8",
                "#10b981",
                "#ef4444",
                "#f59e0b",
                "#3b82f6",
                "#ec4899"
            ]
        }]
    );

    const dates = [...new Set(
        records.map(item => item.date)
    )].sort();

    analyticsChart(
        "analyticsTrendChart",
        "line",
        dates,
        [
            {
                label: "Income",
                data: dates.map(date =>
                    dailyIncome.get(date) || 0
                ),
                borderColor: "#10b981",
                tension: 0.3
            },
            {
                label: "Expenses",
                data: dates.map(date =>
                    dailyExpenses.get(date) || 0
                ),
                borderColor: "#ef4444",
                tension: 0.3
            }
        ]
    );

}
// FINANCIAL REPORTS

if ($("reportFrom")) {
    $("reportFrom").value = currentMonth() + "-01";
}

if ($("reportTo")) {
    $("reportTo").value = today();
}

function getReportRecords() {
    const from = value("reportFrom");
    const to = value("reportTo");

    if (from && to && from > to) {
        throw new Error("Invalid report date range.");
    }

    return transactions.filter(item =>
        (!from || item.date >= from) &&
        (!to || item.date <= to)
    );
}

function exportReportCSV() {
    try {
        const records = getReportRecords();

        if (!records.length) {
            notify("No records available to export.");
            return;
        }

        const rows = [
            [
                "Date",
                "Title",
                "Type",
                "Category",
                "Amount (PKR)",
                "Payment Method",
                "Notes"
            ],

            ...records.map(item => [
                item.date,
                item.title,
                item.type,
                item.category,
                item.amount,
                item.payment_method,
                item.notes
            ])
        ];

        const csv = rows.map(row =>
            row.map(csvCell).join(",")
        ).join("\r\n");

        const blob = new Blob(
            ["\uFEFF", csv],
            { type: "text/csv;charset=utf-8;" }
        );

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download =
            "SUPERIOR-Finance-Report-" + today() + ".csv";

        document.body.appendChild(link);

        link.click();
        link.remove();

        setTimeout(() => URL.revokeObjectURL(url), 1000);

        notify("Report exported successfully.");

    } catch (error) {
        notify(error.message);
    }
}

// REPORT BUTTONS

document.querySelectorAll("[data-action]").forEach(button => {
    const action = button.dataset.action;

    if (action === "export-csv") {
        button.addEventListener("click", exportReportCSV);
    }

    if (action === "print-report") {
        button.addEventListener("click", () => {
            if (generateReport()) {
                window.print();
            }
        });
    }
});
