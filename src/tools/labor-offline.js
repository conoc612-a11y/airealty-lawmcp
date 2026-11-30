import snapshot from "./labor-snapshot.json" with { type: "json" };
const topics = [
  [61,/사용\s*촉진|촉진\s*절차/], [62,/유급휴가.{0,5}대체|연차.{0,6}대체|대체.{0,4}휴가/],
  [36,/금품\s*청산|퇴직.{0,8}(지급|임금|정산)|14일/], [18,/단시간|초단시간|소정근로시간|주\s*15\s*시간/],
  [11,/상시.{0,4}(근로자|인원)|5\s*(인|명)\s*미만|적용\s*범위/],
  [2,/평균\s*임금|근로자.{0,4}(정의|뜻)|근로계약.{0,4}(정의|뜻)|정의/], [60,/연차|연간\s*유급\s*휴가/],
];
const questions = {
  months:"입사일부터 몇 년 몇 개월 근무하셨나요?", attendance:"해당 1년의 소정근로일 출근율은 몇 %인가요? 1년 미만이면 월별 개근 여부를 알려주세요.",
  leave:"업무상 재해, 출산휴가, 육아휴직, 근로시간 단축 등 출근으로 보는 기간이 있었나요?",
  workers:"사업장의 상시근로자 수는 몇 명인가요?", hours:"4주 평균 1주 소정근로시간은 몇 시간인가요?",
  fullMonths:"대상 기간에 개근한 달은 몇 개월인가요?", employedAfterYear:"1년의 근로를 마친 다음 날에도 근로관계가 계속되었나요?",
};
function inferFacts(query, specified) {
  const f = {};
  const years = query.match(/(\d+)\s*년\s*(?:차|간|근무|째|동안|재직|(\d+)\s*개월)/);
  const months = query.match(/(\d+)\s*개월\s*(?:간|근무|재직|째|동안)/);
  if (years && !/년\s*차/.test(years[0])) f.months = Number(years[1])*12+Number(years[2]||0);
  else if (months) f.months=Number(months[1]);
  const bindings = {attendance:/출근(?:율|률)?\s*(\d+(?:\.\d+)?)\s*%/, workers:/(?:상시(?:근로자)?\s*)?(\d+)\s*(?:명|인)\s*(?!미만|이상|이하|초과)(?:사업장|근무|회사|규모|[,\s.]|$)/, hours:/주\s*(?:당|평균)?\s*(\d+(?:\.\d+)?)\s*시간/, fullMonths:/(\d+)\s*개월\s*개근/};
  for (const [key,re] of Object.entries(bindings)) { const m=query.match(re); if(m) f[key]=Number(m[1]); }
  if (/(?:휴가|휴직|휴업|결근)(?:는|은|이|도)?\s*(?:없|없이)/.test(query)) f.leave="없음";
  return {...f,...specified};
}
const provenance = {provider:snapshot.provider,retrievedAt:snapshot.retrievedAt,asOf:snapshot.asOf,lawId:snapshot.law.lawId,version:snapshot.law.mst,effectiveDate:snapshot.law.effectiveDate};
function searchTerms(query){
  const stop=new Set(["관련","관한","근로기준법","근기법","조문","판례","규정","무엇","어떻게","대하여","있나요","알려줘","알려주세요","찾아줘","무엇인가요","궁금합니다","있습니다","주세요","가능한가요"]);
  const words=(query.match(/[가-힣A-Za-z0-9]{2,}/g)||[]).map(w=>w.replace(/(?:에서는|에서|으로|에\s*대한|에게|인가요|은|는|이|가|의|을|를|와|과|에)$/,""));
  return [...new Set(words.filter(w=>w.length>=2 && !stop.has(w)))];
}
function lexical(rows,query,fields){
  const terms=searchTerms(query);
  if(!terms.length)return [];
  return rows.map(row=>{
    const [title,body]=fields(row).map(x=>String(x||"").replace(/\s/g,""));
    let count=0,score=0;
    for(const term of terms){
      if(title.includes(term)){count++;score+=4;}
      else if(body.includes(term)){count++;score++;}
    }
    return {row,score:count>=Math.min(terms.length,Math.max(2,Math.ceil(terms.length*0.6)))?score:0};
  }).filter(x=>x.score).sort((a,b)=>b.score-a.score).map(x=>x.row);
}
function foreignLaw(query){
  const cleaned=query.replace(/근로\s*기준법|근기법/g,"");
  return /(?:^|\s|「)(?!방법)[가-힣]{1,30}법(?:률)?(?=\s|」|제\d|상|에|의|은|으로|$)|시행령|시행규칙/.test(cleaned);
}
function articlesFor(query) {
  const match = [...query.matchAll(/(?:제\s*)?(\d+)\s*조(?:\s*의\s*(\d+))?/g)];
  if(foreignLaw(query))return [];
  const numbers = match.length ? match.filter(m=>!m[2]).map(m=>Number(m[1])) : topics.filter(([,re])=>re.test(query)).map(([n])=>n);
  if(!match.length && !numbers.length) return lexical(snapshot.articles,query,a=>[a.title,a.text]).slice(0,3);
  return [...new Set(numbers)].map(n=>snapshot.articles.find(a=>a.article===n)).filter(Boolean);
}
function caseRows(query) {
  const compact = s=>s.replace(/\s/g,"");
  const q=compact(query);
  const exact=snapshot.cases.filter(c=>q.includes(c.caseNo));
  if(exact.length) return exact;
  if (!q) return [];
  const annual=/연차|연간유급휴가/.test(q);
  if(foreignLaw(query))return [];
  const rows=annual ? snapshot.cases.filter(c=>/연차.{0,8}(?:휴가|수당)|연간유급휴가/.test(compact(c.title+" "+c.excerpt))) : lexical(snapshot.cases,query,c=>[c.title,c.excerpt]);
  const preferred=["2021다227100","2022다245419"];
  return rows.sort((a,b)=> (preferred.includes(a.caseNo)?preferred.indexOf(a.caseNo):9) - (preferred.includes(b.caseNo)?preferred.indexOf(b.caseNo):9));
}
function evidence(a){return {law:snapshot.law.name,...a,...provenance};}
function consult(query,specified) {
  const f=inferFacts(query,specified);
  if(f.fullMonths!==undefined && f.months!==undefined && f.fullMonths>Math.min(Math.floor(f.months),12)) return {status:"needs_facts",facts:f,missing:["fullMonths"],questions:[questions.fullMonths],answer:"개근한 달 수가 근속기간을 초과합니다. 실제 개근한 개월 수를 확인하세요.",articles:[],cases:[]};
  const required=["months","leave","workers","hours"];
  if (f.months===undefined || f.months>=12) required.push("attendance");
  if (f.months<12 || f.attendance<80) required.push("fullMonths");
  if (f.months===12 && f.attendance>=80) required.push("employedAfterYear");
  const missing=required.filter(k=>f[k]===undefined);
  if(missing.length) return {status:"needs_facts",facts:f,missing,questions:missing.map(k=>questions[k]),answer:missing.map(k=>questions[k]).join("\n"),articles:[],cases:[]};
  const articles=[11,18,60].map(n=>evidence(snapshot.articles.find(a=>a.article===n)));
  const cases=caseRows("연차").slice(0,2);
  let answer;
  if (f.hours<15) answer="4주 평균 주 소정근로시간이 15시간 미만이면 근로기준법 제18조제3항에 따라 제60조가 적용되지 않습니다.";
  else if(f.workers<5) answer="상시 5명 미만 사업장은 근로기준법 제11조제2항에 따라 시행령 별표 1의 적용 조문을 확인해야 합니다. 근로계약·취업규칙의 별도 유급휴가 약정도 확인하세요.";
  else if(!/^(?:없음|없습니다|없어요|없다|해당\s*없음)$/.test(f.leave.trim())) answer="입력한 휴가·휴직 기간이 근로기준법 제60조제6항의 출근간주 대상인지에 따라 결과가 달라질 수 있습니다. 휴가 종류별 소정근로일, 출근일, 개근 월을 확인한 뒤 제1항·제2항을 적용하세요.";
  else if(f.months<12 || f.attendance<80) answer="근로기준법 제60조제2항은 1개월 개근 시 유급휴가 1일을 정합니다. 입력한 개근 "+f.fullMonths+"개월을 기준으로 하되, 근로관계 존속 시점과 이미 사용한 휴가를 확인해야 합니다.";
  else if(f.months===12 && !f.employedAfterYear) answer="정확히 1년 근무하고 계약이 종료되었다면 대법원 2021다227100에 따라 제60조제1항의 15일은 발생하지 않습니다. 제2항의 개근 월별 휴가는 별도로 확인하세요.";
  else { const years=Math.floor(f.months/12); const days=Math.min(25,15+Math.floor((years-1)/2));
    answer="입력한 출근율이 법정 출근간주 기간을 반영한 값이고 해당 연도를 마친 다음 날에도 재직했다면, 근로기준법 제60조제1항·제4항에 따른 해당 연도 기준은 "+days+"일입니다. 단시간근로자는 제18조에 따라 통상근로자와의 소정근로시간 비율을 확인해야 합니다."; }

  return {status:"answered",facts:f,answer,articles,cases};
}

