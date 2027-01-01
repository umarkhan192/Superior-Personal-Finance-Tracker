// Defer network calls until the auth event callback has returned.
function reportLoadError() {
    showLoading(false);
    text("connectionStatus", "Could not open this workspace. Reload to try again.");
}
let recoveryVersion = null;

function closeRecovery() {
    recoveryVersion = null;
    $("recoveryForm").reset();
    for(const id of ["newPassword","repeatPassword"]){$(id).type="password";const btn=$("toggle"+id);btn.textContent="Show";btn.setAttribute("aria-pressed","false");btn.removeAttribute("aria-label");}
    $("savePassword").disabled = false;
    text("recoveryMessage", "");
    closeModal("recoveryModal");
}
on("closeRecovery", "click", closeRecovery);
on("recoveryForm", "submit", async event => {
    event.preventDefault();
    const version = recoveryVersion;
    if (!currentUser || version !== sessionVersion || $("savePassword").disabled) return;
    const password = $("newPassword").value;
    if (password.length < 8 || password !== $("repeatPassword").value) {
        return text("recoveryMessage", "Use at least 8 characters and enter the same password twice.");
    }
    $("savePassword").disabled = true;
    try {
        const {error} = await db.auth.updateUser({password});
        if (version !== sessionVersion || version !== recoveryVersion) return;
        if (error) throw error;
        closeRecovery();
        notify("Password updated successfully.");
    } catch {
        if (version === recoveryVersion) text("recoveryMessage", "Could not update the password. Try again or request a fresh recovery link.");
    } finally {
        if (version === recoveryVersion) $("savePassword").disabled = false;
    }
});

if (db) {
    showLoading(true);
    db.auth.onAuthStateChange((event, session) => {
        setTimeout(() => {
            handleSession(session, event).catch(reportLoadError);
            if (event === "PASSWORD_RECOVERY" && currentUser) {
                recoveryVersion = sessionVersion;
                showModal("recoveryModal");
            }
        }, 0);
    });
} else {
    handleSession(null, "UNAVAILABLE").catch(reportLoadError);
    $("authOpen").textContent = "Live demo";
    $("authOpen").addEventListener("click", () => { window.location.href = "demo.html"; });
}
