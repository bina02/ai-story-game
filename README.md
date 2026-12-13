# 没落の王国 — AI 선택지 스토리 게임 (1인 프로토타입)

AI(Claude)가 현재 상황을 보고 장면과 선택지 3개를 새로 만들고, 엔딩도 AI가 판단해 새로 쓰는 일본어 모바일 웹 게임입니다.
설계: [AI 선택지 스토리 게임 상세설계](https://claude.ai/artifact/ETUrKJBMsifBTcMyZYy8GX)

## 지금 들어 있는 것

- 스토리 글은 화면 아래 대화창에 3행씩 나오고, 화면 어디를 탭해도 다음 장으로 넘어감 (글자 크기에 맞춰 자동으로 나눔)
- 화면(일본어·한국어): 타이틀 → 인물 선택(リアン / ミラ) → 스토리 ⇄ 전투 ⇄ 상점 → 엔딩 → 엔딩 도감(6계열), 설정(글자 크기·속도·모델·음량)
- **세계관 v2**: 재상 볼그는 300년 전 봉인된 마왕 아즈렘의 종. 일식의 즉위식에서 왕가의 피로 봉인을 풀려 함. 1~3단계에서는 「악마·마왕·아즈렘」이라는 말이 나오지 않고(검사기가 막음) 재·속삭임·그림자 같은 징조로만 암시
- **사건 5장면**: 도입 → 탐색(선택 A: 정면 / 조사(+징조) / 꾀(선공)) → 반전 → 결단(선택 B가 결과를 정함) → 여운. 조용한 사건·선악 사건은 2장면. 최대 45턴
- **징조·진상**: 사건을 끝낼 때와 조사를 고를 때 징조 +1. 진상 별 = 징조÷2(최대 5). 4 이상이면 재의 기사 방어 −2, 8 이상이면 옥좌의 간에서 「봉인석으로 내려간다」 선택지, 3 이하면 엔딩에 「아직 재가 내린다」 한 줄
- **맵 진행**: 초반(국경 마을) → 초중반(검은 숲) → 중반(폐광) → 중후반(수도원 폐허) → 후반(재상의 별장) → 왕도. 행선지는 플레이어가 고르지 않고 운명처럼 흘러감. 맵마다 사건 6개 중 1개가 가중치 추첨으로 나오고, 맵 고정 NPC가 의뢰·협력·배신을 함
- **마물**: 그림자 사냥개, 재에 씐 자(쓰러뜨리면 기절할 뿐), 재의 기사(최종 보스). 미라는 마물에 +3, 리안은 출생 기록이 있으면 +2, 여명의 검 +3. 소금 주머니(마물의 첫 공격 막기), 성수(전투 중 마물에 20 피해)
- **턴제 전투(공격/도망)**: 돌진·베기·마법 구슬·피격 흔들림·피해 숫자·치명타 연출과 합성 효과음. 명중 65%+정신력/5(최대 90), 피해 = 공격−방어(최소 1), 치명타 2배. 미라는 마법사라 공격에 정신력을 쓰고 적 방어의 절반을 무시. 적 배율은 단계별 고정
- **장비·아이템**: 무기/방어구/장신구 3칸 + 가방 5칸, 희귀도 4단계, 46종. 상인 로코가 무작위로 등장(왕도 직전에는 반드시). 로코가 오기 직전 장면에 방울 소리·수레 소리 같은 암시가 들어감. 골드는 적과 의뢰에서
- **선악 축**: 선/중립/악 단계별 이벤트, 악 루트 전용 엔딩 「어둠의 왕관」
- 모두 쓰러지면 배드 엔딩(1회성 부활 조건 있음). 진행도는 % 표시
- **AI는 게임 마스터**: 이벤트 결과·전투·수치는 코드가 정하고(`shared/game.ts`, `shared/rules.ts`, `shared/combat.ts`), AI는 그 틀 안에서 장면과 선택지만 씀. AI 제안은 `shared/validate.ts`가 검사(선택지 3개·태그 2종 이상, 금지어, 미등록 인물, 수치 ±10, 즉흥 골드는 맵당 20까지) → 1회 재생성 → 그래도 실패하면 데모 문장으로 대체
- 서버(Cloudflare Pages Functions): API 키는 서버에만 있고, 게임 상태는 HMAC 서명해서 브라우저에 보관
- **API 키가 없으면 데모 모드**: 고정 문장으로 끝까지 플레이 가능(전투·맵·상점·엔딩 모두 동작)
- **언어 설정 (日本語 / 한국어)**, **BGM·효과음**(전투·위기에는 긴장 곡). 음원 목록과 라이선스는 [`public/audio/README.md`](public/audio/README.md)

아직 없는 것(다음 단계): 2인 협동(다음 PR), 로그인, 구독 결제, 서버 쪽 사용량 제한. 세이브·도감은 그 폰(브라우저)에만 저장됩니다.

## 폴더 구조

```
src/          화면 (React + TypeScript + Vite)
  App.tsx        화면 전환, menus.tsx 타이틀·설정·크레딧, game.tsx 스토리·전투·맵·상점·가방
functions/    서버 (Cloudflare Pages Functions = Workers)
  api/start.ts   새 게임 → 오프닝
  api/act.ts     행동(선택·다음·전투·맵·구매·장비·사용) → 다음 상태
  _lib/          Claude 호출, 프롬프트, 데모/AI 연결, 상태 서명
shared/       화면과 서버가 같이 쓰는 코드
  data/          세계관·인물·맵, 아이템, 적, 이벤트, 엔딩 (일본어·한국어)
  game.ts        진행 흐름 (맵 → 이벤트 → 전투 → 상점 → 왕도 → 엔딩)
  rules.ts       능력치·선악·호감도·배신·부활·엔딩 판정
  combat.ts      턴제 전투, shop.ts 상인·장비, validate.ts AI 제안 검사, demo.ts 데모 문장
tests/        규칙 테스트 + 데모 자동 플레이 테스트
public/       PWA 파일 (manifest, service worker, 아이콘), audio/ (BGM·효과음)
```

## 내 컴퓨터에서 실행

Node.js 20 이상이 필요합니다.

```bash
npm install
npm run preview      # 빌드 후 http://localhost:8788 에서 실행 (API 포함)
npm test             # 규칙·자동 플레이 테스트
```

API 키 없이 실행하면 데모 모드입니다. 진짜 AI로 해 보려면 `.dev.vars.example`을 `.dev.vars`로 복사하고 키를 넣으세요(이 파일은 GitHub에 올라가지 않습니다).

## Cloudflare에 올리기 (처음 한 번)

1. [Cloudflare 대시보드](https://dash.cloudflare.com) → **Workers & Pages** → **Create** → **Pages** → **Connect to Git** → `bina02/ai-story-game` 선택
2. 빌드 설정
   - Framework preset: `None`
   - Build command: `npm run build`
   - Build output directory: `dist`
3. **Save and Deploy**. 이후로는 `main`에 push할 때마다 자동 배포되고, PR마다 미리보기 주소가 생깁니다.
4. 키가 없으면 데모 모드로 열립니다. 다음 단계에서 키를 넣으면 진짜 AI가 동작합니다.

## API 키 넣기 (서버 비밀값)

키는 절대 코드나 GitHub에 넣지 않고, Cloudflare의 Secret으로만 넣습니다.

1. [Claude Console](https://platform.claude.com)에 로그인 → **API Keys** → **Create Key**로 키를 만듭니다(`sk-ant-...`).
   - 같은 곳의 **Limits**에서 월 사용 한도를 꼭 걸어 두세요(예: 월 $10).
2. Cloudflare 대시보드 → 이 Pages 프로젝트 → **Settings** → **Variables and Secrets** → **Add**
   - `ANTHROPIC_API_KEY` = 위에서 만든 키 (Type: **Secret**)
   - `STATE_SECRET` = 아무 긴 랜덤 문자열 (Type: **Secret**, 세이브 위조 방지용)
   - Production과 Preview 둘 다 넣기
3. **Deployments**에서 최근 배포를 **Retry deployment** 하면 적용됩니다.

터미널을 쓴다면 `npx wrangler pages secret put ANTHROPIC_API_KEY` 로도 넣을 수 있습니다.

장면 모델은 게임의 **설정 → AI 모델(장면)** 에서 Haiku 5.5 / Sonnet 5.5 / Opus 5.5 중에 고를 수 있습니다(서버는 이 세 개만 허용). 기본값은 `wrangler.toml`의 `SCENE_MODEL`(기본 `claude-haiku-5-5`)이고, 엔딩은 `ENDING_MODEL`(기본 `claude-sonnet-5-5`)로 바꿀 수 있습니다. 일본어 장면 품질이 부족하면 `SCENE_MODEL`만 `claude-sonnet-5-5`로 올려 보세요.

## 비용 확인

서버 로그(Cloudflare → 프로젝트 → **Functions** → **Real-time logs**)에 호출마다 `{"kind":"turn","input":...,"output":...,"cacheRead":...}`가 찍힙니다. 두 번째 턴부터 `cacheRead`가 0보다 크면 프롬프트 캐시가 동작하는 것입니다.
