const renderRecurring = (() => {
    const make = (tag, cls, label) => {
        const el = document.createElement(tag);

        el.className = cls;

        if (label !== undefined) {
            el.textContent = label;
        }

        return el;
    };

    // RECURRING TRANSACTION WORKSPACE

    const form = $("recurringForm");
    const list = $("recurringList");

    const summary = make(
        "div",
        "v67-schedule-summary"
    );

    const panel = make(
        "details",
        "v64-form-panel"
    );

    const explanation = make(
        "p",
        "v67-note",
        "Schedule reminders for recurring income and expenses. Records are not posted automatically."
    );

    if (form && list) {

        form.before(
            explanation,
            summary,
            panel
        );

        panel.append(
            make(
                "summary",
                "v64-form-toggle",
                "+ Create recurring schedule"
            ),
            form
        );

        const save = form.querySelector(
            'button[type="submit"]'
        );

        if (save) {
            save.textContent = "Save schedule";
        }

        list.classList.add("v67-schedule-grid");
    }

    function renderRecurring() {
        renderScheduleRows();

        if (!list) return;

        summary.hidden = !currentUser;
        summary.replaceChildren();

        if (currentUser) {

            const active = recurringRecords.filter(
                r => r.active
            );

            [
                [
                    "Active",
                    active.length,
                    "v66-good"
                ],

                [
                    "Due now",
                    active.filter(
                        r => r.next_date <= today()
                    ).length,
                    "v66-warning"
                ],

                [
                    "Paused",
                    recurringRecords.length - active.length,
                    "v66-info"
                ]

            ].forEach(([label, count, tone]) => {

                const tile = make(
                    "div",
                    "v67-count " + tone
                );

                tile.append(
                    make("span", "", label),
                    make("strong", "", String(count))
                );

                summary.appendChild(tile);
            });
        }

        if (!currentUser || !recurringRecords.length) {

            const box = make("div", "v66-empty");

            const action = make(
                "button",
                "secondary-button",
                currentUser
                    ? "Create schedule"
                    : "Sign in"
            );

            action.type = "button";

            action.onclick = () => {

                if (!currentUser) {
                    return $("authOpen")?.click();
                }

                panel.open = true;

                form?.querySelector("input")?.focus();
            };

            box.append(

                make(
                    "strong",
                    "",
                    currentUser
                        ? "No recurring schedules yet."
                        : "Sign in to view schedules."
                ),

                action
            );

            list.replaceChildren(box);

            return;
        }

        list.querySelectorAll(
            ".module-card"
        ).forEach((card, i) => {

            const r = recurringRecords[i];

            if (!r) return;

            const h = card.querySelector("h3");

            const status = !r.active
                ? "Paused"
                : r.next_date <= today()
                    ? "Due"
                    : "Active";

            const tone = !r.active
                ? "v64-primary"
                : status === "Due"
                    ? "v64-warning"
                    : "v64-good";

            h?.after(
                make(
                    "span",
                    "v64-badge " + tone,
                    status
                )
            );

            const body = make(
                "div",
                "v64-details"
            );

            [
                ["Amount", money(r.amount)],
                [
                    "Type",
                    r.type === "income"
                        ? "Income"
                        : "Expense"
                ],
                ["Category", r.category],
                ["Frequency", r.frequency],
                ["Next date", r.next_date]

            ].forEach(([label, val]) => {

                const cell = make(
                    "div",
                    "v64-detail"
                );

                cell.append(
                    make("span", "", label),
                    make(
                        "strong",
                        "",
                        String(val || "")
                    )
                );

                body.appendChild(cell);
            });

            card.querySelectorAll(
                ":scope > p"
            ).forEach(p => p.remove());

            card.querySelector(
                ".module-actions"
            )?.before(body);
        });
    };

    // PREMIUM ACCOUNT PROFILE

    const email = $("profileEmail");

    if (email) {

        const profileCard = make(
            "div",
            "v67-profile"
        );

        const icon = make(
            "span",
            "v67-avatar"
        );

        icon.setAttribute(
            "aria-hidden",
            "true"
        );

        const info = make(
            "div",
            "v67-profile-info"
        );

        const title = make(
            "strong",
            "",
            "Personal account"
        );

        const status = make(
            "span",
            "v67-profile-status"
        );

        email.before(profileCard);

        info.append(
            title,
            email,
            status
        );

        profileCard.append(
            icon,
            info
        );

        const button = make(
            "button",
            "secondary-button"
        );

        button.type = "button";

        button.onclick = () => {
            $("authOpen")?.click();
        };

        profileCard.appendChild(button);

        function refreshProfile() {

            const signedIn = Boolean(currentUser);

            icon.textContent = signedIn
                ? (currentUser.email || "U")
                    .slice(0, 2)
                    .toUpperCase()
                : "U";

            status.textContent = signedIn
                ? "Signed in"
                : "Guest mode";

            button.textContent = signedIn
                ? window.SFT_DEMO ? "Reset demo" : "Logout"
                : "Sign in";
        }

        new MutationObserver(
            refreshProfile
        ).observe(email, {
            childList: true,
            characterData: true,
            subtree: true
        });

        refreshProfile();

        if ($("profileName")) {
            $("profileName").maxLength = 100;
        }

        const save = $("profileForm")?.querySelector(
            'button[type="submit"]'
        );

        if (save) {
            save.textContent = "Save profile";
        }
    }

    // PROFESSIONAL SETTINGS

    const settings = $("settings");

    const settingsForm = $("settingsForm");

    if (settings && settingsForm) {

        settingsForm.before(
            make(
                "h3",
                "v67-section-title",
                "Preferences"
            )
        );

        const save = settingsForm.querySelector(
            'button[type="submit"]'
        );

        if (save) {
            save.textContent = "Save preferences";
        }

        const backup = settings.querySelector(
            ".setting-row"
        );

        if (backup) {

            const group = make(
                "div",
                "v67-settings-card"
            );

            backup.before(group);

            group.append(

                make(
                    "h3",
                    "",
                    "Backup and restore"
                ),

                make(
                    "p",
                    "v67-note",
                    "Backups contain private financial data. Keep the JSON file somewhere safe. Restore only a backup from your own account."
                ),

                backup
            );
        }

        const reset = settings.querySelector(
            '[data-action="reset-password"]'
        );

        if (reset) {

            const group = make(
                "div",
                "v67-settings-card"
            );

            reset.before(group);

            group.append(

                make(
                    "h3",
                    "",
                    "Account security"
                ),

                make(
                    "p",
                    "v67-note",
                    "Request a recovery link by email to change your password."
                ),

                reset
            );
        }

        const legacy = settings.querySelector(
            '[data-action="import-legacy"]'
        );

        if (legacy?.disabled) {
            legacy.hidden = true;
        }
    }

    return renderRecurring;
})();
