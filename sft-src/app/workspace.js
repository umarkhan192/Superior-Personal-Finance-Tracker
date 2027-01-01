// All request results go through one owner/version check at the point of use.
// A refresh of one section cannot wipe or repopulate another section.
const requestIds = new Map();
const failedSections = new Set();
let spendingIndex = new Map();
let ledgerStatus = "guest";
let activePage = "dashboard";
const spentForBudget = budget => budgetUsage(spendingIndex, budget);

function setLedgerStatus(status) {
    ledgerStatus = status;
    showLoading(status === "loading");
    updateStatus();
    renderDailySpending();
    renderStudent();
    renderInsights();
}

function updateStatus() {
    const messages = {
        guest: "Guest mode",
        unavailable: "Sign-in unavailable · Live Demo is available",
        loading: "Loading records…",
        ready: "Database connected",
        failed: "Records could not be refreshed"
    };
    const errors = [...failedSections];
    const message = errors.length ? "Refresh failed · " + errors.join(", ") : messages[ledgerStatus];
    text("connectionStatus", message);
    $("connectionStatus").dataset.state = errors.length ? "failed" : ledgerStatus;
    $("retryData").hidden = !currentUser || !errors.length;
}

async function readSection(name, task, accept) {
    if (!currentUser) return false;
    const owner = currentUser.id;
    const version = sessionVersion;
    const ticket = (requestIds.get(name) || 0) + 1;
    requestIds.set(name, ticket);
    const current = () => version === sessionVersion && owner === currentUser?.id &&
        ticket === requestIds.get(name);
    try {
        const responses = await task(owner);
        if (!current()) return false;
        for (const response of responses) {
            if (response.error) throw response.error;
        }
        failedSections.delete(name);
        accept(...responses.map(item => item.data));
        updateStatus();
        return true;
    } catch (error) {
        if (!current()) return false;
        failedSections.add(name);
        if (name === "transactions & budgets") setLedgerStatus("failed");
        else updateStatus();
        console.warn("Unable to refresh " + name, error?.name || "Data error");
        return false;
    }
}

function loadData(version = sessionVersion) {
    if (!currentUser || version !== sessionVersion) return false;
    if (ledgerStatus !== "loading") setLedgerStatus("loading");
    return readSection("transactions & budgets", owner => Promise.all([
        fetchFinanceRows("transactions", owner, "date", false),
        fetchFinanceRows("budgets", owner)
    ]), (rows, plans) => {
        // Validate the pair before replacing the last complete ledger.
        const index = indexSpending(rows);
        totals(rows);
        for (const plan of plans) {
            toPaisa(plan.amount);
            budgetUsage(index, plan);
        }
        spendingIndex = index;
        transactions = rows;
        budgets = plans;
        ledgerStatus = "ready";
        showLoading(false);
        renderLedger();
    });
}

function loadFinanceModules() {
    return readSection("financial plans", owner => Promise.all([
        fetchFinanceRows("savings_goals", owner, "created_at", false),
        fetchFinanceRows("bills", owner, "due_date", true),
        fetchFinanceRows("debts", owner, "created_at", false)
    ]), (goals, due, loans) => {
        savingsGoals = goals;
        bills = due;
        debts = loans;
        renderFinanceModules();
        refreshReminders();
    });
}

function loadRecurring() {
    return readSection("recurring", owner => Promise.all([
        fetchFinanceRows("recurring_transactions", owner, "next_date")
    ]), rows => {
        recurringRecords = rows;
        renderRecurring();
        refreshReminders();
    });
}

function loadAccountDetails() {
    return readSection("profile", owner => Promise.all(["profiles", "user_settings"].map(
        name => db.from(name).select("*").eq("user_id", owner).maybeSingle()
    )), (profile, settings) => {
        for (const row of [profile, settings]) {
            if (row && row.user_id !== currentUser.id) throw new Error("Unexpected account record");
        }
        $("profileName").value = profile?.full_name || "";
        updateIdentity(profile?.full_name);
        if (profile?.full_name) text("welcomeText", "Welcome, " + profile.full_name);
        const theme = settings?.theme || readTheme();
        notificationsEnabled = settings?.notifications_enabled ?? true;
        $("settingsNotifications").checked = notificationsEnabled;
        $("settingsTheme").value = theme;
        applyTheme(theme);
        renderNotifications();
    });
}

function refreshReminders() {
    renderNotifications();
    if (activePage === "calendar") renderCalendar();
}

function renderFinanceModules() {
    renderSavings();
    renderSavingsOverview();
    renderBills();
    renderDebts();
}

