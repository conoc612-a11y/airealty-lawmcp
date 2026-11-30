import { writeFile, rename } from "node:fs/promises";
import { randomUUID } from "node:crypto";
process.env.LAWMCP_DRF_BASE = "https://www.law.go.kr/DRF/";
const {default:article}=await import("../src/tools/article_get.js");
const {default:search}=await import("../src/tools/source_search.js");
const {search:rawSearch}=await import("../src/upstream.js");
const {default:source,precedentIdByCaseNo}=await import("../src/tools/source_get.js");
const {SOURCES}=await import("../src/sources.js");
async function required(tool, args) {
  const r = await tool.invoke(args);
  if (!r.ok || r.meta.cache === "stale") throw Error(r.error?.message || "만료된 자료입니다.");
  return r;
}

const law = await required(article, {lawId:"001872",articles:[2,11,18,36,60,61,62].map(n=>"제"+n+"조"),format:"text"});
const retrievedAt = new Date().toISOString();
const queries = ["연차유급휴가", "연차휴가"];
const records = new Map();
for (const query of queries) {
  const r = await required(search, {source:"precedent",query,field:"body",size:12});
  for (const row of r.items) if (!records.has(row.id)) records.set(row.id, row);
}
const unavailableCases=[];
for (const caseNo of ["2021다227100","2022다245419","2021도11886","2020나18522","2009구합807","67다2422","2023구합85130"]) {
  let hit;
  try { hit = await precedentIdByCaseNo(caseNo); }
  catch (error) {
    if(error.code !== "SOURCE_NOT_FOUND") throw error;
    const listed=await rawSearch("prec",{nb:caseNo,display:100},{rowKeys:["prec"]});
    if(listed.stale) throw Error("만료된 판례 목록");
    const row=listed.rows.find(x=>String(x["사건번호"]).replace(/[-\s]/g,"").match(/\d{2,4}[가-힣]+\d+$/)?.[0]===caseNo);
    if(row) {
      const item=SOURCES.precedent.row(row);
      records.set(item.id,{...item,caseNo,court:item.court || row["사건번호"].split("-")[0],officialCaseNo:row["사건번호"]});
    } else unavailableCases.push({caseNo,status:"no_official_match"});
    continue;
  }
  if (hit.stale) throw Error("만료된 사건번호 검색 결과");
  records.set(hit.id,SOURCES.precedent.row(hit.row));
}
const cases = [];
const documents = {};
for (const row of records.values()) {
  const r = await source.invoke({source:"precedent",id:row.id,mode:"full"});
  if(!r.ok && r.error?.code!=="SOURCE_NOT_FOUND") throw Error(row.id+" "+r.error?.code);
  if(r.meta.cache==="stale") throw Error("만료된 본문 "+row.id);
  const sections = {...r.items?.[0]?.sections};
  for(let page=r; page.page?.hasMore; ) {
    page=await required(source,{source:"precedent",id:row.id,mode:"full",part:page.page.no+1});
    Object.assign(sections,page.items[0].sections);
  }
  if(Object.keys(sections).length) documents[row.id]={...r.items[0],sections};
  const body = Object.keys(sections).some(k=>k.startsWith("판례내용"));
  const context = Object.entries(sections).filter(([k])=>/판결요지|판시사항|판례내용/.test(k)).flatMap(([,t])=>t.split(/\n+|(?<=다\.)\s+/)).find(s=>/연차.{0,7}휴가/.test(s));
  cases.push({...row, availability:body ? "full_text_verified" : Object.keys(sections).length ? "sections_only" : "metadata_only", excerpt:context?.slice(0,850) || "", ...(r.error ? {bodyError:r.error.code}: {})});
}
if (!cases.length) throw Error("판례 검색 결과 없음");
const data = {provider:"법제처 국가법령정보센터",retrievedAt,asOf:law.meta.asOf,law:law.law,articles:law.items,cases,queries,unavailableCases};
const file = new URL("../src/tools/labor-snapshot.json",import.meta.url);
const temp = new URL(file.href+"."+randomUUID()+".tmp");
await writeFile(temp, JSON.stringify(data,null,2)+"\n");
const bodies=new URL("../src/tools/labor-documents.json",import.meta.url);
const bodyTemp=new URL(bodies.href+"."+randomUUID()+".tmp");
await writeFile(bodyTemp,JSON.stringify({retrievedAt,documents})+"\n");
await rename(bodyTemp,bodies);
await rename(temp,file);
console.log(JSON.stringify({retrievedAt,articles:law.items.length,cases:cases.length,availability:cases.reduce((a,c)=>(a[c.availability]=(a[c.availability]||0)+1,a),{})}));