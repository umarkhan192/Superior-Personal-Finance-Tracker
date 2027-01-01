// TRANSACTION MANAGEMENT

function openTransaction(type = "expense", item = null) {
    if (!requireLogin()) return;

    $("transactionForm").reset();

    editingId = item?.id || null;

    const fields = {
        transactionType: item?.type || type,
        title: item?.title || "",
        amount: item?.amount || "",
        category: item?.category || "",
        paymentMethod: item?.payment_method || "Cash",
        date: item?.date || today(),
        notes: item?.notes || ""
    };

    Object.entries(fields).forEach(([id, content]) => {
        const field = $(id);

        if (!field) return;

        if (
            field.tagName === "SELECT" &&
            content &&
            !Array.from(field.options).some(
                option => option.value === String(content)
            )
        ) {
            field.add(new Option(content, content));
        }

        if (content !== "" || field.tagName !== "SELECT") {
            field.value = content;
        }
    });

    text(
        "transactionHeading",
        item ? "Edit Transaction" : "Add Transaction"
    );

    syncTransactionForm();
    showModal("transactionModal");
}

on("closeModal", "click", () => {
    closeModal("transactionModal");
});

on("transactionForm", "submit", async event => {
    event.preventDefault();

    if (!requireLogin()) return;

    const amount = formAmount(value("amount"));

    if (!Number.isFinite(amount) || amount <= 0) {
        notify("Enter a valid amount.");
        return;
    }

    const record = {
        user_id: currentUser.id,
        title: value("title"),
        type: value("transactionType"),
        amount,
        category: value("category"),
        payment_method: value("paymentMethod") || "Cash",
        date: value("date"),
        notes: value("notes")
    };

    if (
        !record.title ||
        !record.category ||
        !record.date ||
        !["income", "expense"].includes(record.type)
    ) {
        notify("Complete all required fields.");
        return;
    }

    const version = sessionVersion;

    const button = event.target.querySelector(
        'button[type="submit"]'
    );

    if (button) button.disabled = true;

    try {
        const result = editingId
            ? await db.from("transactions")
                .update(record)
                .eq("id", editingId)
                .eq("user_id", record.user_id)
                .select("id")
                .single()

            : await db.from("transactions")
                .insert(record)
                .select("id")
                .single();

        if (result.error) throw result.error;

        if (version !== sessionVersion) return;

        editingId = null;

        closeModal("transactionModal");

        if(activePage==="dashboard")period=record.date.slice(0,7)===currentMonth()?"":record.date.slice(0,7);
        notify("Transaction saved successfully.");

        await loadData(version);

    } catch (error) {
        if (version === sessionVersion) {
            notify(error.message);
        }
    } finally {
        if (button) button.disabled = false;
    }
});

async function deleteRecord(table, id) {
    if (!requireLogin()) return;

    if (!confirm("Delete this record?")) return;

    const version = sessionVersion;

    try {
        const { error } = await db.from(table)
            .delete()
            .eq("id", id)
            .eq("user_id", currentUser.id)
            .select("id")
            .single();

        if (error) throw error;

        if (version !== sessionVersion) return;

        notify("Record deleted successfully.");

        await loadData(version);

    } catch (error) {
        if (version === sessionVersion) {
            notify(error.message);
        }
    }
}

// REUSABLE UI ELEMENTS

function createButton(label, className, handler) {
    const button = document.createElement("button");

    button.type = "button";
    button.textContent = label;
    button.className = className;

    button.onclick = async () => {
        button.disabled = true;

        try {
            await handler();
        } catch (error) {
            notify(error.message);
        } finally {
            button.disabled = false;
        }
    };

    return button;
}

function createRow(title, details) {
    const row = document.createElement("div");

    row.className = "transaction-item";

    const info = document.createElement("div");

    info.className = "transaction-info";

    const heading = document.createElement("h3");

    heading.textContent = title;

    const description = document.createElement("p");

    description.textContent = details;

    info.append(heading, description);

    const actions = document.createElement("div");

    actions.className = "transaction-right";

    row.append(info, actions);

    return { row, info, actions };
}

// TRANSACTION LISTS

function renderRows(id, records, editable = true) {
    const container = $(id);

    if (!container) return;

    container.replaceChildren();

    if (!records.length) {
        container.textContent = "No transactions found.";
        return;
    }

    records.forEach(item => {
        const { row, actions } = createRow(
            item.title,
            `${item.category} | ${item.date}`
        );

        const amount = document.createElement("strong");

        amount.className = "transaction-amount " + item.type;

        amount.textContent =
            (item.type === "income" ? "+ " : "- ") +
            money(item.amount);

        actions.appendChild(amount);

        if (editable) {
            actions.append(
                createButton(
                    "Edit",
                    "edit-btn",
                    () => openTransaction(item.type, item)
                ),
                createButton(
                    "Delete",
                    "delete-btn",
                    () => deleteRecord("transactions", item.id)
                )
            );
        }

        container.appendChild(row);
    });
}

// SEARCH AND FILTERS

let ledgerKind="";
function setLedgerKind(kind) {
    ledgerKind=kind;
    for(const b of $("kindFilter").querySelectorAll("button")) b.setAttribute("aria-pressed",String(b.dataset.ledgerKind===kind));
}
on("kindFilter","click",event=>{
    const b=event.target.closest("button[data-ledger-kind]");
    if(!b)return;
    setLedgerKind(b.dataset.ledgerKind);
    renderFiltered("transactions");
});
on("compactRows","click",()=>{
    const dense=$("transactionsList").classList.toggle("dense");
    $("compactRows").setAttribute("aria-pressed",String(dense));
});
function renderFiltered(prefix, type = null) {
    if(prefix==="transactions" && ledgerKind)type=ledgerKind;
    const search = value(prefix + "Search").toLowerCase();
    const month = value(prefix + "Month");
    const category = value(prefix + "Category");

    if (prefix==="transactions")displayWeekFilter();
    const records = transactions.filter(item => {
        if(prefix==="transactions" && weekFilter){
            const day=Number(item.date.slice(8,10));
            if(day<weekFilter.start || day>weekFilter.end)return false;
        }
        return (
            (!type || item.type === type) &&
            (!month || item.date.startsWith(month)) &&
            (!category || category === "all" ||
                item.category === category) &&
            (
                item.title.toLowerCase().includes(search) ||
                item.category.toLowerCase().includes(search) || String(item.payment_method||"").toLowerCase().includes(search)
            )
        );
    });

    renderList(prefix + "List", records);
}

function updateCategories() {
    ["income", "expenses", "transactions"].forEach(prefix => {
        const select = $(prefix + "Category");

        if (!select || select.tagName !== "SELECT") return;

        const selected = select.value;

        const categories = [...new Set(
            transactions.map(item => item.category)
        )].sort();

        select.replaceChildren(
            new Option("All Categories", "")
        );

        categories.forEach(category => {
            select.add(new Option(category, category));
        });

        if (categories.includes(selected)) {
            select.value = selected;
        }
    });
}

["income", "expenses", "transactions"].forEach(prefix => {
    ["Search", "Month", "Category"].forEach(suffix => {
        on(prefix + suffix, "input", () => {
            if(prefix==="transactions" && suffix==="Month")weekFilter=null;
            renderFiltered(
                prefix,
                prefix === "income"
                    ? "income"
                    : prefix === "expenses"
                        ? "expense"
                        : null
            );
        });
    });
});
