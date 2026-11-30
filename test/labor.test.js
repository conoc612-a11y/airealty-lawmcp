import test from "node:test";
import assert from "node:assert/strict";
import {once} from "node:events";
import {offlineLabor,cachedCase} from "../src/tools/labor-offline.js";
import {runLabor} from "../tools/labor.js";
import {serve} from "../tools/labor-web.js";
import {callTool} from "../src/registry.js";
const query=(mode,q,facts)=>offlineLabor({mode,query:q,facts}).items[0];
const facts={months:24,attendance:95,leave:"없음",workers:8,hours:40};
test("공식 조문, 검색 불일치와 다른 법령",()=>{
  assert.equal(query("qa","근로기준법 제60조").articles[0].article,60);
  assert.equal(query("qa","사용 촉진").articles[0].article,61);
  for(const q of ["업무상 부상 질병","통상임금","임금 지급"]) assert.ok(query("qa",q).articles.length,q);
  assert.ok(query("cases","근로 연차수당").cases.length);
  for(const q of ["상법 제60조","민법 제60조","근로기준법 제999조","내일 비 올까?"])assert.equal(query("qa",q).status,"no_evidence");
});
test("연차 상담 보충과 재직·출근·휴직 경계",()=>{
  assert.equal(query("consult","연차").missing.length,5);
  assert.equal(query("consult","3년 차 연차").facts.months,undefined);
  assert.match(query("consult","연차",facts).answer,/15일/);
  assert.match(query("consult","연차",{...facts,months:12,employedAfterYear:false}).answer,/발생하지 않/);
  assert.match(query("consult","연차",{...facts,hours:14}).answer,/적용되지 않/);
  assert.doesNotMatch(query("consult","연차",{...facts,leave:"휴직 3개월"}).answer,/15일/);
  assert.equal(query("consult","연차",{...facts,months:1,fullMonths:12}).status,"needs_facts");
});
test("판례의 오프라인 전문과 메타데이터 구분",async()=>{
  const list=query("cases","연차유급휴가").cases;
  assert.ok(list.some(c=>c.caseNo==="2021다227100"));
  assert.ok(!list.some(c=>c.id==="343983"));
  assert.ok((await cachedCase("2021다227100")).items[0].sections["판례내용"].length>100);
  const meta=(await cachedCase("343983")).items[0];
  assert.equal(meta.availability,"metadata_only");assert.ok(!meta.sections);assert.ok(meta.date && meta.court);
});
test("MCP 카탈로그로 노동법 조문 조회",async()=>{
  const r=await callTool("toolbox",{action:"call",name:"labor_assist",args:{mode:"qa",query:"근로기준법 제18조"}});
  assert.equal(JSON.parse(r.content[0].text).items[0].articles[0].article,18);
});
test("모델 문장별 인용 검사 및 폴백",async t=>{
  const old=process.env.OPENAI_API_KEY;process.env.OPENAI_API_KEY="test-key";
  t.after(()=>{if(old===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=old;});
  let valid=true;t.mock.method(globalThis,"fetch",async(_,opts)=>{
    const body=JSON.parse(opts.body);const {evidence}=JSON.parse(body.messages[1].content);
    return Response.json({choices:[{message:{content:JSON.stringify({sentences:[{text:"연차 유급휴가에 관한 조문입니다.",index:valid?0:999,quote:evidence[0].text}]})}}]});
  });
  const input={mode:"qa",query:"제60조"};
  assert.equal((await runLabor(input,true)).items[0].modelAnswer[0].referenceId,1);
  valid=false;const fallback=await runLabor(input,true);
  assert.equal(fallback.items[0].modelAnswer,undefined);assert.match(fallback.items[0].answer,/제60조/);
});
test("로컬 웹 조회와 출처 확인",async t=>{
  const s=serve();await once(s,"listening");t.after(()=>new Promise(done=>s.close(done)));
  const base="http://127.0.0.1:"+s.address().port;
  assert.match(await (await fetch(base)).text(),/연차 상담/);
  const res=await fetch(base+"/query",{method:"POST",headers:{"Content-Type":"application/json",Origin:base},body:JSON.stringify({mode:"qa",query:"제60조"})});
  assert.equal((await res.json()).items[0].articles[0].article,60);
  assert.equal((await fetch(base+"/query",{method:"POST",headers:{Origin:"https://example.com"}})).status,403);
});