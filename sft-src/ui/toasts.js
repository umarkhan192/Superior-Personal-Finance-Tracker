(function initializeToastNotifications() {
    "use strict";

    const messageBox = document.getElementById("appMessage");

    if (!messageBox) return;

    const container = document.createElement("div");

    container.id = "toastContainer";
    container.className = "toast-container";

    document.body.appendChild(container);

    function showToast(message, type = "info") {

        if (!message || !message.trim()) return;

        const toast = document.createElement("div");

        toast.className = `toast toast-${type}`;

        toast.setAttribute(
            "role",
            type === "error" ? "alert" : "status"
        );

        const icons = {
            success: "\u2713",
            error: "\u0021",
            warning: "\u26A0",
            info: "\u2139"
        };

        const titles = {
            success: "Success",
            error: "Error",
            warning: "Warning",
            info: "Information"
        };

        const icon = document.createElement("div");

        icon.className = "toast-icon";
        icon.textContent = icons[type] || icons.info;
        icon.setAttribute("aria-hidden", "true");

        const content = document.createElement("div");

        content.className = "toast-content";

        const title = document.createElement("strong");

        title.textContent = titles[type] || titles.info;

        const description = document.createElement("p");

        description.textContent = message;

        content.append(title, description);

        const close = document.createElement("button");

        close.type = "button";
        close.className = "toast-close";
        close.textContent = "\u00D7";
        close.setAttribute("aria-label", "Close notification");

        const progress = document.createElement("div");

        progress.className = "toast-progress";

        toast.append(icon, content, close, progress);

        while (container.children.length >= (matchMedia("(max-width: 680px)").matches ? 1 : 3)) {
            container.firstElementChild.remove();
        }

        container.appendChild(toast);

        let timer;
        let removed = false;

        function removeToast() {

            if (removed) return;

            removed = true;

            clearTimeout(timer);

            toast.classList.add("toast-hide");

            setTimeout(() => {
                toast.remove();
            }, 250);
        }

        close.addEventListener("click", removeToast);

        function startTimer() {
            clearTimeout(timer);
            timer = setTimeout(removeToast, type === "success" ? 2600 : 5000);
        }

        toast.addEventListener("mouseenter", () => {
            clearTimeout(timer);
        });

        toast.addEventListener("mouseleave", startTimer);

        toast.addEventListener("focusin", () => {
            clearTimeout(timer);
        });

        toast.addEventListener("focusout", startTimer);

        startTimer();
    }

    function detectType(message) {

        const text = message.toLowerCase();

        if (
            /error|failed|unable|invalid|could not|cannot/.test(text)
        ) {
            return "error";
        }

        if (
            /warning|overdue|please|required|pending/.test(text)
        ) {
            return "warning";
        }

        if (
            /success|saved|updated|deleted|completed|downloaded/.test(text)
        ) {
            return "success";
        }

        return "info";
    }

    const observer = new MutationObserver(() => {

        const message = messageBox.textContent.trim();

        if (!message) {

            return;
        }

        // Allow repeated notification messages.

        showToast(message, detectType(message));

    });

    observer.observe(messageBox, {
        childList: true,
        characterData: true,
        subtree: true
    });


})();
