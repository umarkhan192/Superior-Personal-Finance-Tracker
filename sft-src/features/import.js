const clearImport = (() => {
    const page = document.getElementById("transactions");

    const heading = page?.querySelector(".section-heading");

    if (!heading) return;

    // IMPORT INTERFACE

    const launcher = document.createElement("button");

    launcher.type = "button";
    launcher.className = "secondary-button";
    launcher.textContent = "Import CSV";

    heading.append(launcher);

    const dialog = document.createElement("dialog");

    dialog.id = "v77CsvDialog";

    dialog.setAttribute(
        "aria-labelledby",
        "v77ImportHeading"
    );

    dialog.innerHTML = `
        <div class="v77-header">
            <div>
                <h2 id="v77ImportHeading">Import Transactions</h2>
                <p>Upload a CSV file and review records before saving.</p>
            </div>
            <button type="button" id="v77Close"
                aria-label="Close">×</button>
        </div>

        <button type="button"
            class="secondary-button"
            id="v77Template">
            Download CSV Template
        </button>

        <label for="v77File">Choose CSV file</label>

        <input id="v77File"
            type="file"
            accept=".csv,text/csv">

        <button type="button"
            class="add-button"
            id="v77Preview">
            Preview Transactions
        </button>

        <div id="v77Status" role="status"></div>

        <div id="v77Results"></div>

        <button type="button"
            class="add-button"
            id="v77Commit"
            disabled>
            Import Confirmed Records
        </button>
    `;

    document.body.append(dialog);

    const element = id => document.getElementById(id);

    const fileInput = element("v77File");
    const preview = element("v77Preview");
    const commit = element("v77Commit");
    const status = element("v77Status");
    const results = element("v77Results");
    const close = element("v77Close");

    let busy = false;
    let state = null;

    function reset() {

        state = null;
        results.replaceChildren();
        commit.disabled = true;

    }

    function setBusy(value) {

        busy = value;
        preview.disabled = value;
        close.disabled = value;
        fileInput.disabled = value;
        commit.disabled = value || !state;

    }

    function sameSession(owner, version) {

        return currentUser?.id === owner &&
            sessionVersion === version;

    }

    async function existingRows(owner) {

        const result = await fetchFinanceRows(
            "transactions",
            owner
        );

        if (result.error) {
            throw result.error;
        }

        if (!Array.isArray(result.data)) {
            throw Error("Database unavailable.");
        }

        return result.data;

    }

    function renderPreview(rows) {

        results.replaceChildren();

        const ready = rows.filter(
            row => row.status === "Ready"
        );

        const invalid = rows.filter(
            row => row.status === "Invalid"
        ).length;

        const duplicates = rows.filter(
            row => row.status === "Duplicate"
        ).length;

        const summary = document.createElement("div");

        summary.className = "v77-summary";

        summary.textContent =
            ready.length + " ready • " +
            duplicates + " duplicate • " +
            invalid + " invalid";

        results.append(summary);

        for (const row of rows) {

            const item = document.createElement("div");

            item.className = "v77-row";

            const detail = document.createElement("strong");

            detail.textContent = row.record
                ? row.record.title + " — " + money(row.record.amount)
                : "Record " + row.line + ": " + row.error;

            const badge = document.createElement("span");

            badge.className =
                "v77-badge v77-" + row.status.toLowerCase();

            badge.textContent = row.status;

            item.append(detail, badge);
            results.append(item);

        }

        return { ready, invalid, duplicates };

    }

    launcher.onclick = () => {

        if (busy || !requireLogin()) return;

        reset();

        fileInput.value = "";

        status.textContent =
            "Choose a UTF-8 CSV file, up to 250 records.";

        dialog.showModal();

    };

    close.onclick = () => {

        if (!busy) dialog.close();

    };

    dialog.addEventListener("cancel", event => {

        if (busy) event.preventDefault();

    });

    dialog.addEventListener("close", () => {

        reset();
        fileInput.value = "";

    });

    fileInput.addEventListener("change", reset);

    element("v77Template").onclick = () => {

        const csv = [
            "Date,Title,Type,Category,Amount (PKR),Payment Method,Notes",
            today() + ",Sample Lunch,expense,Food,500,Cash,Example",
            today() + ",Sample Allowance,income,Allowance,5000,Bank,Example"
        ].join("\r\n");

        const url = URL.createObjectURL(
            new Blob(["\uFEFF", csv], {
                type: "text/csv;charset=utf-8"
            })
        );

        const link = document.createElement("a");

        link.href = url;
        link.download = "SUPERIOR-Import-Template.csv";
        link.click();

        setTimeout(() => URL.revokeObjectURL(url), 1000);

    };

    // VALIDATE AND PREVIEW

    preview.onclick = async () => {

        if (busy || !currentUser) return;

        reset();

        const file = fileInput.files[0];

        if (!file) {

            status.textContent = "Please select a CSV file.";

            return;

        }

        if (file.size > 524288) {

            status.textContent = "Maximum file size is 512 KB.";

            return;

        }

        const owner = currentUser.id;
        const version = sessionVersion;

        setBusy(true);

        status.textContent = "Validating and checking duplicates...";

        try {

            const parsed = readRows(await file.text());

            const existing = await existingRows(owner);

            if (!sameSession(owner, version)) {

                throw Error("Session changed. Please reopen import.");

            }

            const review = renderPreview(
                classify(parsed, existing)
            );

            if (review.invalid) {

                status.textContent =
                    "Correct invalid records before importing.";

            } else if (!review.ready.length) {

                status.textContent =
                    "No new records available.";

            } else {

                state = {
                    owner,
                    version,
                    records: review.ready.map(row => row.record)
                };

                status.textContent =
                    "Review the new records and confirm import.";

            }

        } catch (error) {

            status.textContent = error.message;

        } finally {

            setBusy(false);

        }

    };

    // SAVE CONFIRMED RECORDS

    commit.onclick = async () => {

        if (busy || !state) return;

        const { owner, version, records } = state;

        if (!sameSession(owner, version)) {

            reset();

            status.textContent = "Session changed. Preview again.";

            return;

        }

        if (!confirm(
            "Import " + records.length +
            " transactions into your account?"
        )) return;

        setBusy(true);

        status.textContent = "Rechecking database...";

        try {

            const existing = await existingRows(owner);

            if (!sameSession(owner, version)) {

                throw Error("Session changed.");

            }

            const seen = new Set(existing.map(signature));

            if (records.some(row => seen.has(signature(row)))) {

                throw Error(
                    "Records changed in the database. Preview again."
                );

            }

            state = null;

            status.textContent = "Saving transactions...";

            const payload = records.map(record => ({
                ...record,
                user_id: owner
            }));

            const { data, error } = await db
                .from("transactions")
                .insert(payload)
                .select("id");

            if (error) throw error;

            if (!sameSession(owner, version)) return;

            if (!Array.isArray(data) ||
                data.length !== payload.length) {

                throw Error(
                    "Import result uncertain. Preview again before retrying."
                );

            }

            reset();

            status.textContent =
                data.length + (data.length === 1 ? " transaction imported." : " transactions imported.");

            notify(status.textContent);

            await loadData(version);

        } catch (error) {

            reset();

            status.textContent =
                error.message + " Preview again before retrying.";

        } finally {

            setBusy(false);

        }

    };

    function clearImport() {
        reset();
        fileInput.value = "";
        status.textContent = "";
        if (dialog.open) dialog.close();
    }

    return clearImport;
})();
