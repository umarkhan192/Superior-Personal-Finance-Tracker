(function initializeAppOptimization() {

    "use strict";

    if (window.SFT_DEMO || document.getElementById("networkWarning")) {
        return;
    }

    // NETWORK STATUS

    const networkWarning = document.createElement("div");

    networkWarning.id = "networkWarning";
    networkWarning.className = "network-warning";
    networkWarning.hidden = true;

    networkWarning.setAttribute("role", "status");
    networkWarning.setAttribute("aria-live", "polite");

    document.body.appendChild(networkWarning);

    let networkTimer;

    function updateNetworkStatus(showRestored = false) {

        clearTimeout(networkTimer);

        if (!navigator.onLine) {

            networkWarning.hidden = false;

            networkWarning.classList.remove(
                "network-restored"
            );

            networkWarning.textContent =
                "No internet connection. Online changes may not be saved.";

            return;
        }

        if (showRestored) {

            networkWarning.hidden = false;

            networkWarning.classList.add(
                "network-restored"
            );

            networkWarning.textContent =
                "Internet connection restored.";

            networkTimer = setTimeout(() => {
                networkWarning.hidden = true;
            }, 4000);

        } else {

            networkWarning.hidden = true;
        }
    }

    window.addEventListener("offline", () => {
        updateNetworkStatus(false);
    });

    window.addEventListener("online", () => {
        updateNetworkStatus(true);
    });

    updateNetworkStatus();

    // CONNECTION STATUS ACCESSIBILITY

    const connectionStatus =
        document.getElementById("connectionStatus");

    if (connectionStatus) {

        connectionStatus.setAttribute(
            "role",
            "status"
        );

        connectionStatus.setAttribute(
            "aria-live",
            "polite"
        );
    }

    // GLOBAL ERROR MONITORING

    window.addEventListener("error", function (event) {

        console.error(
            "[Superior Finance] Application error:",
            event.message
        );
    });

    window.addEventListener(
        "unhandledrejection",
        function () {

            console.error(
                "[Superior Finance] Unhandled asynchronous error."
            );
        }
    );

})();
