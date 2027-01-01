const showLoading = (function initializeLoadingSystem() {
    "use strict";

    const statusElement = document.getElementById(
        "connectionStatus"
    );

    const dashboardPage = document.getElementById(
        "dashboard"
    );

    if (!statusElement || !dashboardPage) {
        return;
    }

    if (document.getElementById("financeLoading")) {
        return;
    }

    // Create loading indicator

    const loadingIndicator = document.createElement("div");

    loadingIndicator.id = "financeLoading";
    loadingIndicator.className = "finance-loading";
    loadingIndicator.hidden = true;

    loadingIndicator.setAttribute("role", "status");
    loadingIndicator.setAttribute("aria-live", "polite");

    const spinner = document.createElement("span");

    spinner.className = "finance-spinner";
    spinner.setAttribute("aria-hidden", "true");

    const loadingText = document.createElement("span");

    loadingText.textContent =
        "Loading your financial workspace...";

    loadingIndicator.append(spinner, loadingText);

    statusElement.insertAdjacentElement(
        "afterend",
        loadingIndicator
    );

    // Create skeleton cards

    const skeletonGrid = document.createElement("div");

    skeletonGrid.className = "finance-skeleton-grid";
    skeletonGrid.hidden = true;

    skeletonGrid.setAttribute("aria-hidden", "true");

    for (let index = 0; index < 3; index++) {

        const card = document.createElement("div");

        card.className = "finance-skeleton-card";

        const icon = document.createElement("div");

        icon.className =
            "skeleton-block skeleton-icon";

        const label = document.createElement("div");

        label.className =
            "skeleton-block skeleton-label";

        const amount = document.createElement("div");

        amount.className =
            "skeleton-block skeleton-amount";

        card.append(icon, label, amount);

        skeletonGrid.appendChild(card);
    }

    const overview = dashboardPage.querySelector(
        ".overview"
    );

    if (overview) {
        overview.insertAdjacentElement(
            "beforebegin",
            skeletonGrid
        );
    }

    let loading = false;

    // Update loading state

    function setLoading(active) {

        if (loading === active) {
            return;
        }

        loading = active;

        loadingIndicator.hidden = !active;

        skeletonGrid.hidden = !active || !overview;

        dashboardPage.classList.toggle(
            "finance-is-loading",
            active
        );

        dashboardPage.setAttribute(
            "aria-busy",
            String(active)
        );
    }
    return setLoading;
})();
