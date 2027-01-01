const renderStudent = (() => {
    const heading = $("budgets")?.querySelector(".section-heading");
    if (!heading || $("v73Planner")) return;

    const categories = [
        "Hostel Rent",
        "Food",
        "Transport",
        "Education",
        "Internet",
        "Personal"
    ];

    const card = document.createElement("section");

    card.id = "v73Planner";
    card.className = "v73-planner";

    card.innerHTML = `
        <div class="v73-hero">
            <h3>Student & Hostel Budget Planner</h3>
            <p>Plan your monthly pocket money and living expenses.</p>
        </div>

        <form id="v73Form">

            <div class="v73-grid">

                <label>Month
                    <input id="v73Month" type="month" required>
                </label>

                <label>Pocket money (PKR)
                    <input id="v73Funds" type="number"
                        min="0.01" step="0.01"
                        max="999999999999.99" required>
                </label>

                ${categories.map((category, i) => `
                    <label>${category} (PKR)
                        <input id="v73Amount${i}"
                            type="number"
                            min="0"
                            max="999999999999.99"
                            step="0.01"
                            placeholder="0">
                    </label>
                `).join("")}

            </div>

            <div class="v73-summary">
                <div>
                    <span>Planned expenses</span>
                    <strong id="v73Total">Rs. 0</strong>
                </div>

                <div>
                    <span>Unallocated funds</span>
                    <strong id="v73Reserve">Rs. 0</strong>
                </div>
            </div>

            <div class="v73-track">
                <div id="v73Progress"></div>
            </div>

            <p id="v73Message" aria-live="polite"></p>

            <div class="v73-actions">
                <button type="button"
                    class="secondary-button"
                    id="v73Load">
                    Load saved plan
                </button>

                <button type="submit"
                    class="add-button"
                    id="v73Save">
                    Save monthly plan
                </button>
            </div>

            <p id="v73Result" aria-live="polite"></p>
        </form>
    `;

    heading.after(card);

    const form = $("v73Form");
    const month = $("v73Month");
    const funds = $("v73Funds");

    const inputs = categories.map(
        (_, i) => $("v73Amount" + i)
    );

    month.value = currentMonth();

    let busy = false;
    let lastUser = currentUser?.id || null;

    const connected = () =>
        !!currentUser &&
        ledgerStatus === "ready";

    const validMonth = () =>
        /^\d{4}-(0[1-9]|1[0-2])$/.test(month.value) &&
        month.value >= "1900-01" &&
        month.value <= "2100-12";

    function calculate() {

        const read = input => {

            const amount = formAmount(input.value || 0);

            if (!Number.isFinite(amount) ||
                amount < 0 ||
                amount > 999999999999.99) {

                throw new Error("Enter valid amounts.");
            }

            return Math.round(amount * 100);
        };

        const available = read(funds);

        const allocations = inputs.map(read);

        const total = allocations.reduce(
            (a, b) => a + b, 0
        );

        return {
            available,
            allocations,
            total,
            reserve: available - total
        };
    }

    function saved(category) {
        return budgets.find(b =>
            b.category === category &&
            String(b.month).slice(0, 7) === month.value
        );
    }

    function render() {

        let p;

        try {
            p = calculate();
        } catch (error) {
            text("v73Message", error.message);
            $("v73Save").disabled = true;
            return;
        }

        text("v73Total", money(p.total / 100));
        text("v73Reserve", money(p.reserve / 100));

        card.dataset.state =
            p.reserve < 0 ? "danger" : "normal";

        $("v73Progress").style.width = (
            p.available
                ? Math.min(100, p.total / p.available * 100)
                : p.total ? 100 : 0
        ) + "%";

        text(
            "v73Message",
            p.reserve < 0
                ? "Warning: Your plan exceeds your pocket money."
                : !connected()
                    ? "Sign in to save your monthly plan."
                    : "Your plan is within your monthly allowance."
        );

        $("v73Load").disabled =
            busy || !connected() || !validMonth();

        $("v73Save").disabled =
            busy || !connected() || !validMonth() ||
            p.available <= 0 || p.total <= 0 || p.reserve < 0;
    }

    form.addEventListener("input", render);

    $("v73Load").addEventListener("click", () => {

        if (!connected() || busy) return;

        funds.value = saved("Overall")?.amount || "";

        inputs.forEach((input, i) => {
            input.value = saved(categories[i])?.amount || "";
        });

        render();

        text("v73Result", "Saved monthly plan loaded.");
    });

    form.addEventListener("submit", async event => {

        event.preventDefault();

        if (!connected() || busy ||
            !validMonth() || !form.reportValidity()) return;

        let p;

        try {
            p = calculate();
        } catch (error) {
            text("v73Result", error.message);
            return;
        }

        if (p.available <= 0 || p.total <= 0 ||
            p.reserve < 0) return;

        if (categories.some((category, i) =>
            p.allocations[i] === 0 && saved(category))) {

            text("v73Result",
                "Remove unused existing category budgets from the budget list first.");

            return;
        }

        const userId = currentUser.id;
        const version = sessionVersion;
        const selectedMonth = month.value;

        const rows = [{
            user_id: userId,
            category: "Overall",
            month: selectedMonth + "-01",
            amount: p.available / 100
        }];

        categories.forEach((category, i) => {

            if (p.allocations[i] > 0) {

                rows.push({
                    user_id: userId,
                    category,
                    month: selectedMonth + "-01",
                    amount: p.allocations[i] / 100
                });
            }
        });

        if (!confirm(
            "Save monthly plan? Matching existing budgets will be updated."
        )) return;

        busy = true;
        render();

        try {

            const { error } = await db.from("budgets").upsert(
                rows,
                { onConflict: "user_id,category,month" }
            );

            if (error) throw error;

            if (version !== sessionVersion) return;

            await loadData(version);

            if (version !== sessionVersion) return;

            text("v73Result",
                connected()
                    ? "Monthly plan saved successfully!"
                    : "Saved, but records could not be refreshed.");

        } catch (error) {

            if (version === sessionVersion) {
                text("v73Result", error.message);
            }

        } finally {

            busy = false;
            render();
        }
    });

    function refresh() {

        const id = currentUser?.id || null;

        if (id !== lastUser) {

            lastUser = id;
            form.reset();
            month.value = currentMonth();

            text("v73Result", "");
        }

        render();
    }

    return refresh;
})();
