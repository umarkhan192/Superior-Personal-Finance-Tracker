const renderList = (() => {
    const views = {
        incomeList: {
            prefix: "income",
            type: "income"
        },
        expensesList: {
            prefix: "expenses",
            type: "expense"
        },
        transactionsList: {
            prefix: "transactions",
            type: null
        }
    };

    function make(tag, cls, label) {
        const node = document.createElement(tag);

        node.className = cls;

        if (label !== undefined) {
            node.textContent = label;
        }

        return node;
    }

    function isFiltered(prefix) {
        if(prefix==="transactions" && ledgerKind)return true;
        const category = value(prefix + "Category");

        return Boolean(
            value(prefix + "Search") || value(prefix + "Order") || (prefix==="transactions"&&weekFilter) ||
            value(prefix + "Month") ||
            (category && category !== "all")
        );
    }

    function clearFilters(view) {
        if(view.prefix==="transactions")setLedgerKind("");
        if(view.prefix==="transactions")weekFilter=null;
        ["Search", "Month", "Category", "Order"].forEach(suffix => {
            const field = $(view.prefix + suffix);

            if (field) field.value = "";
        });

        renderFiltered(view.prefix, view.type);
    }

    function dateLabel(date) {
        const parsed = new Date(date + "T00:00:00");

        return Number.isNaN(parsed.getTime())
            ? date || "Date unavailable"
            : parsed.toLocaleDateString("en-PK", {
                day: "numeric",
                month: "short",
                year: "numeric"
            });
    }

    function stat(label, amount, cls = "") {
        const box = make("div", "v63-stat " + cls);

        box.append(
            make("span", "", label),
            make("strong", "", amount)
        );

        return box;
    }

    function renderList(id, records, editable = true, limit=50) {
        const view = views[id];

        if (!view) {
            return renderRows(id, records, editable);
        }

        const list = $(id);

        if (!list) return;

        const order=value(view.prefix+"Order");
        refreshLedgerTools(view.prefix);
        const sorted = sortLedger(records,order);
        renderRows(id, sorted.slice(0,limit), editable);
        if(sorted.length>limit){
            const more=make("button","more-ledger","Show more · "+limit+" of "+sorted.length);
            more.type="button";
            const version=sessionVersion;
            more.onclick=()=>{
                if(version!==sessionVersion)return;
                renderList(id,records,editable,limit+50);
                const next=list.querySelectorAll(".transaction-item")[limit];
                if(next){next.tabIndex=-1;next.focus({preventScroll:true});next.scrollIntoView({block:"nearest"})}
            };
            list.append(more);
        }

        const filters = list.parentElement.querySelector(
            ".transaction-filters"
        );

        if (filters) {
            let clear = filters.querySelector(".v63-clear");

            if (!clear) {
                clear = make(
                    "button",
                    "v63-clear",
                    "Clear filters"
                );

                clear.type = "button";

                clear.addEventListener("click", () =>
                    clearFilters(view)
                );

                filters.appendChild(clear);
            }

            clear.disabled = !isFiltered(view.prefix);
        }

        let summary = $(view.prefix + "V63Summary");

        if (!summary) {
            summary = make("div", "v63-summary");

            summary.id = view.prefix + "V63Summary";

            list.before(summary);
        }

        summary.hidden = !currentUser;
        summary.replaceChildren();

        if (currentUser) {
            const combined = totals(sorted);

            summary.appendChild(
                stat("Matching records", String(sorted.length))
            );

            if (!view.type) summary.appendChild(stat("Filtered net",masked?"••••••":money(combined.balance),combined.balance<0?"v63-expense":"v63-income"));
            if (view.type !== "expense") {
                summary.appendChild(
                    stat(
                        "Filtered income",
                        money(combined.income),
                        "v63-income"
                    )
                );
            }

            if (view.type !== "income") {
                summary.appendChild(
                    stat(
                        "Filtered expenses",
                        money(combined.expenses),
                        "v63-expense"
                    )
                );
            }
        }

        if (!sorted.length) {
            list.replaceChildren();

            const empty = make("div", "v63-empty");

            const icon = make(
                "span",
                "v63-empty-icon",
                String.fromCharCode(8644)
            );

            icon.setAttribute("aria-hidden", "true");

            const filtered = isFiltered(view.prefix);

            const heading = !currentUser
                ? "Sign in to view records"
                : filtered
                    ? "No matching transactions"
                    : "No transactions recorded";

            const detail = !currentUser
                ? "Your personal records are private."
                : filtered
                    ? "Try changing or clearing the filters."
                    : "Add a record to start tracking your money.";

            const button = make(
                "button",
                "v63-clear",
                !currentUser
                    ? "Sign in"
                    : filtered
                        ? "Clear filters"
                        : "Add transaction"
            );

            button.type = "button";

            button.addEventListener("click", () => {
                if (!currentUser) {
                    $("authOpen")?.click();
                } else if (filtered) {
                    clearFilters(view);
                } else {
                    openTransaction(view.type || "expense");
                }
            });

            empty.append(
                icon,
                make("strong", "", heading),
                make("p", "", detail),
                button
            );

            list.appendChild(empty);

            return;
        }

        const rows = Array.from(
            list.querySelectorAll(":scope > .transaction-item")
        );

        let previousDate = null;

        rows.forEach((row, index) => {
            const item = sorted[index];

            if (!item) return;

            const date = String(item.date || "").slice(0, 10);

            if (date !== previousDate&&order!=="high"&&order!=="low") {
                row.before(
                    make("h4", "v63-date-heading", dateLabel(date))
                );

                previousDate = date;
            }

            const style = item.type === "income"
                ? "income"
                : "expense";

            const icon = make(
                "span",
                "v63-record-icon v63-" + style,
                String.fromCharCode(
                    style === "income" ? 8601 : 8599
                )
            );

            icon.setAttribute("aria-hidden", "true");

            row.classList.add("v63-record");
            row.prepend(icon);

            const detail = row.querySelector(".transaction-info p");

            if (detail) {
                detail.textContent = item.category +
                    (item.payment_method
                        ? " - " + item.payment_method
                        : "")+((order==="high"||order==="low")?" · "+dateLabel(date):"");
            }
        });
    };

    return renderList;
})();