function renderDashboard() {
    renderSummary();

    renderSavingsOverview();
    renderDailySpending();
    renderInsights();
}

function renderLedger() {
    if(activePage==="wallets")void wallets.refresh();
    updateCategories();
    renderFiltered("income", "income");
    renderFiltered("expenses", "expense");
    renderFiltered("transactions");
    renderBudgets();
    renderDashboard();
    renderStudent();
    renderAssistant();
    refreshReminders();
    if (activePage === "reports") generateReport();
    if (activePage === "analytics") renderAnalytics();
    if (activePage === "comparison") renderComparison();
}

async function refreshWorkspace() {
    const version = sessionVersion;
    // Limit concurrent queries on small devices. Each group can recover independently.
    for (const load of [loadData, loadFinanceModules, loadRecurring, loadAccountDetails]) {
        if (!currentUser || version !== sessionVersion) return;
        await load();
    }
    if (version === sessionVersion && activePage === "analytics") await forecast.refresh();
}

function clearWorkspace() {
    wallets.clear();
    period="";weekFilter=null;masked=false;setLedgerKind("");$("flowDetails").open=false;
    for(const key of ["income","expenses","transactions"])$(key+"Order").value="";
    $("flowSpan").value="6";
    if (overlay===sidebar)setDrawer(false);
    closeModal("finder");
    resetFinder();
    $("suggestions").replaceChildren();
    for (const b of document.querySelectorAll(".filter-toggle")){
        b.setAttribute("aria-expanded","false");b.closest(".transaction-filters").classList.remove("extended");
    }
    updateIdentity("");
    failedSections.clear();
    $("retryData").disabled = false;
    text("v73Result", "");
    spendingIndex = new Map();
    transactions = [];
    budgets = [];
    savingsGoals = [];
    bills = [];
    debts = [];
    recurringRecords = [];
    editingId = null;
    notificationsEnabled = true;
    closeModal("transactionModal");
    closeRecovery();
    clearImport();
    forecast.invalidate();
    for (const form of document.querySelectorAll("main form, #transactionForm")) form.reset();
    for (const details of document.querySelectorAll("main details[open]")) details.open = false;
    for (const field of document.querySelectorAll(".transaction-filters input, .transaction-filters select, #restoreFile")) field.value = "";
    $("profileName").value = "";
    $("settingsNotifications").checked = true;
    $("settingsTheme").value = readTheme();
    $("date").value = today();
    $("reportFrom").value = currentMonth() + "-01";
    $("reportTo").value = today();
    for (const id of ["budgetMonth","analyticsMonth","cmpMonth","v73Month"]) $(id).value = currentMonth();
    updateCalculatorLabels();
    text("appMessage", "");
    $("toastContainer")?.replaceChildren();
    ledgerStatus = !db ? "unavailable" : currentUser ? "loading" : "guest";
    showLoading(ledgerStatus === "loading");
    updateStatus();
    renderLedger();
    renderFinanceModules();
    renderRecurring();
    // Purge even hidden views on account change. Waiting for a page visit leaves
    // previous titles, notes and chart data visible in the document.
    if (activePage !== "reports") generateReport();
    if (activePage !== "analytics") renderAnalytics();
    if (activePage !== "calendar") renderCalendar();
    if (activePage !== "comparison") renderComparison();
}

async function handleSession(session, event) {
    const next = session?.user || null;
    const sameUser = next && currentUser?.id === next.id;
    if (sameUser && ["TOKEN_REFRESHED","USER_UPDATED","SIGNED_IN","INITIAL_SESSION"].includes(event)) {
        currentUser = next;
        text("profileEmail", next.email || "");
        if (ledgerStatus === "failed" && event === "SIGNED_IN") await refreshWorkspace();
        return;
    }
    sessionVersion++;
    currentUser = next;
    text("authOpen", window.SFT_DEMO ? "Reset demo" : currentUser ? "Log out" : "Sign in");
    text("profileEmail", currentUser?.email || "Not signed in");
    text("welcomeText", currentUser ? "Your financial workspace" : "Sign in to manage your finances.");
    if (currentUser || event === "SIGNED_OUT") v5FinishAuth();
    clearWorkspace();
    if (currentUser) await refreshWorkspace();
}

on("retryData", "click", async () => {
    const button = $("retryData");
    if (button.disabled || !currentUser) return;
    const version = sessionVersion;
    button.disabled = true;
    try { await refreshWorkspace(); }
    finally { if (version === sessionVersion) button.disabled = false; }
});
