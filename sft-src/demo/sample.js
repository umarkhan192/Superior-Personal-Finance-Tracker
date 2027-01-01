// The public demo has its own temporary store. It never loads provider configuration.
window.SFT_DEMO=true;
const returnLink=document.getElementById("v75DemoLink");
if(["http:","https:"].includes(location.protocol)){
    returnLink.href="index.html";
    returnLink.replaceChildren(returnLink.firstElementChild,"Back to tracker");
} else returnLink.remove();
(() => {
const listeners=[], month=new Date().toLocaleDateString('sv-SE').slice(0,7);
const d=day=>month+'-'+String(day).padStart(2,'0');
const ahead=n=>{const date=new Date();date.setDate(date.getDate()+n);return date.toLocaleDateString('sv-SE')};
const a='sample';
let serial=0;
const make=(row,user_id=a)=>({id:String(++serial).padStart(5,'0'),user_id,...row});
const rows={
  transactions:[
    ...[['Monthly allowance','Allowance','income',35000,1],['Residence','Hostel Rent','expense',9900,2],
    ['Bus pass','Transport','expense',1800,4],['Lunch','Food','expense',450,8],['Design work','Freelance','income',7800,12],
    ['Data plan','Internet','expense',1450,16],['Groceries','Food','expense',1250,19],['Course books','Education','expense',2700,22],
    ['Tutoring','Freelance','income',3000,24],['Stationery','Education','expense',880,26]].map(([title,category,type,amount,day])=>make({title,category,type,amount,date:d(day),payment_method:day===1?'Bank':day===12?'JazzCash':day===24?'Easypaisa':day===2||day===4||day===16?'Bank':day===19?'JazzCash':'Cash',notes:''})),
  ],
  budgets:[make({category:'Overall',amount:30000,month:d(1)}),make({category:'Food',amount:4500,month:d(1)})],
  bills:[make({title:'Electricity',amount:1600,category:'Utilities',status:'pending',due_date:d(3)})],
  savings_goals:[make({title:'New laptop',saved_amount:36000,target_amount:85000,target_date:null})],
  debts:[make({title:'Books',person_name:'Classmate',total_amount:900,paid_amount:200,type:'borrowed',due_date:d(5)})],
  recurring_transactions:[make({title:'Hostel internet',category:'Internet',amount:500,next_date:ahead(6),type:'expense',frequency:'monthly',active:true}),
    make({title:'Tutoring sessions',category:'Freelance',amount:2800,next_date:ahead(4),type:'income',frequency:'weekly',active:true}),
    make({title:'Hostel rent',category:'Hostel Rent',amount:9900,next_date:ahead(12),type:'expense',frequency:'monthly',active:true})],
  profiles:[make({full_name:'Umar'})],user_settings:[make({notifications_enabled:true,theme:'light'})]
};
// Five preceding months of fictional transactions make the date filters explorable.
const now=new Date();
for(const [offset,incoming,outgoing] of [[5,26500,13500],[4,39000,23800],[3,34000,16200],[2,47500,28400],[1,40500,20700]]){
 const prev=new Date(now.getFullYear(),now.getMonth()-offset,1).toLocaleDateString('sv-SE').slice(0,7);
 const record=(title,type,category,amount,day)=>make({title,type,amount,date:prev+'-'+day,category,payment_method:'Bank',notes:''});
 rows.transactions.push(record('Allowance','income','Allowance',incoming,'01'),record('Residence','expense','Hostel Rent',9500,'03'),record('Campus meals','expense','Food',outgoing-11500,'07'),record('Bus pass','expense','Transport',2000,'18'));
 rows.budgets.push(make({category:'Overall',amount:30000,month:prev+'-01'}));
}
const api={owner:a};
function from(table){
 const filters=[];
 let mode='read',payload,limit=500;
 const q={
 select(){return q},eq(key,value){filters.push(r=>r[key]===value);return q},order(){return q},limit(n){limit=n;return q},gt(k,v){filters.push(r=>r[k]>v);return q},
 insert(v){mode='insert';payload=v;return q},update(v){mode='update';payload=v;return q},delete(){mode='delete';return q},upsert(v,opts){mode='upsert';payload=v;q.cols=opts.onConflict.split(',');return q},
 single(){return run(true)},maybeSingle(){return run(true)},then(ok,bad){return run(false).then(ok,bad)}
 };
 async function run(single){
   const user=api.owner;



   if(!rows[table])throw Error('Missing table '+table);
   let data=rows[table].filter(r=>filters.every(fn=>fn(r))).slice(0,limit);

   if(mode==='insert'||mode==='upsert'){
     data=[].concat(payload).map(row=>{
       if(row.user_id!==user)throw Error('missing owner');
       const old=mode==='upsert'&&rows[table].find(r=>q.cols.every(k=>r[k]===row[k]));
       if(old)return Object.assign(old,row);
       const fresh=make({...row},row.user_id);
       rows[table].push(fresh);return fresh;
     })
   }else if(mode==='update')data.forEach(r=>Object.assign(r,payload));
   else if(mode==='delete')rows[table]=rows[table].filter(r=>!data.includes(r));
   return {data:structuredClone(single?data[0]||null:data),error:null};
 }
 return q;
}
window.SFT_SAMPLE={from,auth:{
   onAuthStateChange(callback){queueMicrotask(()=>callback("INITIAL_SESSION",{user:{id:a,email:"student@example.test"}}))},
   async signOut(){location.reload();return {error:null}}
}};
})();
