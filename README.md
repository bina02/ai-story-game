# 没落の王国 — AI 선택지 스토리 게임 (1인 프로토타입)

AI(Claude)가 현재 상황을 보고 장면과 선택지 3개를 새로 만들고, 엔딩도 AI가 판단해 새로 쓰는 일본어 모바일 웹 게임입니다.
설계: [AI 선택지 스토리 게임 상세설계](https://claude.ai/artifact/ETUrKJBMsifBTcMyZYy8GX)

## 지금 들어 있는 것

- 화면(일본어): 타이틀 → 인물 선택(リアン / ミラ) → 스토리 → 엔딩 → 엔딩 도감, 설정(글자 크기·속도)
- PWA: 폰 브라우저에서 "홈 화면에 추가"하면 앱처럼 열림
- 서버(Cloudflare Pages Functions): API 키는 서버에만 있고, 브라우저는 AI를 직접 부르지 않음
- AI는 JSON으로 "제안"만 하고, 코드가 검사해서 통과한 변경만 반영 (`shared/engine.ts`)
  - 선택지 3개·태그 2종 이상, 금지어(魔法・銃 등), 미등록 인물 등장, 죽은 인물의 행동 → 1회 재생성, 또 실패하면 안전한 대체 장면
  - 수치 변화는 턴당 ±30, 이유 없는 변화는 버림, 새 요소 등록은 턴당 2개·인물 최대 6명
- 엔딩 시점은 코드가 결정: 체력/정신력 0, 30턴, 셋째 날 정오, 12턴 이후 AI의 `now`/`approaching` 신호
- 장면은 Claude Haiku 5.5, 엔딩은 Claude Sonnet 5.5. 규칙+세계관 정사는 프롬프트 캐시, 줄거리는 5턴마다 요약
- **API 키가 없으면 데모 모드**: 고정 문장으로 끝까지 플레이해 볼 수 있음 (선택에 따라 결과 문장·수치·엔딩이 달라짐)
- **언어 설정 (日本語 / 한국어)**: 타이틀 화면 오른쪽 위와 설정 화면에서 바꿈. 일본어가 기본이고, 처음 열 때 폰 언어가 한국어면 한국어로 시작. 언어는 이야기를 새로 시작할 때 정해져서 화면 문구·세계관 정사·AI 출력이 모두 그 언어로 나옴

- **BGM·효과음**: 첫 탭 후 재생(폰 자동재생 규칙), 장(시간대)·위기·엔딩에 따라 곡이 크로스페이드로 바뀜. 설정에서 BGM/효과음 음량·음소거, 타이틀·설정에 **크레딧** 화면. 음원은 공개 저장소에 둘 수 있는 CC BY 4.0(Tanner Helland)·CC0(Kenney)와 자작 효과음만 사용 — 목록과 라이선스는 [`public/audio/README.md`](public/audio/README.md)

아직 없는 것(설계상 다음 단계): 2인 협동, 로그인, 구독 결제, 장면 스트리밍 표시, 서버 쪽 사용량 제한. 세이브·도감은 지금은 그 폰(브라우저)에만 저장됩니다.

## 폴더 구조

```
src/          화면 (React + TypeScript + Vite)
functions/    서버 (Cloudflare Pages Functions = Workers)
  api/start.ts   새 게임 → 오프닝
  api/turn.ts    선택 → 다음 장면 / 엔딩
  _lib/          Claude 호출, 프롬프트, 데모 모드, 상태 서명
shared/       화면과 서버가 같이 쓰는 코드
  world.ts       몰락한 왕국 정사 (일본어·한국어)
  i18n.ts        언어별 문구 (시간대, 수치 이름, 서버 오류 등)
  engine.ts      규칙 엔진 (검증·반영·엔딩 판정)
tests/        규칙 엔진 테스트
public/       PWA 파일 (manifest, service worker, 아이콘), audio/ (BGM·효과음)
```

## 내 컴퓨터에서 실행

Node.js 20 이상이 필요합니다.

```bash
npm install
npm run preview      # 빌드 후 http://localhost:8788 에서 실행 (API 포함)
npm test             # 규칙 엔진 테스트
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
