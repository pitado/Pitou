import http from "node:http";
import pg from "pg";
import {randomUUID} from "node:crypto";
const url="postgresql://qa:qa@localhost:5432/pitou_qa";
if(process.env.DATABASE_URL!==url) throw Error("Only disposable QA database allowed");
const pool=new pg.Pool({connectionString:url});
const send=(res,status,data)=>{res.writeHead(status,{"content-type":"application/json"});res.end(JSON.stringify(data))};
async function body(req){let b="";for await(const c of req)b+=c;return b?JSON.parse(b):{}}
async function query(client,q){
 const r=await client.query({text:q.query,values:q.params||[],rowMode:"array",types:{getTypeParser:()=>v=>v}});
 return {command:r.command,rowCount:r.rowCount,fields:r.fields,rows:r.rows};
}
http.createServer(async(req,res)=>{
 let c;
 try{
  if(req.method!=="POST"||req.url!=="/sql")return send(res,404,{message:"unknown"});
  const q=await body(req);c=await pool.connect();
  if(Array.isArray(q.queries)){
   await c.query("BEGIN");const results=[];
   try{for(const x of q.queries)results.push(await query(c,x));await c.query("COMMIT")}
   catch(e){await c.query("ROLLBACK");throw e}
   return send(res,200,{results});
  }
  return send(res,200,await query(c,q));
 }catch(e){console.error(e.message);return send(res,400,{message:e.message,code:e.code,detail:e.detail})}
 finally{c?.release()}
}).listen(4444,"127.0.0.1");
const subscriptions=new Map(),payments=new Map(),keys=new Map(),calls=[];
let seq=1000;
http.createServer(async(req,res)=>{
 try{
 const path=new URL(req.url,"http://localhost").pathname,method=req.method,b=await body(req);
 if(path==="/__test/calls")return send(res,200,calls);
 if(path.startsWith("/__test/pay/")){
 const id=path.split("/").at(-1),s=subscriptions.get(id);
 if(!s)return send(res,404,{message:"not found"});
 s.status="authorized";s.next_payment_date=new Date(Date.now()+30*86400000).toISOString();return send(res,200,s);
 }
 if(path.startsWith("/__test/pix/")){
 const p=payments.get(path.split("/").at(-1));if(!p)return send(res,404,{message:"not found"});
 Object.assign(p,b);return send(res,200,p);
 }
 calls.push({method,url:path,body:b});
 if(req.headers.authorization!=="Bearer TEST-fake-token")return send(res,401,{message:"invalid token"});
 if(path==="/preapproval"&&method==="POST"){
 if(/@gmail\.com$/i.test(b.payer_email))return send(res,400,{message:"Both payer and collector must be real or test users"});
 const id=randomUUID();const s={...b,id,init_point:"https://www.mercadopago.com.br/subscriptions/checkout?preapproval_id="+id};subscriptions.set(id,s);return send(res,201,s);
 }
 if(path.startsWith("/preapproval/")){
 const s=subscriptions.get(path.split("/").at(-1));if(!s)return send(res,404,{message:"not found"});
 if(method==="PUT")Object.assign(s,b);return send(res,200,s);
 }
 if(path==="/v1/payments"&&method==="POST"){
 const k=req.headers["x-idempotency-key"];if(keys.has(k))return send(res,201,payments.get(keys.get(k)));
 const id=String(++seq),p={...b,id,status:"pending",currency_id:"BRL",point_of_interaction:{transaction_data:{qr_code:"QA-PIX-ONLY",qr_code_base64:"cWE="}}};
 keys.set(k,id);payments.set(id,p);return send(res,201,p);
 }
 if(path.startsWith("/v1/payments/")){
 const p=payments.get(path.split("/").at(-1));if(!p)return send(res,404,{message:"not found"});
 if(method==="PUT")Object.assign(p,b);return send(res,200,p);
 }
 return send(res,404,{message:"not found"});
 }catch(e){return send(res,500,{message:e.message})}
}).listen(4445,"127.0.0.1");
console.log("QA local services ready");
