import assert from "node:assert/strict";
import {can} from "../../lib/roles.ts";
const base=process.env.E2E_BASE_URL;
assert.equal(base,"http://localhost:3000");
assert.equal(process.env.DATABASE_URL,"postgresql://qa:qa@localhost:5432/pitou_qa");
let failed=0;
async function check(name,fn){try{await fn();console.log("PASS",name)}catch(e){failed++;console.error("FAIL",name,e.message)}}
const expected={owner:[true,true,true],manager:[true,true,false],staff:[true,false,false]};
for(const [role,allowed] of Object.entries(expected))await check("Role "+role,()=>assert.deepEqual(["orders","manage","owner"].map(p=>can(role,p)),allowed));
await check("Unrecognized roles have no permissions",()=>{for(const role of [null,undefined,"","unknown","OWNER","admin"])for(const p of ["orders","manage","owner"])assert.equal(can(role,p),false)});
for(const path of ["/entrar","/painel","/acompanhar/invalid","/entregador/invalid","/convite/invalid","/api/auth/me"]){
 await check("Private headers "+path,async()=>{
  const r=await fetch(base+path,{redirect:"manual"});
  assert.equal(r.headers.get("x-content-type-options"),"nosniff");
  assert.equal(r.headers.get("x-frame-options"),"DENY");
  assert.equal(r.headers.get("referrer-policy"),"no-referrer");
  assert.match(r.headers.get("x-robots-tag")||"",/noindex/);
 });
}
await check("Anonymous session response is private",async()=>{
 const r=await fetch(base+"/api/auth/me");
 assert.equal(r.status,401);
 assert.match(r.headers.get("cache-control")||"",/no-store/);
});
await check("Session cookie attributes",async()=>{
 const r=await fetch(base+"/api/auth/signup",{method:"POST",headers:{"Content-Type":"application/json",Origin:base},body:JSON.stringify({name:"QA Security",restaurant:"QA Security",email:"security-"+crypto.randomUUID()+"@pitou.test",password:"local-QA-test-password"})});
 assert.equal(r.status,201);
 const cookie=r.headers.get("set-cookie")||"";
 for(const attr of [/HttpOnly/i,/Secure/i,/SameSite=Lax/i,/Path=\//i])assert.match(cookie,attr);
});
process.exitCode=failed?1:0;
