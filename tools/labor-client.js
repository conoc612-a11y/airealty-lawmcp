const $=id=>document.getElementById(id);
const mode=$("mode"), result=$("result");
mode.onchange=()=>{$("facts").hidden=mode.value!=="consult";$("query").placeholder=mode.value==="interpretation"?"해석례 ID":mode.value==="case"?"사건번호 또는 판례 ID":"질문 또는 검색어";};
function add(parent,tag,value){const n=document.createElement(tag);n.textContent=value;parent.append(n);return n;}
function link(parent,url){if(!url || !/^https:\/\/(?:www\.)?law\.go\.kr\//.test(url))return;const a=add(parent,"a","국가법령정보센터에서 보기");a.href=url;a.target="_blank";a.rel="noopener noreferrer";}
function show(r){
  result.replaceChildren();if(!r.ok){add(result,"p",r.error?.message||"조회 실패");return;}
  if(r.provenance)add(result,"p","자료 기준일 "+r.provenance.asOf+" · 법령 시행일 "+r.provenance.effectiveDate+" · 수집 "+r.provenance.retrievedAt);
  for(const d of r.items){
    if(d.answer)add(result,"p",d.answer);
    for(const s of d.modelAnswer||[]){const p=add(result,"p","["+s.referenceId+"] "+s.citation+" · "+s.quote+" ");link(p,s.link);}
    for(const a of d.articles||[]){const el=add(result,"details","");add(el,"summary",a.law+" "+a.label+" "+a.title);add(el,"p",a.text);link(el,a.link);}
    const rows=d.cases || (d.id?[d]:[]);
    for(const c of rows){const el=add(result,"article","");add(el,"h2",c.title||c.id);add(el,"p",[c.court||c.agency,c.date,c.caseNo,c.id&&"ID "+c.id].filter(Boolean).join(" · "));
      if(c.availability)add(el,"p",({full_text_verified:"전문 확인 · 발췌 표시",sections_only:"일부 본문 확인",metadata_only:"서지 정보만 확인"})[c.availability]);
      if(c.excerpt)add(el,"p",c.excerpt);for(const [k,t] of Object.entries(c.sections||{})){add(el,"h3",k);add(el,"p",t);}link(el,c.link);}
  }
  for(const msg of r.warnings||[])add(result,"p",msg);
}
$("form").onsubmit=async event=>{
  event.preventDefault();const facts={};
  if(mode.value==="consult")for(const el of document.querySelectorAll("[data-key]")){if(el.value!=="")facts[el.dataset.key]=el.type==="number"?Number(el.value):el.tagName==="SELECT"?el.value==="yes":el.value;}
  result.textContent="조회 중…";const btn=event.target.querySelector("button");btn.disabled=true;
  try{const r=await fetch("/query",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({mode:mode.value,query:$("query").value,facts,synthesis:$("model").checked})});show(await r.json());}catch{result.textContent="서버 연결을 확인하세요.";}finally{btn.disabled=false;}
};