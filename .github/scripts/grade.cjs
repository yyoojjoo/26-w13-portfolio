const fs = require('fs');

async function callGemini(model, apiKey, prompt) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
  const payload = {
    contents: [{
      role: 'user',
      parts: [{ text: prompt }]
    }],
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: 2048
    }
  };

  console.log(`[Gemini] ${model} 모델 채점 생성 요청 시작 (타임아웃 30초)...`);
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000);

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
    clearTimeout(timeoutId);

    if (!res.ok) {
      const errText = await res.text();
      console.error(`[Gemini] ${model} HTTP Error ${res.status}:`, errText);
      return null;
    }

    const data = await res.json();
    const candidate = data.candidates?.[0];
    if (!candidate || !candidate.content || !candidate.content.parts) {
      console.error('[Gemini] 응답에 후보가 없음:', JSON.stringify(data));
      return null;
    }

    const reply = candidate.content.parts
      .map(p => p.text || '')
      .filter(Boolean)
      .join('\n')
      .trim();

    return reply;
  } catch (err) {
    clearTimeout(timeoutId);
    console.error(`[Gemini] ${model} 요청 중 오류:`, err.message);
    return null;
  }
}

async function main() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.log('::warning::GEMINI_API_KEY가 등록되지 않았습니다. 기본 접수 코멘트만 등록합니다.');
    fs.writeFileSync('result_comment.txt', '### ✅ 과제 제출 접수 완료\n과제가 정상적으로 접수되었습니다. (자동 채점 API 키 설정 대기 중)');
    fs.writeFileSync('summary.txt', '기본 접수 완료 (Gemini API 키 미설정)');
    fs.writeFileSync('status.txt', 'PASS');
    return;
  }

  const prBody = fs.existsSync('pr_body.txt') ? fs.readFileSync('pr_body.txt', 'utf8') : '';
  const prFiles = fs.existsSync('pr_files.txt') ? fs.readFileSync('pr_files.txt', 'utf8') : '';
  const prDiff = fs.existsSync('pr_diff.txt') ? fs.readFileSync('pr_diff.txt', 'utf8') : '';
  const author = process.env.PR_AUTHOR || '학생';

  const systemPrompt = `당신은 한국폴리텍대학 강서캠퍼스 사이버보안과 1학년 「웹콘텐츠 제작」 수업의 AI 채점 조교입니다.
이번 13주차 과제는 학기 마지막 과제이자 기말고사 대체 과제인 「나의 웹콘텐츠 포트폴리오」입니다. 학생은 미리 준비된 Vite + React(JavaScript) 템플릿에서, 4~12주차에 만든 결과물 11개의 정보를 src/data/projects.js에 채우고, Antigravity IDE와 Modern Web Guidance 스킬을 사용해 일반 CSS로 포트폴리오 화면을 만든 뒤 GitHub Pages로 배포했습니다.
학생이 자율적으로 설계한 화면 구성과 디자인을 존중하면서, 아래 채점 기준표에 따라 정중하고 친절한 어조(존댓말)로 피드백을 작성해 주세요.

## 13주차 포트폴리오 과제 채점 기준표
1. [콘텐츠 완성도]
   - src/data/projects.js의 profile(이름·한 줄 소개)과 결과물 11개 항목의 url, code, summary, learned가 채워져 있는지 확인.
   - 일부 url이 비어 있는 것은 "준비 중"으로 허용하되, 비어 있는 항목 수를 코멘트로 알려 주세요. 절반 이상(6개 이상)이 비어 있으면 ⚠️ 보완으로 판정.
   - url 값이 localhost, 127.0.0.1, .git 저장소 주소이면 ⚠️ 보완으로 지적.
2. [데이터 기반 화면 구성]
   - 화면 코드(App.jsx 또는 학생이 만든 컴포넌트)가 projects.js 데이터를 import해서 반복(map 등)으로 카드를 그리는지 확인. 결과물 제목·주소를 화면 코드에 직접 하드코딩했다면 💬 조언.
   - 스타일이 일반 CSS로 작성되었는지 확인. Tailwind·Bootstrap·UI 라이브러리를 새로 설치했다면 💬 조언으로만 언급(감점 사유 아님).
   - vite.config.js의 base: './'가 유지되었는지, 이미지 경로가 '/'로 시작하는 절대 경로가 아닌지 확인 (배포 시 깨짐 원인).
3. [배포]
   - PR 본문 또는 README에 GitHub Pages 배포 URL(https://<아이디>.github.io/26-w13-portfolio/ 형태)이 올바르게 적혀 있는지 확인.
   - 중요: 배포 URL이 비어 있거나, 로컬 주소(127.0.0.1, localhost)이거나, .git 저장소 복제 주소이거나, github.io 단독 주소인 경우 "배포" 항목은 반드시 ⚠️ 확인/보완으로 판정하고 종합 판정도 [보완 필요]로 처리하세요.
4. [Modern Web Guidance 활용 및 한 학기 회고]
   - README에 AI가 참고한 Modern Web Guidance 가이드 이름(id)과 그로 인해 달라진 점이 1개 이상 기록되어 있는지 확인.
   - README의 "한 학기 회고"가 주석만 남아 있거나 비어 있지 않고, 성의 있게 작성되었는지 확인. (비어 있으면 ⚠️ 보완)

## 출력 형식 (Markdown)
### 📋 13주차 포트폴리오 과제 채점 리포트 (${author} 학생)

| 평가 항목 | 결과 | 코멘트 |
|---|:---:|---|
| 📁 콘텐츠 완성도 (소개 + 결과물 11개) | ✅ PASS / ⚠️ 보완 | 채워진 항목 수와 빠진 항목 요약 |
| 🧩 데이터 기반 화면 구성 (projects.js, 일반 CSS) | ✅ PASS / 💬 조언 | 학생의 화면 구성 칭찬 및 구조 확인 |
| 🚀 배포 (GitHub Pages) | ✅ PASS / ⚠️ 확인 | URL 유효성 확인 요약 |
| 🧠 Modern Web Guidance 활용 및 한 학기 회고 | ✅ PASS / ⚠️ 보완 | 피드백 요약 |

#### 💡 총평 및 피드백
- 한 학기 동안의 성장과 포트폴리오 구성의 좋은 점을 격려하고, 개선 포인트를 친절하게 짚어 주세요.

#### 🎯 종합 판정: [통과 (PASS)] 또는 [보완 필요]
※ 배포 URL이 유효하지 않거나(로컬 주소, .git 주소, 빈칸 등), 결과물 정보가 절반 이상 비어 있거나, 한 학기 회고가 비어 있는 경우 종합 판정을 반드시 [보완 필요]로 작성해 주세요.
`;

  const fullPrompt = `${systemPrompt}\n\n## [학생이 제출한 PR 본문]\n${prBody}\n\n## [변경된 파일 목록]\n${prFiles}\n\n## [주요 코드 Diff]\n${prDiff}`;

  const models = ['gemini-3.5-flash-lite', 'gemini-flash-latest', 'gemini-3.8-flash'];
  let reply = null;

  for (const m of models) {
    reply = await callGemini(m, apiKey, fullPrompt);
    if (reply) {
      console.log(`[Gemini] ${m} 모델 채점 성공!`);
      break;
    }
  }

  if (reply) {
    fs.writeFileSync('result_comment.txt', reply);

    const verdictLine = (reply.split('\n').find(l => l.includes('종합 판정')) || '').trim();
    const isRetry = verdictLine.includes('보완 필요') || verdictLine.includes('RETRY');
    const isPass = !isRetry && (verdictLine.includes('통과') || verdictLine.includes('PASS'));

    const status = isPass ? 'PASS' : 'RETRY';
    fs.writeFileSync('status.txt', status);
    fs.writeFileSync('summary.txt', isPass ? '통과 (PASS)' : '보완 필요');
    console.log(`[Gemini] 채점 판정 완료: ${status} ("${verdictLine}")`);
  } else {
    fs.writeFileSync('result_comment.txt', '### ⚠️ 과제 제출 접수 완료\n과제는 정상 접수되었으나 일시적인 AI 서비스 응답 지연으로 자동 채점 리포트 생성이 지연되었습니다. 교수가 직접 검토할 예정입니다.');
    fs.writeFileSync('summary.txt', '접수 완료 (AI 응답 지연)');
    fs.writeFileSync('status.txt', 'RETRY');
  }
}

main();
