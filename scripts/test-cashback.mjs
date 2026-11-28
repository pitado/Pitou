import assert from "node:assert/strict";
import { customerPhone, parseMoney } from "../lib/cashback.ts";
for (const phone of ["44987654321","+55 (44) 98765-4321","55 44 98765-4321"]) assert.equal(customerPhone(phone),"44987654321");
for (const phone of ["123","144987654321","abc44987654321","55123456789x"]) assert.equal(customerPhone(phone),null);
for (const value of ["12,50","12.50",12.5]) assert.equal(parseMoney(value),12.5);
assert.equal(parseMoney("1.234,56"),1234.56);
assert.equal(parseMoney("1.234"),1234);
for (const value of ["-1","1e3","1,2,3","",null]) assert.equal(parseMoney(value),null);
console.log("Cashback: normalização de telefone e valores aprovada");
