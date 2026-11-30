import https from "node:https";
import http from "node:http";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
assert.equal(process.env.E2E_BASE_URL,"http://localhost:3000");
https.createServer({key:readFileSync("/tmp/pitou-qa-tls/key.pem"),cert:readFileSync("/tmp/pitou-qa-tls/cert.pem")},(req,res)=>{
 const upstream=http.request({hostname:"127.0.0.1",port:3000,path:req.url,method:req.method,headers:{...req.headers,host:"localhost:3443","x-forwarded-host":"localhost:3443","x-forwarded-proto":"https","x-forwarded-port":"3443"}},reply=>{
  res.writeHead(reply.statusCode,reply.headers);reply.pipe(res);
 });
 upstream.on("error",()=>{if(!res.headersSent)res.writeHead(502);res.end("Local QA upstream unavailable");});
 req.pipe(upstream);
}).listen(3443,"127.0.0.1",()=>console.log("Local HTTPS QA ready"));
