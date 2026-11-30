import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {writeFileSync} from "node:fs";
import {performance} from "node:perf_hooks";
const base=process.env.E2E_BASE_URL;
assert.equal(base,"http://localhost:3000");
assert.equal(process.env.DATABASE_URL,"postgresql://qa:qa@localhost:5432/pitou_qa");
const metrics=[], results=[];
function client(){
 let cookie="";
 return async(path,body,method=body?"POST":"GET")=>{
  const t=performance.now();
  const r=await fetch(base+path,{method,headers:{Origin:base,...(cookie?{cookie}:{}),...(body?{"Content-Type":"application/json"}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)});
  const data=await r.json().catch(()=>({}));
  const set=r.headers.get("set-cookie");if(set)cookie=set.split(";")[0];
  metrics.push({method,route:path.split("?")[0].replace(/\/[0-9a-f-]{36,64}(?=\/|$)/g,"/:id"),status:r.status,ms:Math.round(performance.now()-t)});
  return {status:r.status,data};
 };
}
async function check(name,fn){try{await fn();results.push({name,pass:true});console.log("PASS",name)}catch(e){results.push({name,pass:false,error:e.message});console.error("FAIL",name,e.message)}}
async function setup(){
 const call=client(),suffix=randomUUID().slice(0,8);
 const r=await call("/api/auth/signup",{name:"QA Owner",restaurant:"QA Load "+suffix,email:"load-"+suffix+"@pitou.test",password:"local-load-test-password"});
 assert.equal(r.status,201,JSON.stringify(r.data));return call;
}
const stores=await Promise.all(Array.from({length:4},setup));
const order=(name)=>({customer_name:name,destination:"Rua de Teste, 100",total_amount:80});
await check("Concurrent courier creation respects five included slots",async()=>{
 const responses=await Promise.all(Array.from({length:8},(_,i)=>stores[0]("/api/painel/couriers",{name:"QA Courier "+i})));
 assert.equal(responses.filter(x=>x.status===201).length,5,JSON.stringify(responses.map(x=>x.status)));
 assert.equal(responses.filter(x=>x.status===409).length,3);
 const panel=await stores[0]("/api/painel");assert.equal(panel.data.couriers.filter(c=>c.active).length,5);
});
await check("Concurrent reactivation and new couriers share the same capacity",async()=>{
 const call=stores[0];
 const before=await call("/api/painel");
 const ids=before.data.couriers.filter(c=>c.active).slice(0,2).map(c=>c.id);
 assert.equal(ids.length,2);
 for(const id of ids)assert.equal((await call("/api/painel/couriers/"+id,{action:"deactivate"},"PATCH")).status,200);
 const replies=await Promise.all([
  ...ids.map(id=>call("/api/painel/couriers/"+id,{action:"activate"},"PATCH")),
  ...Array.from({length:2},(_,i)=>call("/api/painel/couriers",{name:"QA New Courier "+i}))
 ]);
 assert.equal(replies.filter(r=>r.status===200||r.status===201).length,2,JSON.stringify(replies.map(r=>r.status)));
 assert.equal(replies.filter(r=>r.status===409).length,2);
 const panel=await call("/api/painel");assert.equal(panel.data.couriers.filter(c=>c.active).length,5);
});
await check("Concurrent plan reduction and new courier preserve capacity",async()=>{
 const call=stores[0];
 assert.equal((await call("/api/painel/settings",{extra_couriers:1},"PATCH")).status,200);
 const replies=await Promise.all([
  call("/api/painel/settings",{extra_couriers:0},"PATCH"),
  call("/api/painel/couriers",{name:"QA Last Slot"})
 ]);
 assert.equal(replies.filter(r=>r.status===200||r.status===201).length,1,JSON.stringify(replies.map(r=>r.status)));
 assert.equal(replies.filter(r=>r.status===409).length,1);
 const panel=await call("/api/painel");
 assert.equal(panel.data.couriers.filter(c=>c.active).length,panel.data.plan.courierLimit);
});
await check("Sixteen concurrent orders across four establishments have unique local numbers",async()=>{
 const batches=await Promise.all(stores.map((call,s)=>Promise.all(Array.from({length:4},(_,i)=>call("/api/painel/orders",order("QA Order "+s+"-"+i))))));
 for(const batch of batches){assert.ok(batch.every(r=>r.status===201),JSON.stringify(batch.map(r=>r.status)));assert.equal(new Set(batch.map(r=>r.data.order.number)).size,4);}
 const panels=await Promise.all(stores.map(call=>call("/api/painel")));
 for(const [s,p] of panels.entries()){assert.equal(p.status,200);assert.equal(p.data.orders.length,4);assert.ok(p.data.orders.every(o=>o.customer_name.startsWith("QA Order "+s+"-")));}
});
await check("Twenty concurrent authenticated dashboard reads",async()=>{
 const reads=await Promise.all(Array.from({length:20},(_,i)=>stores[i%4]("/api/painel")));
 assert.ok(reads.every(r=>r.status===200));
});
await check("Concurrent acceptance of one menu order creates exactly one order",async()=>{
 const call=stores[3];const me=await call("/api/auth/me");const slug=me.data.establishment.slug;
 assert.equal((await call("/api/painel/settings",{menu_enabled:true},"PATCH")).status,200);
 const product=await call("/api/painel/menu",{name:"QA Pizza",price:40,category:"Pizza"});assert.equal(product.status,201);
 const customer=client(),m=await customer("/api/cardapio/"+slug+"/pedido",{customer_name:"QA Menu Customer",customer_phone:"44991112222",destination:"Rua de Teste, 100",items:[{id:product.data.id,qty:1}]});assert.equal(m.status,201);
 const replies=await Promise.all(Array.from({length:5},()=>call("/api/painel/orders",{...order("QA Menu Customer"),total_amount:40,menu_order_id:m.data.id})));
 assert.equal(replies.filter(x=>x.status===201).length,1,JSON.stringify(replies.map(x=>x.status)));
 assert.equal(replies.filter(x=>x.status===409).length,4);
 const panel=await call("/api/painel");assert.equal(panel.data.orders.filter(o=>o.customer_name==="QA Menu Customer").length,1);
});
const times=metrics.map(m=>m.ms).sort((a,b)=>a-b);
const p=q=>times[Math.max(0,Math.ceil(times.length*q)-1)]??0;
const summary={requests:metrics.length,p50_ms:p(.5),p95_ms:p(.95),max_ms:times.at(-1),serverErrors:metrics.filter(m=>m.status>=500).length,results,metrics};
writeFileSync("qa-results/concurrency.json",JSON.stringify(summary,null,2));
console.log(JSON.stringify({...summary,metrics:undefined}));
assert.equal(summary.serverErrors,0,"No 5xx under bounded local load");
assert.ok(summary.p95_ms<5000,"Local p95 exceeds 5 seconds");
process.exitCode=results.some(r=>!r.pass)?1:0;