export async function cachedCase(query) {
  const row=snapshot.cases.find(c=>c.id===query || c.caseNo===query || c.officialCaseNo===query);
  if(!row) return null;
  const {default:archive}=await import("./labor-documents.json", {with:{type:"json"}});
  const doc=archive.documents[row.id];
  const match=archive.retrievedAt===snapshot.retrievedAt;
  return {ok:true,total:1,returned:1,items:[{...row,...(match?doc:{}),...(!match?{availability:"metadata_only"}:{})}],warnings:!match?["본문 갱신 중입니다."]:[],notes:[],next:[],meta:{asOf:snapshot.asOf,source:snapshot.provider,cache:"hit"},provenance};
}
export function offlineLabor({mode,query,facts}) {
  const invalid=message=>({ok:false,error:{code:"INVALID_INPUT",message}});
  if(typeof query!=="string" || !query.trim() || query.length>2000) return invalid("질문은 1~2000자입니다.");
  if(facts!==undefined){
    if(!facts || typeof facts!=="object" || Array.isArray(facts)) return invalid("상담 사실의 형식을 확인하세요.");
    const limits={months:1200,attendance:100,hours:168,workers:10000000,fullMonths:12};
    for(const [key,value] of Object.entries(facts)){
      if(Object.hasOwn(limits,key) && typeof value==="number" && Number.isFinite(value) && value>=0 && value<=limits[key] && (!["workers","fullMonths"].includes(key)||Number.isInteger(value))) continue;
      if(key==="leave" && typeof value==="string" && value.trim() && value.length<=300) continue;
      if(key==="employedAfterYear" && typeof value==="boolean") continue;
      return invalid("상담 사실 확인: "+key);
    }
  }
    let result;
    if(mode==="consult") result=consult(query,facts||{});
    else if(mode==="cases"){const cases=caseRows(query);result={status:cases.length?"answered":"no_evidence",cases,answer:cases.length?"공식 검색 결과 및 확인한 본문 발췌입니다.":"저장된 판례에서 일치하는 자료를 찾지 못했습니다."};}
    else {
      const articles=articlesFor(query).map(evidence);
      const cases=articles.length || foreignLaw(query) || /\d+\s*조/.test(query) ? [] : caseRows(query).filter(c=>c.excerpt).slice(0,3);
      const answer=articles.length ? articles.map(a=>a.text).join("\n\n") : cases.length ? cases.map(c=>c.court+" "+c.caseNo+" · "+c.excerpt).join("\n\n") : "저장된 근로기준법 조문과 판례에서 이 질문에 답할 근거를 찾지 못했습니다.";
      result={status:articles.length || cases.length ? "answered":"no_evidence",articles,cases,answer};
    }
  return {ok:true,total:1,returned:1,items:[result],warnings:[],notes:[],next:[],meta:{asOf:snapshot.asOf,source:snapshot.provider,cache:"hit"},provenance};
}
