// When Chart.js is unavailable the underlying values are still useful.
// Build labels with textContent because category names come from user records.
function chartValues(canvas, labels, datasets) {
    const host = canvas.parentElement;
    canvas.hidden = true;
    const list = document.createElement("div");
    list.className = "chart-values";
    list.tabIndex = 0;
    list.setAttribute("role","region");
    list.setAttribute("aria-label",canvas.getAttribute("aria-label") || "Chart values");
    let max = 1;
    for (const set of datasets) for (const amount of set.data) max = Math.max(max, Math.abs(amount));
    labels.forEach((label,index) => {
        datasets.forEach((set,i) => {
            const amount = Number(set.data[index]);
            if (!Number.isFinite(amount)) return;
            const row = document.createElement("div");
            const name = document.createElement("span");
            const total = document.createElement("strong");
            const bar = document.createElement("span");
            name.textContent = String(label) + (datasets.length > 1 ? " · " + set.label : "");
            total.textContent = money(amount);
            bar.className = "value-bar";
            bar.style.width = Math.min(100,Math.abs(amount) * 100 / max) + "%";
            bar.style.backgroundColor = Array.isArray(set.backgroundColor)
                ? set.backgroundColor[index % set.backgroundColor.length]
                : (i === 0 ? "var(--success)" : "var(--danger)");
            row.append(name,total,bar);
            list.appendChild(row);
        });
    });
    host.appendChild(list);
}
