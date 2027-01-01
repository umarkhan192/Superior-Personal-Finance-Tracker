// One navigation path for the desktop sidebar, mobile tabs and in-app actions.
const sidebar = $("sidebar");
const drawerQuery = window.matchMedia("(max-width: 900px)");
const navLinks = [...document.querySelectorAll("[data-page]")];
const screens = new Map([...document.querySelectorAll("section.page")].map(page => [page.id, page]));
const main = $("mainContent");
let overlay = null;
let returnFocus = null;

function focusables(root) {
    return [...root.querySelectorAll('a[href],button,input,select,textarea,[tabindex="0"]')]
        .filter(el => el.getClientRects().length && !el.disabled && el.tabIndex >= 0);
}

function syncRail() {
    sidebar.inert = overlay !== sidebar && (!!overlay || drawerQuery.matches);
}
syncRail();
function setOverlay(element) {
    overlay = element;
    main.inert = !!overlay;
    syncRail();
    document.body.classList.toggle("overlay-open", !!overlay);
}

function setDrawer(open, trigger, restore = true) {
    if (overlay && overlay !== sidebar) return;
    if (open && !drawerQuery.matches) return;
    if (open) returnFocus = trigger || document.activeElement;
    sidebar.classList.toggle("open", open);
    $("drawerShade").hidden = !open;
    for (const id of ["menuToggle", "mobileMore"]) $(id).setAttribute("aria-expanded", String(open));
    if (open) {
        setOverlay(sidebar);
        $("drawerClose").focus({preventScroll:true});
    } else if (overlay === sidebar) {
        setOverlay(null);
        if (restore) returnFocus?.focus({preventScroll:true});
        returnFocus = null;
    }
}

let restoringView=false;
function recordView(page) {
    if(restoringView||!/^(https?:|file:)$/.test(location.protocol)||location.search||location.hash)return;
    try{
        const here=screens.has(activePage)?activePage:"dashboard";
        if(here===page)return;
        if(!history.state?.sftPage)history.replaceState({sftPage:here},"");
        history.pushState({sftPage:page},"");
    }catch{/* Private browsing may disable history writes. */}
}
window.addEventListener("popstate",event=>{
    const page=event.state?.sftPage;
    if(!screens.has(page))return;
    if(overlay&&overlay!==sidebar)return;
    restoringView=true;
    try{openPage(page)}finally{restoringView=false}
});
function openPage(page, focus = true) {
    if (!screens.has(page) || (overlay && overlay !== sidebar)) return;
    if(focus)recordView(page);
    activePage = page;
    $("toastContainer")?.replaceChildren();
    text("appMessage", "");
    for (const [name, section] of screens) section.hidden = name !== page;
    for (const link of navLinks) {
        const active = link.dataset.page === page;
        link.classList.toggle("active", active);
        if (active) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
    }
    $("mobileMore").classList.toggle("active", !$("mobileTabbar").querySelector("a.active"));
    const link = navLinks.find(item => item.dataset.page === page);
    const title = link?.dataset.title || link?.textContent.replace(link.querySelector(".nav-icon")?.textContent || "", "").trim();
    text("pageTitle", title || "Dashboard");
    document.title = (title || "Dashboard") + " · SUPERIOR Finance" + (window.SFT_DEMO?" Demo":"");
    setDrawer(false, null, false);
    if (focus) {
        $("pageTitle").focus({preventScroll:true});
        window.scrollTo({top:0, behavior:"instant"});
    }
    switch (page) {
        case "wallets": void wallets.refresh(); break;
        case "dashboard": renderDashboard(); break;
        case "analytics": renderAnalytics(); void forecast.refresh(); break;
        case "comparison": renderComparison(); break;
        case "reports": generateReport(); showReportRanges(); break;
        case "notifications": renderNotifications(); break;
        case "calendar": renderCalendar(); break;
        case "assistant": renderAssistant(); break;
    }
}

for (const link of navLinks) link.addEventListener("click", event => {
    event.preventDefault();
    openPage(link.dataset.page);
});
document.querySelector(".logo").addEventListener("click", event => {
    event.preventDefault();
    openPage("dashboard");
});
for (const id of ["menuToggle","mobileMore"]) on(id, "click", event => setDrawer(true, event.currentTarget));
for (const id of ["drawerShade","drawerClose"]) on(id, "click", () => setDrawer(false));
drawerQuery.addEventListener("change", () => { if (!drawerQuery.matches) setDrawer(false); syncRail(); });

