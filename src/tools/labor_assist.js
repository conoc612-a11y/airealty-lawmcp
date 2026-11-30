import { offlineLabor, cachedCase } from "./labor-offline.js";
import { defineTool, ok, z } from "../tool.js";
import sourceSearch from "./source_search.js";
import sourceGet from "./source_get.js";

const factsSchema = z.object({
  months:z.number().nonnegative().max(1200).optional(), attendance:z.number().min(0).max(100).optional(),
  leave:z.string().min(1).max(300).optional(), workers:z.number().int().nonnegative().optional(),
  hours:z.number().nonnegative().max(168).optional(), fullMonths:z.number().int().min(0).max(12).optional(),
  employedAfterYear:z.boolean().optional(),
}).strict();
export default defineTool({
  name:"labor_assist",description:"근로기준법 조문과 판례를 근거로 질문에 답하고 연차 상담에 필요한 사실을 확인합니다.",
  catalog:{summary:"노동법 조문·판례·해석례 조회 및 연차 상담",tags:["노동","연차","근로기준법","상담"],example:{mode:"qa",query:"근로기준법 제60조"}},
  schema:{mode:z.enum(["qa","cases","consult","interpretations","interpretation","case"]),query:z.string().min(1).max(2000),facts:factsSchema.optional()},
  async handler({mode,query,facts}) {
    if(mode==="case") {const cached=await cachedCase(query); if(cached)return cached;}
    if (mode==="interpretations") return sourceSearch.invoke({source:"interpretation",query,field:"body",size:10});
    if (mode==="interpretation" || mode==="case") {
      const identifier=/^\d+$/.test(query)?{id:query}:{caseNo:query};
      const args={source:mode==="case"?"precedent":"interpretation",...identifier,mode:"full"};
      const result=await sourceGet.invoke(args);
      if(!result.ok || !result.page?.hasMore)return result;
      for(let page=result;page.page.hasMore;){
        page=await sourceGet.invoke({...args,part:page.page.no+1});
        if(!page.ok)return page;
        Object.assign(result.items[0].sections,page.items[0].sections);
        result.warnings.push(...page.warnings);
      }
      result.page={no:1,size:1,hasMore:false};
      result.next=result.next.filter(n=>n.tool!=="source_get");
      return result;
    }
    return offlineLabor({mode,query,facts});
  },
});
