const $ = id => document.getElementById(id);
const config = window.SUPABASE_CONFIG;

const db = window.SFT_DEMO ? window.SFT_SAMPLE : connectClient();
function connectClient() {
    if (typeof window.supabase?.createClient !== "function" ||
        !config?.url || !config?.publishableKey) return null;
    try {
        return window.supabase.createClient(config.url, config.publishableKey);
    } catch {
        return null;
    }
}

let currentUser = null;
let transactions = [];
let budgets = [];
let editingId = null;
let authMode = "login";
let sessionVersion = 0;

const charts = {};

// UTILITIES

function text(id, content) {
    if ($(id)) $(id).textContent = content;
}

function value(id) {
    return $(id)?.value.trim() || "";
}

function on(id, event, handler) {
    if (event !== "submit") return $(id)?.addEventListener(event, handler);
    // Suppress repeated submits only while the current operation is pending.
    let pending;
    $(id)?.addEventListener("submit", async e => {
        e.preventDefault();
        const version = sessionVersion;
        if (pending === version) return;
        pending = version;
        try { await handler(e); }
        finally { if (pending === version) pending = undefined; }
    });
}

function today() {
    const d = new Date();

    return [
        d.getFullYear(),
        String(d.getMonth() + 1).padStart(2, "0"),
        String(d.getDate()).padStart(2, "0")
    ].join("-");
}

function currentMonth() {
    return today().slice(0, 7);
}

function notify(message) {
    text("appMessage", message);
}

function requireLogin() {
    if (!db) { notify("Sign-in is unavailable. Open Live Demo to try sample data."); return false; }
    if (!currentUser) {
        showModal("authModal");
        notify("Please login first.");
        return false;
    }

    return true;
}

// DARK MODE

function applyTheme(theme) {
    document.body.classList.toggle(
        "dark-mode",
        theme === "dark"
    );

    try { if (!window.SFT_DEMO) localStorage.setItem("theme", theme); } catch { /* Storage can be disabled. */ }

    $("themeToggle").title = theme === "dark" ? "Use light mode" : "Use dark mode";
}

function readTheme() {
    try { if(window.SFT_DEMO)return "light"; return localStorage.getItem("theme") || "light"; } catch { return "light"; }
}
applyTheme(readTheme());

on("themeToggle", "click", () => {
    applyTheme(
        document.body.classList.contains("dark-mode")
            ? "light"
            : "dark"
    );
});
