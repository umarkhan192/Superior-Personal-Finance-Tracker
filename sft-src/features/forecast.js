const forecast = (() => {
    const page = $("analytics");
    const heading = page?.querySelector(".section-heading");

    if (!heading || $("v74Forecast")) return;

    const card = document.createElement("section");

    card.id = "v74Forecast";
    card.className = "v74-forecast";

    card.innerHTML = `
      <div class="v74-head"><div><h3>Cash flow planner</h3><p id="planDates">From tomorrow</p></div>
      <button type="button" class="secondary-button" id="v74Refresh">Refresh forecast</button></div>
      <div class="planControls">
        <div role="group" aria-label="Forecast length" id="planRange">
          <button type="button" data-days="7" aria-pressed="false">7 days</button>
          <button type="button" data-days="30" aria-pressed="true">30 days</button>
          <button type="button" data-days="90" aria-pressed="false">90 days</button>
        </div>
        <label><input id="v74Bills" type="checkbox" checked> Unpaid bills</label>
        <label><input id="v74Recurring" type="checkbox" checked> Recurring</label>
      </div>
      <p id="v74Status" role="status"></p>
      <div id="v74Metrics" hidden>
        <div class="v74-grid">
          <div><span>Opening balance</span><strong id="v74Opening"></strong></div>
          <div><span>Scheduled in</span><strong id="v74Income"></strong></div>
          <div><span>Scheduled out</span><strong id="v74Expense"></strong></div>
          <div><span>Baseline ending</span><strong id="v74Ending"></strong></div>
        </div>
        <div class="planSplit">
          <div class="planForm">
            <div><h4>What if?</h4><button type="button" id="planReset">Reset</button></div>
            <p>Try amounts in PKR without changing your records.</p>
            <label>Minimum balance to keep<input inputmode="decimal" placeholder="0" id="planFloor" maxlength="15"></label>
            <label>One purchase tomorrow<input inputmode="decimal" placeholder="0" id="planOnce" maxlength="15"></label>
            <label>Extra spending per day<input inputmode="decimal" placeholder="0" id="planDaily" maxlength="15"></label>
            <p id="planError" role="alert"></p>
          </div>
          <div id="planPreview">
            <div class="planFigures"><div>Scenario ending<strong id="planEnd"></strong></div><div>Daily spending ceiling<strong id="planLimit"></strong></div></div>
            <div id="planKey"><span>Baseline</span><span>Scenario</span><span>Minimum</span></div>
            <svg id="planChart" viewBox="0 0 600 176" preserveAspectRatio="none" aria-hidden="true"></svg>
            <input type="range" min="0" step="1" id="planCursor" aria-label="Inspect a forecast day">
            <div id="planDay"></div>
            <p id="v74Risk" aria-live="polite"></p>
          </div>
        </div>
        <details id="planSchedule"><summary>Upcoming payments and income</summary><div id="planList"></div></details>
      </div>
      <details class="v74-note"><summary>How the forecast works</summary>
        Opening balance is recorded income minus expenses through today. Future transactions and selected reminders form the baseline. Unpaid bills due by today fall on tomorrow. Recurring schedules already due are skipped. Debts and unrecorded costs are excluded. The same payment entered in multiple sources may count twice.
        The ceiling is the largest equal daily amount that keeps each projected day-end balance at or above your minimum after the purchase. It replaces the extra daily input. This estimate does not verify your bank balance or intraday timing.
      </details>`;
    heading.after(card);
    let snapshot=null, request=0, days=30, baseline=null, plan=null;
    const fields=["planFloor","planOnce","planDaily"].map(id=>$(id));
    const pretty=key=>key==="Start"?"Today":new Date(key+"T00:00:00Z").toLocaleDateString("en-GB",{day:"numeric",month:"short",timeZone:"UTC"});
    function clear(message){
        baseline=plan=null;
        $("planCursor").removeAttribute("aria-valuetext");
        $("v74Metrics").hidden=true;
        for(const id of ["v74Opening","v74Ending","v74Income","v74Expense","v74Risk","planChart","planEnd","planLimit","planDay","planList","planError","planDates"])$(id).replaceChildren();
        text("v74Status",message);
    }
    function inspect(){
        if(!plan)return;
        const i=Number($("planCursor").value), p=plan.points[i];
        const label=pretty(p.label)+" · "+money(p.balance)+" vs "+money(baseline.points[i].balance)+" baseline";
        text("planDay",label);
        $("planCursor").setAttribute("aria-valuetext",label);
        $("planMarker").setAttribute("x1",600*i/days);
        $("planMarker").setAttribute("x2",600*i/days);
    }
    function simulate(){
        if(!baseline)return;
        plan=null;
        $("planCursor").removeAttribute("aria-valuetext");
        $("planPreview").hidden=true;
        const values=fields.map(el=>{
            const n=formAmount(el.value.trim()||"0");
            el.setAttribute("aria-invalid",String(!Number.isFinite(n)));
            return n;
        });
        if(values.some(n=>!Number.isFinite(n)))return text("planError","Enter non-negative PKR amounts with up to two decimal places.");
        try{
            const floor=values[0];
            plan=spendingPlan(baseline,...values);
            text("planError","");
            text("planEnd",money(plan.ending));
            text("planLimit",plan.limit===null?"Minimum out of reach":money(plan.limit));
            const low=plan.low;
            $("v74Risk").dataset.risk=String(!!plan.first);
            text("v74Risk",(plan.first?"First below minimum on "+pretty(plan.first.label)+". ":"Minimum maintained. ")+"Lowest close "+money(low.balance)+" on "+pretty(low.label)+". Extra cost "+money(plan.extra)+".");
            const all=[floor,...baseline.points.map(p=>p.balance),...plan.points.map(p=>p.balance)];
            const min=Math.min(...all),max=Math.max(...all);
            const y=n=>max===min?88:160-144*(n-min)/(max-min);
            const path=points=>points.map((p,i)=>(i?"L":"M")+600*i/days+" "+y(p.balance)).join(" ");
            $("planChart").innerHTML='<path d="'+path(plan.points)+' L600 176 H0 Z" fill="var(--primary-soft)"/>'+
                '<path d="M0 '+y(floor)+' H600" stroke="var(--danger)" stroke-dasharray="5 5"/>'+
                '<path d="'+path(plan.points)+'" stroke="var(--primary)" fill="none" stroke-width="4"/>'+
                '<path d="'+path(baseline.points)+'" stroke="var(--muted)" fill="none" stroke-width="2" stroke-dasharray="7 5"/>'+
                '<line id="planMarker" y1="0" y2="176" stroke="var(--text)" stroke-width="3"/>';
            $("planPreview").hidden=false;
            inspect();
        }catch(error){plan=null;text("planError",error.message)}
    }
    function render(){
        if(!snapshot||snapshot.version!==sessionVersion||!currentUser)return;
        try{
            const b=buildForecast(snapshot.tx,snapshot.bills,snapshot.recurring,today(),{
                days,bills:$("v74Bills").checked,recurring:$("v74Recurring").checked
            });
            baseline=b;
            $("v74Metrics").hidden=false;
            text("planDates",pretty(b.points[1].label)+" – "+pretty(b.points.at(-1).label)+" · "+days+" days from tomorrow");
            for(const key of ["Opening","Ending","Income","Expense"])text("v74"+key,money(b[key.toLowerCase()]));
            text("v74Status",b.eventCount+(b.eventCount===1?" scheduled entry":" scheduled entries")+(b.overdueRecurring?" · "+b.overdueRecurring+(b.overdueRecurring===1?" recurring schedule skipped":" recurring schedules skipped"):""));
            const list=$("planList");
            list.replaceChildren();
            if(!b.eventCount)list.textContent="No scheduled entries in this period.";
            for(const point of b.points.slice(1)){
                if(!point.entries.length)continue;
                const group=document.createElement("details"),summary=document.createElement("summary");
                summary.textContent=pretty(point.label)+" · "+point.entries.length+" scheduled · Close "+money(point.balance);
                group.append(summary);
                group.ontoggle=()=>{
                    if(!group.open||group.children.length>1)return;
                    for(const e of point.entries){
                        const row=document.createElement("div"),name=document.createElement("span"),amount=document.createElement("b");
                        name.textContent=e.title+" · "+e.source;
                        amount.className=e.type;
                        amount.textContent=(e.type==="income"?"+ ":"− ")+money(e.amount);
                        row.append(name,amount);group.append(row);
                    }
                };
                list.append(group);
            }
            $("planCursor").max=days;
            $("planCursor").value=days;
            simulate();
        }catch(error){clear("Forecast unavailable. "+error.message)}
    }
    for(const field of fields)field.addEventListener("input",simulate);
    on("planCursor","input",inspect);
    on("planReset","click",()=>{fields.forEach(el=>el.value="");simulate()});
    for(const button of card.querySelectorAll("[data-days]"))button.onclick=()=>{
        days=Number(button.dataset.days);
        for(const el of card.querySelectorAll("[data-days]"))el.setAttribute("aria-pressed",String(el===button));
        render();
    };
    async function refresh() {

        const token = ++request;
        const version = sessionVersion;
        const userId = currentUser?.id;

        snapshot = null;

        if (!userId) {

            $("v74Refresh").disabled = false;

            clear("Sign in to view your private forecast.");

            return;
        }

        $("v74Refresh").disabled = true;

        clear("Loading forecast records...");

        const sameSession = () =>
            token === request &&
            sessionVersion === version &&
            currentUser?.id === userId;

        try {

            const results = await Promise.all([

                fetchFinanceRows("transactions", userId),

                fetchFinanceRows("bills", userId),

                fetchFinanceRows(
                    "recurring_transactions",
                    userId
                )
            ]);

            if (!sameSession()) return;

            for (const result of results) {

                if (result.error) throw result.error;
            }

            snapshot = {
                version,
                tx: results[0].data,
                bills: results[1].data,
                recurring: results[2].data
            };

            if (!page.hidden) render();

        } catch (error) {

            if (sameSession()) {

                clear(
                    "Could not load forecast. " +
                    (error.message || "Try again.")
                );
            }

        } finally {

            if (sameSession()) {

                $("v74Refresh").disabled = false;
            }
        }
    }

    on("v74Refresh", "click", () => {

        if (!currentUser) {

            $("authOpen")?.click();

        } else {

            refresh();
        }
    });

    on("v74Bills", "change", render);
    on("v74Recurring", "change", render);

    function invalidate() {
        fields.forEach(el=>el.value="");
        $("planCursor").removeAttribute("aria-valuetext");
        $("planSchedule").open=false;
        request++;
        snapshot = null;
        $("v74Refresh").disabled = false;
        clear(currentUser ? "Refresh to calculate forecast." : "Sign in to view your private forecast.");
    }
    return { invalidate, refresh };
})();
