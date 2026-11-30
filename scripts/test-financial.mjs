import assert from "node:assert/strict";
import { amountToCharge, paymentText } from "../lib/payment.ts";
import { estimateMonthly } from "../app/pricing.ts";
import { matchesPix } from "../lib/pix-identity.ts";
const checks = [
 ["Already paid never charges at the door",()=>assert.equal(amountToCharge({total_amount:80,delivery_fee:5,payment_method:"pago"}),0)],
 ["Price minus cashback plus delivery",()=>assert.equal(amountToCharge({total_amount:80,cashback_used:8,delivery_fee:5}),77)],
 ["Cashback cannot create a negative charge",()=>assert.equal(amountToCharge({total_amount:10,cashback_used:20,delivery_fee:3}),3)],
 ["Missing price remains unknown",()=>assert.equal(amountToCharge({total_amount:null}),null)],
 ["Delivery fee alone is supported",()=>assert.equal(amountToCharge({total_amount:null,delivery_fee:5}),5)],
 ["Cent rounding",()=>assert.equal(amountToCharge({total_amount:0.1,delivery_fee:0.2}),0.3)],
 ["Cash change uses final price",()=>assert.match(paymentText({payment_method:"dinheiro",total_amount:80,cashback_used:8,delivery_fee:5,change_for:100}),/23,00/)],
 ["Card and PIX do not mention change",()=>{for(const payment_method of ["pix","cartao","pago"])assert.doesNotMatch(paymentText({payment_method,total_amount:80,change_for:100}),/troco/i)}],
 ["Base plan and extras",()=>{assert.equal(estimateMonthly(5,false),199);assert.equal(estimateMonthly(7,true),348.9);assert.equal(estimateMonthly(0,false),199);assert.equal(estimateMonthly(505,true),25248.9)}]
];
const invoice={id:"11111111-1111-4111-8111-111111111111",amount:"348.90",provider_id:"1001"};
const sample={id:"1001",external_reference:"pitou_pix:"+invoice.id,payment_method_id:"pix",currency_id:"BRL",transaction_amount:348.9};
checks.push(["Matching invoice identity",()=>assert.equal(matchesPix(invoice,sample),true)]);
for(const [name,change] of Object.entries({reference:{external_reference:"unrelated"},provider:{id:"1002"},method:{payment_method_id:"card"},currency:{currency_id:"USD"},amount:{transaction_amount:348.89},missingAmount:{transaction_amount:undefined},invalidId:{id:"invalid"}})){
 checks.push(["Reject mismatched "+name,()=>assert.equal(matchesPix(invoice,{...sample,...change}),false)]);
}
let failures=0;
for(const [name,fn] of checks){try{fn();console.log("PASS",name)}catch(e){failures++;console.error("FAIL",name,e.message)}}
console.log(checks.length-failures,"passed,",failures,"failed");
process.exitCode=failures?1:0;
