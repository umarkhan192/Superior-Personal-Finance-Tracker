const renderSavingsOverview = (() => {
    function element(tag, className, label) {

        const item = document.createElement(tag);

        if (className) {
            item.className = className;
        }

        if (label !== undefined) {
            item.textContent = label;
        }

        return item;
    }

    function action(label, handler) {

        const button = element(
            "button",
            "v62-action",
            label
        );

        button.type = "button";

        button.addEventListener("click", handler);

        return button;
    }

    function miniEmpty(
        container,
        icon,
        heading,
        detail,
        button
    ) {

        container.replaceChildren();

        const box = element(
            "div",
            "v62-mini-empty"
        );

        const mark = element(
            "span",
            "v62-mini-icon",
            icon
        );

        mark.setAttribute("aria-hidden", "true");

        const copy = element(
            "div",
            "v62-mini-copy"
        );

        copy.append(
            element("strong", "", heading),
            element("p", "", detail)
        );

        box.append(mark, copy);

        container.appendChild(box);

        if (button) {
            container.appendChild(button);
        }
    }

    /* ADVANCED SAVINGS OVERVIEW */

    function renderSavingsOverview() {

        const container = $("dashboardSavings");

        if (!container) return;

        if (!savingsGoals.length) {

            miniEmpty(
                container,
                "◎",
                "No savings goals yet",

                currentUser
                    ? "Set a target and track your progress."
                    : "Sign in to track your savings goals.",

                currentUser
                    ? action(
                        "Create a goal",
                        () => openPage("savings")
                    )
                    : null
            );

            return;
        }

        const saved = sumMoney(savingsGoals, item => item.saved_amount);
        const target = sumMoney(savingsGoals, item => item.target_amount);

        const percent = target > 0
            ? Math.max(0, saved / target * 100)
            : 0;

        const header = element(
            "div",
            "v62-savings-header"
        );

        header.append(
            element("strong", "", money(saved)),

            element(
                "span",
                "v62-progress-tag",
                percent.toFixed(0) + "%"
            )
        );

        const track = element(
            "div",
            "v62-progress-track"
        );

        const fill = element(
            "div",
            "v62-progress-fill"
        );

        fill.style.width =
            Math.min(100, percent) + "%";

        track.setAttribute("aria-hidden", "true");

        track.appendChild(fill);

        container.replaceChildren(
            header,

            track,

            element(
                "p",
                "v62-small-text",
                "Saved toward " + money(target)
            ),

            action(
                "View savings goals",
                () => openPage("savings")
            )
        );
    };

    return renderSavingsOverview;
})();
