// USER PROFILE AND SETTINGS


// SAVE PROFILE

bindFinanceForm("profileForm", async () => {
    const name = value("profileName");

    if (!name || name.length > 100) {
        notify("Enter a valid full name.");
        return;
    }

    const version = sessionVersion;

    const { error } = await db.from("profiles")
        .upsert({
            user_id: currentUser.id,
            full_name: name
        }, {
            onConflict: "user_id"
        });

    if (version !== sessionVersion) return;

    if (error) {
        notify(error.message);
        return;
    }

    updateIdentity(name);
    text("welcomeText", "Welcome, " + name);

    notify("Profile updated successfully.");
});

// SAVE SETTINGS

bindFinanceForm("settingsForm", async () => {
    const theme = value("settingsTheme");

    if (!["light", "dark"].includes(theme)) {
        notify("Invalid theme.");
        return;
    }

    const enabled =
        $("settingsNotifications")?.checked ?? true;

    const version = sessionVersion;

    const { error } = await db
        .from("user_settings")
        .upsert({
            user_id: currentUser.id,
            currency: "PKR",
            theme,
            notifications_enabled: enabled
        }, {
            onConflict: "user_id"
        });

    if (version !== sessionVersion) return;

    if (error) {
        notify(error.message);
        return;
    }

    notificationsEnabled = enabled;

    applyTheme(theme);
    renderNotifications();

    notify("Settings saved successfully.");
});

// JSON DATA BACKUP

async function downloadFinanceBackup() {
    if (!requireLogin()) return;

    const version = sessionVersion;
    const userId = currentUser.id;

    const tables = [
        "transactions",
        "budgets",
        "savings_goals",
        "bills",
        "debts",
        "recurring_transactions",
        "profiles",
        "user_settings"
    ];

    const backup = {
        application: "SUPERIOR Finance Tracker",
        version: 1,
        exported_at: new Date().toISOString(),
        records: {}
    };

    try {
        for (const table of tables) {
            const records = [];
            const size = 500;

            for (let offset = 0; ; offset += size) {
                const key = [
                    "profiles",
                    "user_settings"
                ].includes(table)
                    ? "user_id"
                    : "id";

                const { data, error } = await db
                    .from(table)
                    .select("*")
                    .eq("user_id", userId)
                    .order(key)
                    .range(offset, offset + size - 1);

                if (version !== sessionVersion) return;

                if (error) throw error;

                records.push(...(data || []));

                if (!data || data.length < size) break;
            }

            backup.records[table] = records;
        }

        const blob = new Blob(
            [JSON.stringify(backup, null, 2)],
            { type: "application/json" }
        );

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download =
            "SUPERIOR-Backup-" + today() + ".json";

        document.body.appendChild(link);
        link.click();
        link.remove();

        setTimeout(() => {
            URL.revokeObjectURL(url);
        }, 1000);

        notify(
            "Backup downloaded. Keep this private financial file safe."
        );

    } catch (error) {
        if (version === sessionVersion) {
            notify(error.message);
        }
    }
}


// FINAL ACTION BUTTONS

document.querySelectorAll("[data-action]")
    .forEach(button => {
        const action = button.dataset.action;

        if (action === "refresh-insights") {
            button.addEventListener("click", () => {
                renderAssistant();
                notify("");
            });
        }

        if (action === "backup") {
            button.addEventListener(
                "click",
                downloadFinanceBackup
            );
        }

        if (action === "reset-password") {
            button.addEventListener(
                "click",
                requestPasswordReset
            );
        }

        if (action === "import-legacy") {
            button.addEventListener("click", () => {
                notify(
                    "Legacy import requires a separate data validation step."
                );
            });
        }
    });

on("restoreFile", "change", async event => {
    const input = event.target;
    const file = input.files?.[0];

    if (!file) return;

    if (!requireLogin()) {
        input.value = "";
        return;
    }

    const userId = currentUser.id;
    const version = sessionVersion;
    const sameUser = () => version === sessionVersion && currentUser?.id === userId;

    input.disabled = true;

    try {
        if (file.size > 5 * 1024 * 1024) {
            throw new Error("Backup must be 5 MB or smaller.");
        }

        const backup = JSON.parse(await file.text());

        if (
            backup?.application !== "SUPERIOR Finance Tracker" ||
            backup.version !== 1 ||
            !backup.records ||
            typeof backup.records !== "object" ||
            Array.isArray(backup.records)
        ) {
            throw new Error("Invalid SUPERIOR backup file.");
        }

        const tables = [
            "transactions", "budgets", "savings_goals",
            "bills", "debts", "recurring_transactions",
            "profiles", "user_settings"
        ];

        let total = 0;

        for (const table of tables) {
            const rows = backup.records[table];

            if (!Array.isArray(rows)) {
                throw new Error("Missing backup table: " + table);
            }

            if (rows.some(row =>
                !row || typeof row !== "object" ||
                Array.isArray(row) || row.user_id !== userId
            )) {
                throw new Error(
                    "This backup belongs to another account or contains invalid records."
                );
            }

            total += rows.length;
        }

        if (total > 5000) {
            throw new Error("Backup exceeds 5000 records.");
        }

        if (total === 0) {
            notify("This backup has no records to restore.");
            return;
        }

        if (!sameUser()) return;

        if (!window.confirm(
            "Restore " + total +
            " records? Existing records will not be overwritten or deleted."
        )) return;

        notify("Restoring backup...");

        const { data, error } = await db.rpc(
            "restore_finance_backup",
            { p_backup: backup }
        );

        if (error) throw error;

        if (!sameUser()) return;

        if (data?.success !== true) {
            throw new Error("Restore result could not be confirmed.");
        }

        await refreshWorkspace();

        if (sameUser()) {
            notify(
                "Restore complete: " + data.restored +
                " restored, " + data.skipped + " skipped."
            );
        }

    } catch (error) {
        if (sameUser()) {
            notify(
                "Restore not confirmed: " +
                (error.message || "Please try again.")
            );
        }
    } finally {
        input.value = "";
        input.disabled = false;
    }
});
