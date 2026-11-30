import http from "node:http";
import {readFile} from "node:fs/promises";
import {runLabor} from "./labor.js";
export function serve(port=0){
  if(!Number.isInteger(port)||port<0||port>65535) throw Error("올바른 포트 번호가 필요합니다.");
  const server=http.createServer(async(req,res)=>{
    const authority="127.0.0.1:"+server.address().port;
    res.setHeader("Cache-Control","no-store");
    res.setHeader("X-Content-Type-Options","nosniff");
    res.setHeader("Content-Security-Policy","default-src 'self'; script-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    function send(status,body,type="application/json; charset=utf-8"){res.writeHead(status,{"Content-Type":type});res.end(body);}
    if(req.headers.host!==authority || (req.headers.origin && req.headers.origin!=="http://"+authority)) return send(403,"{}");
    try{
      if(req.method==="GET" && ["/","/client.js"].includes(req.url)){
        const js=req.url==="/client.js";return send(200,await readFile(new URL(js?"./labor-client.js":"./labor.html",import.meta.url)),js?"text/javascript; charset=utf-8":"text/html; charset=utf-8");
      }
      if(req.method!=="POST" || req.url!=="/query") return send(404,"{}");
      if(req.headers["content-type"]?.split(";")[0]!=="application/json") return send(415,"{}");
      let bytes=0;const chunks=[];
      for await(const chunk of req){bytes+=chunk.length;if(bytes>16384) return send(413,"{}");chunks.push(chunk);}
      const {synthesis=false,...input}=JSON.parse(Buffer.concat(chunks).toString());
      if(typeof synthesis!=="boolean") return send(400,"{}");
      const result=await runLabor(input,synthesis);send(result.ok?200:400,JSON.stringify(result));
    }catch{send(400,JSON.stringify({error:{message:"입력 또는 조회 상태를 확인하세요."}}));}
  });
  server.requestTimeout=30000;
  server.listen(port,"127.0.0.1",()=>console.log("http://127.0.0.1:"+server.address().port+"/"));
  return server;
}