---
name: airealty-law
description: 이 PC의 AIRealty LawMCP로 대한민국 법령의 현행·기준일별 조문과 판례 원문을 조회한다. 부동산·건축·세금·투자·채권추심 쟁점이나 법령명·사건번호를 근거로 공식 출처를 확인할 때 사용한다.
---

# AIRealty Law

노동법 질문은 `node scripts/law.mjs labor qa "근로기준법 제60조"`, 연차 판례 검색은 `labor cases "연차유급휴가"`, 판례 전문은 `labor case "2021다227100"`를 사용한다. `labor consult "연차 상담"`의 missing 항목을 질문한 뒤 확인한 사실을 `--facts` JSON으로 함께 전달한다. 저장된 조문·판례는 자료 기준일, 시행일, 사건번호, 법원과 링크를 붙여 답한다. `metadata_only` 판례는 본문 미확인으로 표시하고 판단 근거로 인용하지 않는다. 법령해석례는 `labor interpretations "검색어"`로 검색하고 `labor interpretation "ID"`로 원문을 확인한다. 웹 화면은 `labor serve`로 실행한다.

이 스킬 폴더의 `scripts/law.mjs`를 Node.js로 실행한다. 현재 작업 폴더가 다르면 스킬에서 제공된 절대 경로를 사용한다. 실행기는 이 PC의 LawMCP 소스를 불러와 법제처 HTTPS API에 직접 연결한다. 기존 로컬 인증값 `openlaw_API_KEY`를 사용한다.

| 필요한 자료 | 스킬 폴더에서 실행할 명령 |
|---|---|
| 오늘 시행 중인 조문 | `node scripts/law.mjs article "건축법" "제19조"` |
| 계약일에 시행 중인 조문 | `node scripts/law.mjs article "건축법" "제19조" "2024-03-01"` |
| 판결 본문에서 쟁점 검색 | `node scripts/law.mjs cases "건축법 제19조"` |
| 판례 전문과 참조조문 | `node scripts/law.mjs case <검색 결과의 판례 ID>` |

조문은 기준일, 선택된 법령 판의 시행일, 조 번호·제목, 공식 링크와 함께 제시한다. 현행 조회는 날짜를 생략하고, 특정 시점의 조회에는 해당 날짜를 전달한다. 응답이 `ok: false`이면 오류를, `meta.cache: stale`이면 만료된 자료라는 점을 표시한다.

관련 판례는 검색 결과에서 후보를 고르고 전문을 열어 요청한 조문을 인용했는지, 같은 쟁점을 다루는지 확인한다. 검색어로 결과가 부족하면 조문 제목이나 쟁점으로 다시 찾는다. 구법을 해석한 판결은 당시 조문과 현재 조문을 구분하고, 법원·선고일·사건번호·공식 판례 링크를 제시한다. `page.hasMore`이면 필요한 부분까지 `next`의 인자로 이어 받는다.

판례 링크는 조회 결과의 숫자 ID를 국가법령정보센터 판례 상세 주소 `https://www.law.go.kr/LSW/precInfoP.do?precSeq=<ID>`에 넣어 제시할 수 있다.

기존 LawMCP의 다른 기능은 `node scripts/law.mjs list`로 찾고 `describe 도구명`으로 입력 형식을 확인한다. `call 도구명`에는 UTF-8 JSON 객체를 표준입력으로 보낸다. 예를 들어 사건번호를 이미 알면 `source_get`에 `source`를 `precedent`로, `caseNo`를 해당 사건번호로 지정한다.
