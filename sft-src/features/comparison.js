const renderComparison = (() => {
    const page = $("comparison");
    const input = $("cmpMonth");

    if (!page || !input) return;

    function make(tag, cls, label) {

        const el = document.createElement(tag);

        el.className = cls;

        if (label !== undefined) {
            el.textContent = label;
        }

        return el;
    }

    // ACCURATE COMPARISON PERIODS

    function periods(monthKey, nowKey) {

        const valid =
            /^\d{4}-(0[1-9]|1[0-2])$/.test(monthKey);

        if (
            !valid ||
            monthKey < "1900-02" ||
            monthKey > nowKey.slice(0, 7)
        ) {
            throw new Error(
                "Select a valid past or current month."
            );
        }

        const [year, month] =
            monthKey.split("-").map(Number);

        const previousDate = new Date(
            year,
            month - 2,
            1
        );

        const previousKey =
            previousDate.getFullYear() + "-" +
            String(previousDate.getMonth() + 1)
                .padStart(2, "0");

        const partial =
            monthKey === nowKey.slice(0, 7);

        const selectedDays =
            new Date(year, month, 0).getDate();

        const previousDays =
            new Date(year, month - 1, 0).getDate();

        const day = Number(
            nowKey.slice(8, 10)
        );

        const cutoff = partial
            ? day
            : selectedDays;

        const previousCutoff = partial
            ? Math.min(day, previousDays)
            : previousDays;

        const end = (key, d) =>
            key + "-" +
            String(d).padStart(2, "0");

        return {

            selected: [
                monthKey + "-01",
                end(monthKey, cutoff)
            ],

            previous: [
                previousKey + "-01",
                end(previousKey, previousCutoff)
            ],

            partial
        };
    }

    function within(rows, range) {

        return rows.filter(t =>
            typeof t.date === "string" &&
            t.date.slice(0, 10) >= range[0] &&
            t.date.slice(0, 10) <= range[1]
        );
    }

    const round = n =>
        Math.round(n * 100) / 100;

    function change(
        current,
        previous,
        percent = true
    ) {

        const delta = round(current - previous);

        if (!delta) return "No change";

        let label =
            (delta > 0 ? "Up " : "Down ") +
            money(Math.abs(delta));

        if (
            percent &&
            previous > 0 &&
            current >= 0
        ) {
            label += " (" +
                Math.abs(
                    delta / previous * 100
                ).toFixed(1) +
                "%)";
        }

        else if (
            percent &&
            previous === 0 &&
            current > 0
        ) {
            label += " (new activity)";
        }

        return label;
    }

    // SUMMARY CARDS

    function metric(
        title,
        current,
        previous,
        delta,
        tone
    ) {

        const card = make(
            "div",
            "v69-metric"
        );

        card.append(

            make("span", "v69-label", title),

            make("strong", "v69-value", current),

            make(
                "small",
                "v69-prior",
                "Previous: " + previous
            ),

            make(
                "span",
                "v69-change " + tone,
                delta
            )
        );

        return card;
    }

    function rates(t) {

        return t.income > 0
            ? t.balance / t.income * 100
            : null;
    }

    function rateText(rate) {

        return rate === null
            ? "N/A"
            : rate.toFixed(1) + "%";
    }

    // CATEGORY ANALYSIS

    function spending(rows) {

        const map = new Map();

        rows.filter(
            t => t.type === "expense"
        ).forEach(t => {

            const category =
                t.category || "Uncategorized";

            map.set(
                category,

                addMoney(map.get(category) || 0, t.amount)
            );
        });

        return map;
    }

    function categories(current, previous) {

        const host = $("cmpCategories");

        host.replaceChildren(
            make(
                "h3",
                "",
                "Spending by category"
            )
        );

        const a = spending(current);
        const b = spending(previous);

        const names = [
            ...new Set([
                ...a.keys(),
                ...b.keys()
            ])
        ];

        if (!names.length) {

            host.appendChild(
                make(
                    "p",
                    "v69-empty",
                    "No expenses recorded in either period."
                )
            );

            return;
        }

        const rows = names.map(name => ({

            name,

            a: a.get(name) || 0,

            b: b.get(name) || 0
        }));

        rows.sort((x, y) =>
            Math.abs(y.a - y.b) -
            Math.abs(x.a - x.b)
        );

        const max = rows.reduce(
            (m, r) =>
                Math.max(m, r.a, r.b),
            1
        );

        rows.forEach(r => {

            const card = make(
                "div",
                "v69-category"
            );

            const heading = make(
                "div",
                "v69-category-heading"
            );

            heading.append(

                make("strong", "", r.name),

                make(
                    "span",
                    "",
                    change(r.a, r.b)
                )
            );

            card.appendChild(heading);

            [

                ["Selected", r.a, "v69-bar-current"],

                ["Previous", r.b, "v69-bar-previous"]

            ].forEach(([name, amount, cls]) => {

                const label = make(
                    "div",
                    "v69-bar-label"
                );

                label.append(
                    make("span", "", name),

                    make(
                        "strong",
                        "",
                        money(amount)
                    )
                );

                const track = make(
                    "div",
                    "v69-bar-track"
                );

                const fill = make(
                    "div",
                    cls
                );

                fill.style.width = Math.max(
                    0,
                    Math.min(
                        100,
                        amount / max * 100
                    )
                ) + "%";

                track.appendChild(fill);

                card.append(label, track);
            });

            host.appendChild(card);
        });
    }

    // MAIN COMPARISON RENDERER

    function renderComparison() {

        const guest = !currentUser;

        $("cmpGuest").hidden = !guest;

        $("cmpWorkspace").hidden = guest;

        const host = $("cmpMetrics");

        host.replaceChildren();

        $("cmpCategories").replaceChildren();

        $("cmpPeriod").textContent = "";

        if (guest) return;

        input.max = currentMonth();

        if (!input.value) {
            input.value = currentMonth();
        }

        let range;

        try {
            range = periods(input.value, today());
        }

        catch (error) {

            $("cmpPeriod").textContent =
                error.message;

            return;
        }

        const selected = within(
            transactions,
            range.selected
        );

        const previous = within(
            transactions,
            range.previous
        );

        const a = totals(selected);
        const b = totals(previous);

        const r1 = rates(a);
        const r2 = rates(b);

        const rateChange =
            r1 === null || r2 === null
                ? "Not comparable"
                : (r1 - r2 > 0 ? "+" : "") +
                    (r1 - r2).toFixed(1) +
                    " percentage points";

        $("cmpPeriod").textContent =

            range.selected.join(" to ") +

            " vs " +

            range.previous.join(" to ") +

            (range.partial
                ? " | Month-to-date"
                : " | Full months"
            ) +

            " | Records: " +

            selected.length +

            " vs " +

            previous.length;

        host.append(

            metric(
                "Income",
                money(a.income),
                money(b.income),
                change(a.income, b.income),
                a.income > b.income
                    ? "v69-good"
                    : ""
            ),

            metric(
                "Expenses",
                money(a.expenses),
                money(b.expenses),
                change(a.expenses, b.expenses),
                a.expenses > b.expenses
                    ? "v69-danger"
                    : ""
            ),

            metric(
                "Net balance",
                money(a.balance),
                money(b.balance),
                change(
                    a.balance,
                    b.balance,
                    false
                ),

                a.balance > b.balance
                    ? "v69-good"
                    : a.balance < b.balance
                        ? "v69-danger"
                        : ""
            ),

            metric(
                "Savings rate",
                rateText(r1),
                rateText(r2),
                rateChange,
                ""
            )
        );

        if (!selected.length || !previous.length) {

            host.appendChild(
                make(
                    "p",
                    "v69-empty",
                    "One or both periods have no recorded transactions. Comparison reflects recorded data only."
                )
            );
        }

        categories(selected, previous);
    }

    input.value = currentMonth();

    on(
        "cmpMonth",
        "change",
        renderComparison
    );

    on("cmpCurrent", "click", () => {

        input.value = currentMonth();

        renderComparison();
    });

    on("cmpSignIn", "click", () =>
        $("authOpen")?.click()
    );

    return renderComparison;
})();
