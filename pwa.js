"use strict";

(() => {

    const button = document.getElementById("sftInstallApp");

    let pending = null;

    const standalone = () =>
        matchMedia("(display-mode: standalone)").matches ||
        navigator.standalone === true;

    if (button) {
        button.hidden = standalone();
    }

    window.addEventListener("beforeinstallprompt", event => {

        event.preventDefault();

        pending = event;

        if (button) {
            button.hidden = standalone();
        }

    });

    window.addEventListener("appinstalled", () => {

        pending = null;

        if (button) {
            button.hidden = true;
        }

    });

    button?.addEventListener("click", async () => {

        if (!pending) {

            alert(
                "To install SUPERIOR Finance:\n\n" +
                "Chrome or Edge: Open browser menu and " +
                "select Install app or Add to Home Screen.\n\n" +
                "iPhone: Safari > Share > Add to Home Screen.\n\n" +
                "HTTPS or localhost is required."
            );

            return;
        }

        const prompt = pending;

        pending = null;

        try {

            await prompt.prompt();

            const choice = await prompt.userChoice;

            if (choice.outcome === "accepted") {
                button.hidden = true;
            }

        } catch (error) {

            console.warn(
                "Installation prompt unavailable:",
                error
            );

        }

    });

    if (
        "serviceWorker" in navigator &&
        window.isSecureContext
    ) {

        navigator.serviceWorker
            .register("./sw.js")
            .then(() => navigator.serviceWorker.ready)
            .then(() => {

                console.info(
                    "SUPERIOR V9.0 offline demo and Assignment Maker ready."
                );

            })
            .catch(error => {

                console.warn(
                    "PWA setup failed:",
                    error
                );

            });

    }

})();