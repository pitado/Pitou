import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";
const base=process.env.E2E_BASE_URL;
assert.equal(base,"http://localhost:3000");
assert.equal(process.env.DATABASE_URL,"postgresql://qa:qa@localhost:5432/pitou_qa");
const post=async(path,body)=>fetch(base+path,{method:"POST",headers:{"content-type":"application/json",origin:base},body:JSON.stringify(body)});
const emails=async()=>await (await fetch("http://127.0.0.1:4447/__test/emails")).json();
const email="reset-"+randomUUID()+"@pitou.test", old="old-password-123", next="new-password-456";
const signup=await post("/api/auth/signup",{name:"QA Reset",restaurant:"QA Reset "+randomUUID(),email,password:old});
assert.equal(signup.status,201);
const cookie=signup.headers.get("set-cookie").split(";")[0];
const unknown=await post("/api/auth/forgot-password",{email:"unknown-"+randomUUID()+"@pitou.test"});
const known=await post("/api/auth/forgot-password",{email});
assert.equal(known.status,200);assert.deepEqual(await known.json(),await unknown.json());
const messages=(await emails()).filter(m=>m.to.includes(email));
assert.equal(messages.length,1);
const token=messages[0].text.match(/#token=([a-f0-9]{64})/)[1];
assert.ok(messages[0].html.includes("href=\""+base+"/recuperar-senha#token="+token+"\""));
assert.ok(messages[0].html.includes("https://www.instagram.com/pitou.com.br/"));
assert.equal((messages[0].html.match(/p-symbol-v1\.png/g)||[]).length,1);
for(const asset of ["p-symbol-v1.png","reset-art-v1.png","instagram-v1.png","clock-v1.png"]){
  assert.ok(messages[0].html.includes("/email/"+asset));
  const image=await fetch(base+"/email/"+asset);assert.equal(image.status,200);assert.match(image.headers.get("content-type")||"",/image\/png/);
}
const repeat=await post("/api/auth/forgot-password",{email});assert.equal(repeat.status,200);
assert.equal((await emails()).filter(m=>m.to.includes(email)).length,1);
assert.equal((await post("/api/auth/reset-password",{token,password:"short"})).status,400);
assert.equal((await post("/api/auth/reset-password",{token:"0".repeat(64),password:next})).status,400);
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL});
try{
  await pool.query("UPDATE password_resets SET expires_at=now()-interval '1 minute' WHERE user_id=(SELECT id FROM establishment_users WHERE email=$1)",[email]);
  assert.equal((await post("/api/auth/reset-password",{token,password:next})).status,400);
  await pool.query("UPDATE password_resets SET expires_at=now()+interval '30 minutes' WHERE user_id=(SELECT id FROM establishment_users WHERE email=$1)",[email]);
  const race=await Promise.all([post("/api/auth/reset-password",{token,password:next}),post("/api/auth/reset-password",{token,password:next})]);
  assert.deepEqual(race.map(r=>r.status).sort(),[200,400]);
  assert.equal((await fetch(base+"/api/auth/me",{headers:{cookie}})).status,401);
  assert.equal((await post("/api/auth/login",{email,password:old})).status,401);
  assert.equal((await post("/api/auth/login",{email,password:next})).status,200);
}finally{await pool.end();}
console.log("password reset QA passed");