function showModal(id) {
    const element = $(id);
    if (!element || overlay === element) return;
    if (overlay === sidebar) setDrawer(false);
    if (overlay) closeModal(overlay.id);
    returnFocus = document.activeElement;
    element.hidden = false;
    setOverlay(element);
    (focusables(element).find(el => el.tagName === "INPUT" && !el.readOnly) || focusables(element)[0])?.focus();
}

function closeModal(id) {
    const element = $(id);
    if (!element) return;
    element.hidden = true;
    if(id==="finder")resetFinder();
    if (overlay !== element) return;
    setOverlay(null);
    if (returnFocus?.isConnected) returnFocus.focus({preventScroll:true});
    returnFocus = null;
}

document.addEventListener("keydown", event => {
    if (!overlay) return;
    if (event.key === "Escape") {
        event.preventDefault();
        if (overlay === sidebar) setDrawer(false);
        else if (overlay.id === "authModal") $("closeAuth").click();
        else if (overlay.id === "recoveryModal") $("closeRecovery").click();
        else closeModal(overlay.id);
    }
    if (event.key !== "Tab") return;
    const items = focusables(overlay);
    if (!items.length) return event.preventDefault();
    const next = items.indexOf(document.activeElement) + (event.shiftKey ? -1 : 1);
    if (next < 0 || next >= items.length) {
        event.preventDefault();
        items[next < 0 ? items.length - 1 : 0].focus();
    }
});
for (const button of document.querySelectorAll('[data-action^="add-"]')) {
    button.addEventListener("click", () => openTransaction(button.dataset.action === "add-income" ? "income" : "expense"));
}
document.addEventListener("visibilitychange", () => {
    if (!document.hidden && activePage === "dashboard") renderDashboard();
});
new MutationObserver(() => {
    const dark = document.body.classList.contains("dark-mode");
    if (dark === ($("themeToggle").getAttribute("aria-pressed") === "true")) return;
    $("themeToggle").setAttribute("aria-pressed", String(dark));
    if (activePage === "dashboard") renderDashboard();
    if (activePage === "analytics") renderAnalytics();
}).observe(document.body, {attributes:true, attributeFilter:["class"]});
$("themeToggle").setAttribute("aria-pressed", String(document.body.classList.contains("dark-mode")));

// Colour is a device preference, independent of the account's light/dark setting.
const palettes = {forest:"Forest",ocean:"Ocean",iris:"Iris",clay:"Clay"};
const paletteKey = window.SFT_DEMO ? "sft.demo.palette" : "sft.palette";
const presetButtons = [];
function applyPalette(key,save=false) {
    if(!Object.hasOwn(palettes,key)) key="forest";
    document.body.dataset.palette=key;
    document.querySelector("[data-palette-name]").textContent=palettes[key];
    for(const item of presetButtons) item.setAttribute("aria-pressed",String(item.dataset.swatch===key));
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content',getComputedStyle(document.body).getPropertyValue('--accent').trim());
    if(save){
        try{
            localStorage.setItem(paletteKey,key);
            text("paletteStatus",palettes[key]+" saved on this browser.");
        }catch{
            text("paletteStatus","Preview only. Browser storage is unavailable.");
        }
        if(activePage==="dashboard") renderDashboard();
        if(activePage==="analytics") renderAnalytics();
    }
}
for(const group of document.querySelectorAll(".swatches,.preset-grid")){
    for(const [key,name] of Object.entries(palettes)){
        const item=document.createElement("button");
        item.type="button";
        item.dataset.swatch=key;
        item.title=name;
        item.setAttribute("aria-label",name);
        if(group.classList.contains("preset-grid"))item.textContent=name;
        item.addEventListener("click",()=>applyPalette(key,true));
        group.append(item);
        presetButtons.push(item);
    }
}
let initialPalette;
try {initialPalette=localStorage.getItem(paletteKey)} catch { /* Use the default palette. */ }
applyPalette(initialPalette);
