// A transfer is a single, independent record. No writes to transactions.
const wallets=(()=>{
    const format=new Intl.NumberFormat("en-PK",{minimumFractionDigits:2,maximumFractionDigits:2});
    const money=n=>"Rs. "+(Number.isInteger(Number(n))?pkrFormat:format).format(n);
    const from=$("walletFrom"),to=$("walletTo"),form=$("walletForm"),filter=$("walletFilter"),kind=$("walletKind");
    for(const n of walletNames)for(const select of [from,to,filter])select.add(new Option(n,n));
    const pkDate=date=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Karachi"}).format(date);
    const sample=window.SFT_DEMO?[{source:"Bank",destination:"Cash",amount:6000,created_at:new Date().toISOString(),note:"ATM withdrawal",id:"example"}]:[];
    const shortDate=key=>new Date(key+"T00:00:00Z").toLocaleDateString("en-GB",{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"});
    let ticket=0,book=null,history=[],moves=[],limit=6,busy=false,review=null,pending=null;
    const info=msg=>text("walletFeedback",msg);
    function controls(){
        const locked=busy||!!review;
        for(const id of ["walletFrom","walletTo","walletAmount","walletNote","walletMax","walletSwap"])$(id).disabled=locked;
        for(const id of ["walletSend","walletRefresh","walletAdd"])$(id).disabled=busy;
        $("walletEdit").hidden=!review||busy||!!pending;
        text("walletSend",busy?"Recording…":pending?"Retry same transfer":review?"Confirm "+money(review.amount):"Review transfer");
        for(const button of $("walletCards").children)button.disabled=locked;
    }
    function clear(){
        ticket++;book=null;history=[];moves=[];review=pending=null;busy=false;
        form.reset();filter.value=kind.value="";limit=6;
        $("walletBody").hidden=true;
        for(const id of ["walletTotal","walletDate","walletCards","walletPreview","walletList","walletFeedback","walletState"])$(id).replaceChildren();
        controls();
    }
    function cards(){
        const host=$("walletCards");host.replaceChildren();
        for(const [i,name] of walletNames.entries()){
            const b=nodeOf("button","wallet-card");b.type="button";
            b.setAttribute("aria-pressed",String(name===from.value));
            b.setAttribute("aria-label","Transfer from "+name+", "+money(book.balances[name]));
            const mark=nodeOf("i","",["₨","B","J","E","•••"][i]);
            const amount=nodeOf("strong","",money(book.balances[name]));
            if(book.balances[name]<0)amount.className="wallet-negative";
            b.append(mark,nodeOf("span","",name),amount);
            b.onclick=()=>{
                if(review||busy)return;
                const previous=from.value;
                from.value=name;if(to.value===name)to.value=previous;
                filter.value=name;limit=6;activity();preview();
                for(const btn of host.children)btn.setAttribute("aria-pressed",String(btn===b));
            };
            host.append(b);
        }
    }
    function activity(){
        const list=$("walletList");list.replaceChildren();
        const rows=history.filter(r=>(!filter.value||r.names.includes(filter.value))&&(!kind.value||kind.value===r.type));
        for(const r of rows.slice(0,limit)){
            const line=nodeOf("div","wallet-line "+r.type),caption=nodeOf("div","");
            caption.append(nodeOf("b","",r.title),nodeOf("small","",shortDate(r.day)+" · "+r.detail));
            line.append(caption,nodeOf("strong","",(r.type==="income"?"+ ":r.type==="expense"?"− ":"")+money(r.amount)));
            list.append(line);
        }
        if(!rows.length)list.append(nodeOf("p","","No entries for this selection."));
        $("walletMore").hidden=rows.length<=limit;
        $("walletExport").disabled=!moves.length;
    }
    function preview(){
        if(!book||busy||review)return;
        const host=$("walletPreview");host.replaceChildren();info("");text("walletState","");
        const a=from.value,b=to.value;
        let change;
        try{
            if(value("walletAmount"))change=previewMove(book,a,b,value("walletAmount"));
            else if(a===b)throw Error("Choose two different wallets.");
        }catch(e){info(e.message)}
        for(const [name,after] of [[a,change?.out],[b,change?.into]]){
            const row=nodeOf("div","");
            row.append(nodeOf("span","",name),nodeOf("b","",money(book.balances[name])+(change?" → "+money(after):"")));
            host.append(row);
        }
        return change;
    }
    async function refresh(message=""){
        if(busy)return;
        const mine=++ticket,owner=currentUser?.id,version=sessionVersion;
        $("walletBody").hidden=true;book=null;
        if(!owner){text("walletState","Sign in to see your wallets.");return}
        text("walletState","Loading wallet activity…");
        const current=()=>mine===ticket&&version===sessionVersion&&owner===currentUser?.id;
        try{
            const rows=await fetchFinanceRows("transactions",owner);
            if(!current())return;
            if(rows.error)throw rows.error;
            const result=window.SFT_DEMO?{data:sample.slice()}:await fetchFinanceRows("sft_wallet_transfers",owner);
            if(!current())return;
            if(result.error)throw result.error;
            const day=pkDate(new Date());
            moves=result.data.sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at));
            book=walletBook(rows.data,moves,day);
            if(pending&&moves.some(m=>m.id===pending.p_request)){
                pending=review=null;form.reset();message="Transfer recorded.";
            }
            if(!pending)review=null;
            if(!pending)text("walletFeedback","");
            if(from.value===to.value){
                from.value=walletNames.reduce((a,b)=>book.balances[a]>=book.balances[b]?a:b);
                to.value=from.value==="Cash"?"Bank":"Cash";
            }
            history=moves.map(m=>({names:[m.source,m.destination],title:m.source+" → "+m.destination,day:pkDate(new Date(m.created_at)),amount:m.amount,type:"transfer",detail:m.note||"Transfer"}));
            for(const r of rows.data){
                if(r.date>day)continue;
                const name=walletName(r.payment_method);
                history.push({names:[name],title:r.title,day:r.date,amount:r.amount,type:r.type,detail:name});
            }
            history.sort((a,b)=>b.day.localeCompare(a.day));
            text("walletTotal",money(book.total));
            text("walletDate","All entries through "+shortDate(day)+" · PKT");
            limit=6;cards();activity();controls();preview();
            text("walletState",pending?"Unconfirmed transfer. Retry the same request or refresh to check.":message);
            $("walletBody").hidden=false;
            if(message)info(message);
        }catch(e){
            if(!current())return;
            book=null;
            text("walletState",(message?message+" ":"")+"Wallets unavailable. Check the connection and Phase 10 SQL setup, then refresh.");
        }
    }
    on("walletRefresh","click",()=>{if(requireLogin())refresh()});
    on("walletAdd","click",()=>{openTransaction();$("paymentMethod").value=from.value});
    for(const el of [filter,kind])el.onchange=()=>{limit=6;activity()};
    on("walletMore","click",()=>{limit+=10;activity()});
    on("walletSwap","click",()=>{[from.value,to.value]=[to.value,from.value];cards();preview()});
    on("walletMax","click",()=>{$("walletAmount").value=String(Math.max(0,book.balances[from.value]));preview()});
    from.onchange=()=>{cards();preview()};
    to.onchange=preview;
    on("walletAmount","input",preview);
    on("walletEdit","click",()=>{review=null;controls();preview();$("walletAmount").focus()});
    on("walletForm","submit",async()=>{
        if(!book||busy||!currentUser)return;
        if(!review){
            const change=preview();
            if(!change)return;
            review={...change,source:from.value,destination:to.value,note:value("walletNote")};
            controls();$("walletSend").focus();info("Record "+money(change.amount)+" from "+from.value+" to "+to.value+"? Total stays "+money(book.total)+".");
            return;
        }
        const version=sessionVersion;
        if(!pending){
            const bytes=crypto.getRandomValues(new Uint8Array(16));
            bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
            const id=Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("").replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/,"$1-$2-$3-$4-$5");
            pending={p_owner:currentUser.id,p_request:id,p_source:review.source,p_destination:review.destination,p_amount:review.amount,p_note:review.note};
        }
        busy=true;controls();
        try{
            if(window.SFT_DEMO){
                sample.push({...review,id:pending.p_request,created_at:new Date().toISOString()});
            }else{
                const response=await db.rpc("sft_record_transfer",pending);
                if(version!==sessionVersion)return;
                if(response.error)throw response.error;
                if(response.data!==pending.p_request)throw Error("Unknown response");
            }
            if(version!==sessionVersion)return;
            const msg=money(review.amount)+" recorded · "+review.source+" → "+review.destination+".";
            pending=review=null;busy=false;
            $("walletAmount").value=$("walletNote").value="";
            filter.value=kind.value="";controls();await refresh(msg);
        }catch(e){
            if(version!==sessionVersion)return;
            busy=false;
            if(/INSUFFICIENT_BALANCE|INVALID_TRANSFER|SESSION_CHANGED|REQUEST_CHANGED/.test(e.message||"")){
                pending=review=null;controls();await refresh("Transfer declined. Check the latest balance and details.");
            }else{
                controls();info("Confirmation missing. Refresh or retry with the same reference before starting another transfer.");
            }
        }
    });
    on("walletExport","click",()=>{
        if(!currentUser||!book||!moves.length)return;
        const a=document.createElement("a");
        a.download="Superior-Transfers-"+today()+".json";
        a.href=URL.createObjectURL(new Blob([JSON.stringify(moves.map(({id,source,destination,amount,note,created_at})=>({id,source,destination,amount,note,created_at})),null,2)],{type:"application/json"}));
        a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
    });
    return {refresh,clear};
})();
