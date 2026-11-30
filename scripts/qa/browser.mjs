import assert from "node:assert/strict";
import {chromium,webkit,devices} from "playwright";
import {mkdir} from "node:fs/promises";
const base=process.env.E2E_BASE_URL;
assert.equal(base,"http://localhost:3000");
await mkdir("qa-results",{recursive:true});
let failures=0;
for(const [name,engine,options] of [["desktop",chromium,{viewport:{width:1440,height:900}}],["iphone",webkit,devices["iPhone 13"]]]){
 const browser=await engine.launch({headless:true});
 const context=await browser.newContext(options);
 const page=await context.newPage();
 const errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 try{
  for(const [route,label] of [["/","home"],["/entrar","login"],["/demo","demo"]]){
   const res=await page.goto(base+route,{waitUntil:"domcontentloaded"});
   assert.ok(res?.ok(),route+" status "+res?.status());
   await page.locator("body").waitFor({state:"visible"});
   await page.waitForFunction(()=>document.body.innerText.trim().length>30,{},{timeout:15000});
   assert.ok((await page.locator("body").innerText()).trim().length>30,route+" empty");
   await page.screenshot({path:"qa-results/"+name+"-"+label+".png"});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+8),route+" horizontal overflow");
   console.log("PASS",name,route);
  }
  await page.goto(base+"/painel");
  await page.waitForURL("**/entrar",{timeout:20000});
  assert.deepEqual(errors,[]);
  console.log("PASS",name,"protected panel");
 }catch(e){failures++;console.error("FAIL",name,e.message);await page.screenshot({path:"qa-results/"+name+"-failure.png"}).catch(()=>{})}
 finally{await browser.close()}
}
process.exitCode=failures?1:0;
