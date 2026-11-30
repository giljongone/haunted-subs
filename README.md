# Haunted Subs — version B

구독을 유령의 집처럼 관리하는 브라우저 전용 웹 앱. `../PRD-haunted-subs.md`를 Claude Code + `spec-driven-autodev` 스킬로 처음부터 다시 만든 **비교용 빌드**다(대회 제출판은 Kiro로 별도 제작, DEC-006). 설계 문서는 `docs/00~13`, Phase 기록은 `.agent/phases/phase-00~06`.

Phase 6(디자인·모션 고도화): three.js 후처리 배경(축소 해상도 bloom·그레인·비네트, 측면 달무리·빛줄기, 층 안개, 원경 능선·예배당, bloom 불씨), 타로/비문 카드(옻칠·금박·큰 촛불·상태별 재질·밀랍 인장·카드 가장자리를 쥔 뼈 손), 카드당 주 동작 1개 + 시길 메뉴, GSAP 타임라인(제목 SplitText, 합계 카운터, 묻기 파편, 위저보드 강령술, 정렬 Flip, 룬 DrawSVG), 떠 있는 가마솥. 시각 방향은 `docs/07` "시각 방향", 결정은 DEC-017~020.

- 서버 없음, 계정 없음, 외부 전송 없음, 분석 스크립트 없음. 데이터는 브라우저 IndexedDB에만 저장된다.
- UI 영어, 통화 하나(기본 USD, 구독이 있으면 잠금), 데모 데이터는 가상 서비스 6개.

## 실행

```bash
npm install
npm run dev          # http://127.0.0.1:5280
npm run typecheck    # tsc --noEmit
npm test             # Vitest: 단위 + 속성 기반(fast-check) + IndexedDB 통합 (11 files / 61 tests)
npm run build        # dist/
npm run preview      # http://127.0.0.1:5281
npm run test:e2e     # build 후 실행: preview(5281)를 띄워 설치된 Chrome으로 E2E-01~09, 끝나면 서버 종료
npm run share -- --copy-to ~/Downloads/HauntedSubs_B.html   # 단일 HTML 공유본 (share/HauntedSubs_B.html)
npm run smoke        # 공유본 file:// 렌더 + 외부 로드 스캔 (SMOKE-01/02)
npm run review       # build 후: preview(5281)에서 자동 채움 더미 36개로 리뷰 스크린숏(review/*.png) + FPS(review/fps.json)
```

E2E는 브라우저를 내려받지 않고 `/Applications/Google Chrome.app`을 사용한다(`CHROME_PATH`로 변경 가능). 결과는 `.e2e/results.json`과 스크린숏.

## 구조

| 경로 | 역할 |
|---|---|
| `src/domain/` | 순수 정책·연산(POL-01~16, OP-001~017), 룬 인식기, 흔들기 게이지. 시계·DOM·DB 없음 |
| `src/data/repo.ts` | Dexie(IndexedDB) 저장소, 차이만 한 트랜잭션으로 기록. 실패·3초 무응답 시 메모리 대체 |
| `src/app/` | 직렬 store, 인터랙션 → 기능 함수(`actions.ts`), 모션 cue |
| `src/ui/` | React 화면 4개, 제스처, SVG 아트, framer(레이아웃·이탈·기울기) + GSAP(`gsap.ts`, `flames.ts`, `components/Fx.tsx`) 연출 |
| `src/three/` | three.js 달빛 묘지 배경 + 후처리(`post.ts`), 3D 무덤, 3D 가마솥, 공유 안개 셰이더(`fx.ts`) (WebGL 불가 시 정적 배경·2D 아트) |
| `scripts/` | E2E 러너, 공유본 인라이너, 스모크 검사, 리뷰 캡처(`review.mjs`) |

## 인터랙션 → 기능 함수 (PRD §6.2, 22개 모두 MVP)

모든 제스처·버튼·키는 같은 함수 하나를 부른다. 데이터는 함수가 먼저 바꾸고 연출은 결과를 재생할 뿐이라, 모션을 끄면(OS 설정 또는 Settings의 `Turn motion off`) 같은 최종 상태가 정적으로 보인다(UNIT-44, E2E-03).

| PRD | 인터랙션 | 기능 함수 | 제스처 | 대체 수단 |
|---|---|---|---|---|
| I-01 | 촛불 타이머 | `candleState(view)` | 상시 표시 (≤3일이면 불꽃 빨라짐·카드 달아오름) | 텍스트 "Bills in N days" |
| I-02 | 손이 끌어당김 | `actions.stillUsing(id)` | 미사용 카드를 위로 튕기기 | `Still using`(방치 카드의 주 버튼, 그 외 시길 메뉴), 키 U |
| I-03 | 무덤과 되살리기 | `actions.bury(id)` / `actions.resurrect(id)` | 왼쪽으로 밀기(관 뚜껑 쾅 → 흙) / 비석(3D·2D) 누르기 | `Bury`(주 버튼, 방치 카드는 시길 메뉴)/`Resurrect`, 키 B, 토스트 Undo |
| I-04 | 가마솥 | `cauldronTotal(state, ids)` | 카드 모서리 약병을 가마솥으로 끌기(작은 화면은 아래 막대), 두 번째가 들어가면 저울 자동 | 약병 버튼 |
| I-05 | 룬 제스처 | `actions.castRune(points, targetId)` | 빈 곳을 길게 눌러 그대로 ○ / 카드를 가로질러 ✕ / ✓ (시전 후 자동 종료) | 각 버튼, 키 R |
| I-06 | 흔들어 퇴마 | `beginExorcism(ids)` → 5초 뒤 `actions.commitExorcism(ids)` | 무덤 화면에서 1.5초 흔들기(폰·마우스 좌우) | `Empty graveyard` + 확인 대화상자 |
| I-07 | 강령술 새로고침 | `actions.seanceRefresh()` | 룬 ○ / 버튼 → 가운데 검은 소용돌이(풍혈)가 열려 카드들이 빙글빙글 빨려 들어갔다가 다시 튀어나오고, 바뀐 카드가 떠오름 | `Séance refresh`, 키 R |
| I-08 | 빙의 폼 | `validateDraft(draft, currency)` | 입력 → 틀린 칸이 떨고 속삭임 | 텍스트 오류 + `aria-invalid` |
| I-09 | 미끄럼틀 헤더 | `setFiltersOpen(open)` | 레일을 아래로 70px 이상 끌기 | `Filters`, 키 F |
| I-10 | 달 위상 필터 | `setFilters({ period })` | 달을 좌우로 끌기(40px당 한 위상), 배경 달 밝기 변화 | 라디오 버튼 |
| I-11 | 수정구 검색 | `setFilters({ query })` + `matchScore` | 입력할수록 안개가 걷힘 | 입력창 |
| I-12 | 관 정렬 | `actions.moveSubscription(id, toIndex)` | My order에서 ⚰ 손잡이 끌기(비쌀수록 느리게 따라옴) | `Move up`/`Move down` |
| I-13 | 무게 진동 | `vibrationFor(weight)` | 관을 들 때 `navigator.vibrate` | 없음(보조) |
| I-14 | 박쥐 떼 재정렬 | `actions.setSort(key)` | 정렬 변경 시 카드가 박쥐로 변해 이동 | 없음(보조) |
| I-15 | 관 뚜껑 밀기 | `peek(state, id)` | 오른쪽으로 밀기 → 카드가 뒤집혀 뒷면에 연간 비용·사용·가격 이력·해지 방법 | 시길 메뉴 `Peek`, 키 O |
| I-16 | 영혼 끈 | `openEditor(id)` (`#/edit/:id`) | 450ms 길게 누른 뒤 120px 끌기 | 시길 메뉴 `Edit`, Enter |
| I-17 | 안개 긁기 | `revealAmount` (설정 `hideAmounts`, 기본 켜짐) | 복권처럼 누른 채 긁기 → 긁은 자리만 보이다가 절반 넘으면 2.5초 공개 (그냥 누르기는 안 열림) | 포커스 + Enter |
| I-18 | 마녀 저울 | `weigh(state, [a, b])` | 가마솥에 두 번째가 들어가면 대화상자로 자동 | `Weigh` |
| I-19 | 박쥐 토스트 | `dismissToast(id)` | 토스트를 던지기 | ✕ 버튼 |
| I-20 | 거미줄 신선도 | `staleLevel(lastRefreshAt, now)` | 상시 표시(1·3·7일 단계) | "Last séance …" 문구 |
| I-21 | 해골 로딩 | `actions.loadDemo()` | 데모 불러오기 시 뼈 조립 | 없음(보조) |
| I-22 | 문 열림 전환 | `navigate(route)` | 화면 이동 시 나무 문 | 모션 끄기 시 생략 |
| +23 | 아낀 금액 | `savings(state, now)` | 무덤 "Laid to rest" 연 금액(퇴마 누적 포함), 헤더 "bleeding $/month" | 같은 숫자 |
| +24 | 시간 흐름 데모 | `actions.passWeek()` | `Let a week pass` → 7일 뒤 강령술 | 같은 버튼 |
| +25 | 제스처 시연 | `RiteTutorial` | 첫 방문 때 유령 손이 실제 카드로 시연 | `Rites` 버튼, 모션 끔이면 목록 |
| +26 | 해골 부활 | `actions.resurrect(id)` | 무덤에서 뼈 손 → 해골이 기어 나와 두리번 → 넋 | `Resurrect` |
| +27 | 소리 | `sound.forCue(cue)` | 바람·종·문 삐걱·관 쾅·삽질·뼈·유령 (Web Audio 합성, 기본 꺼짐) | 상단 스피커 버튼, Settings |
| +28 | 방치 단계 | `neglectStage` | 30일 손 하나 → 60일 두 손 → 90일 흙 속으로 | 배지·`Still using` |
| +29 | 오각진 소환 | `markSummoned` | 소환한 카드가 촛불 오각진에서 떠오름 | — |
| +30 | 결제일 연기 해골 | `daysLeft = 0` | 촛불이 꺼지고 연기가 해골로 | "Bills today" |
| +31 | 피 흘리는 인장 | `priceIncreased` | 밀랍 인장에서 핏방울 | Price rose 배지 |
| +32 | 엿보는 유령 | `IdleGhost` | 25초 가만히 두면 가장자리에서 엿봄 | — |
| +34 | 상징 설명 | `Legend` | 툴바 `Symbols` → 촛불·손·인장·약병·가마솥·비석·유령·항아리·거미줄·소용돌이·안개·달 뜻 | 무덤 화면 "What the symbols mean" |
| +33 | 영혼 항아리 | `soulJar(total, currency)` | 아낀 연 $10마다 영혼 하나, 36개면 항아리가 깨져 영혼이 날아가고 새 항아리. 묻으면 넋이 항아리로, 좌우로 끌면 영혼이 부딪히며 날아다님 | 항아리 누르기·Enter, "22/36 souls" 캡션 |

## 검증 결과 (2026-11-17 Phase 6, 실제 실행)

- `npm run typecheck` 통과, `npm test` 12 files / 66 tests 통과(신규 UNIT-46 촛불·불꽃 순수 함수 포함), `npm run build` 통과(JS 1,177 kB / gzip 356 kB).
- E2E-01~09(설치된 Chrome 157 headless, SwiftShader) 9/9 PASS — 모션 on / OS 감소 / 앱 토글 3회 IndexedDB 동일, 모션 끔 2회 연출 요소 0, 외부 요청 0건, 360px 가로 스크롤 없음, WebGL 차단 시 정적 배경. 카드가 길어져 일부 제스처 테스트에 스크롤을 추가했고, 방치 카드의 `Bury`는 시길 메뉴를 열어 누른다(E2E-07).
- 공유본: `share/HauntedSubs_B.html` 1,440,807 bytes(클래식 script 1개) → `~/Downloads/HauntedSubs_B.html`. SMOKE 5/5(SMOKE-01b는 CLI가 실제 첫 방문이라 더미 자동 채움 카드 렌더도 PASS로 판정하도록 갱신).
- FPS(headless SwiftShader 소프트웨어 WebGL, 3초 rAF 계수): 1440×900 더미 17개 — 목록 정지 20.8, 카드 호버 기울기 중 11.4, 무덤 28.3 / 390×844@2x 목록 57.3 / E2E-07 1280×900 데모 6개 — 목록 23.7, 카드 드래그 17.8, 무덤 30.3. 이 환경에서는 배경 성능 조절기가 3~4단계(30·20Hz, 0.75×)로 내려간다. 실제 GPU 수치는 미측정.
- 리뷰 스크린숏: `review/01-list-desktop-1440x900.png`, `02-list-mobile-390x844.png`, `03-card-closeup-price-rose.png`, `03b-card-closeup-neglected.png`, `04-graveyard.png`, `05-cauldron-2-items-witch-scale.png`, `06-mid-seance.png`, `06b-after-seance-rising.png`, `07-mid-bury.png` (`npm run review`).
- 세부 증거: `.agent/phases/phase-0N/EVIDENCE.md`(Phase 6은 `phase-06`).

## PRD와 다른 점 / 구현하면서 정한 것

| 항목 | 내용 | 근거 |
|---|---|---|
| 구현 도구 | Claude Code + spec-driven-autodev (PRD 제출판은 Kiro) | DEC-006 |
| 통화 목록 | USD·EUR·GBP·KRW·JPY. 데모 금액은 KRW ×10, JPY ×1 정수 스케일(환율 아님) | DEC-003, POL-11 |
| 사용 이력 | 전체 로그 대신 마지막 사용 시각 + 사용 횟수(`useCount`) | 02 Subscription |
| 새로고침 변화 | 첫 새로고침은 미사용·가격 인상 상태인 구독을 "바뀜"으로 표시. 결제일이 이전 스냅숏보다 뒤로 가면(이월·사용자 수정 모두) `rolledOver` | POL-09 |
| 되살리기 | 무덤에 있는 동안 지난 결제일은 되살릴 때 이월 | 02 상태 전이 |
| 흔들기 | 무덤 화면이 열려 있는 동안 화면 전체에서 감지. 폰 센서 권한은 터치 기기에서 `Enable phone shake`로 요청 | 07 |
| 저장소 대체 | IndexedDB 열기 실패 또는 3초 무응답이면 메모리 저장 + 배너 | DEC-010 |
| 수동 순서 | 필터가 켜져 있으면 관 손잡이·위/아래 버튼 숨김(부분 목록에서 순서가 모호) | 07 |
| 3D 무덤 | 화면 상단 3D 무대 + 접근 가능한 2D 비석 목록을 함께 제공(둘 다 같은 `resurrect`) | NFR-001 |

## 알려진 한계 / 미검증 (NOT RUN)

- 실기기 폰 흔들기(devicemotion)·진동·터치 롱프레스, Safari/Firefox/Edge/iOS/Android: 이 환경에서 실행 불가.
- FPS: headless SwiftShader에서 목록 정지 약 21~24fps, 드래그 약 18fps, 호버 기울기 약 11fps(성능 조절기 작동 상태). 실제 GPU에서 60fps 목표는 미측정. 조절기가 내려간 상태의 스크린숏은 배경 나무 가장자리에 계단 현상이 보인다.
- 1100px 미만 화면에서 가마솥은 끓는 중이거나 약병을 끄는 동안에만 떠오르며, 그때는 카드 모서리를 잠시 가릴 수 있다(넓은 화면은 전용 여백이라 겹치지 않음).
- GSAP는 OSI 라이선스가 아니다("Standard 'no charge' license"). 공개 배포 전 조건 확인.
- 관 드래그 중 자동 스크롤 없음 — 화면 밖 위치로는 끌 수 없음(`Move up/down`으로 대체).
- 3D 안개 위에 직접 놓인 텍스트의 대비는 미측정(카드 배경 기준 본문 14.8:1, 보조 문구 7.0:1).
- 새로고침 스냅숏에 퇴마된 구독 id가 다음 새로고침 전까지 남음(동작 영향 없음).
- 저장소 라이선스 파일은 아직 없음(package.json에는 MIT 표기) — 공개 전 결정 필요.

## 라이선스 표 (런타임 번들 + 개발 도구)

저장소 자체는 MIT(package.json). GSAP만 OSI 라이선스가 아니므로(위 표) 재배포·공개 전 조건을 확인한다.

| 패키지 | 버전 | 라이선스 | 용도 |
|---|---|---|---|
| react, react-dom | 18.3.1 | MIT | UI |
| framer-motion | 11.18.2 | MIT | 레이아웃·이탈·제스처·기울기 |
| gsap | 3.13.0 | **Standard "no charge" license** (https://gsap.com/standard-license, OSI 승인 라이선스 아님 — 무료 상업 사용 허용, GSAP와 경쟁하는 도구 제작 금지 등 조건) | 연출 타임라인, SplitText·Flip·MotionPath·DrawSVG·CustomEase |
| @gsap/react | 2.1.2 | 같은 GSAP Standard license | `useGSAP` 정리(cleanup) 훅 |
| three | 0.160.0 | MIT | 3D 장면 + `examples/jsm` 후처리(EffectComposer·UnrealBloomPass·ShaderPass·OutputPass) |
| dexie | 4.0.10 | Apache-2.0 | IndexedDB |
| @fontsource/cinzel-decorative | 5.1.0 | OFL-1.1 (글꼴) | 제목 |
| @fontsource/cinzel | 5.1.0 | OFL-1.1 (글꼴) | 각인 대문자·금액 |
| @fontsource/cormorant-garamond | 5.1.0 | OFL-1.1 (글꼴) | 이름·속삭임 |
| @fontsource/inter | 5.1.0 | OFL-1.1 (글꼴) | 본문 |
| vite / @vitejs/plugin-react | 6.0.7 / 4.3.4 | MIT | 빌드(개발) |
| typescript | 5.7.3 | Apache-2.0 | 타입 검사(개발) |
| vitest / fast-check | 2.1.8 / 3.23.2 | MIT | 테스트(개발) |
| fake-indexeddb | 6.0.0 | Apache-2.0 | 테스트(개발) |
| playwright-core | 1.49.1 | Apache-2.0 | E2E(개발, 브라우저 미포함) |

그림(촛불·뼈 손·비석·가마솥·박쥐·소용돌이·거미줄·문)과 3D 텍스처는 모두 코드로 직접 그렸다. 외부 이미지·음악·제3자 상표 없음. 데모 서비스 이름(Moonlit Streams, Catacomb Cloud 등 36개, `src/domain/demo.ts`)은 모두 가상이며 해지 링크는 `example.com`.

## 더미 데이터 (2026-11-17 추가)

- 실제 브라우저로 처음 열면 가상 구독 36개(활성 30 · 무덤 6)가 자동으로 채워진다. `loadFullDemo` 연산, 테스트 UNIT-15b. (2026-11-17 17개 → 36개로 확장)
- 화면이 보여 줄 수 있는 상태를 전부 담았다.
  - 결제일: 오늘 1개, 3일 이내 4개, 7·14·31일 필터 경계, 351일 뒤 연간 결제까지
  - 미사용: 30일 경계 양쪽(29일·31일), 한 번도 안 씀, 오늘 새로 등록
  - 가격 이력: 최근 인상 5개(두 단계 인상 포함), 오래된 인상, 가격 인하
  - 금액·주기: $2.99~$239.99, 월간·연간
  - 그 밖에 40자에 가까운 긴 이름, 묻힌 날짜가 다른 무덤(오늘~180일 전)
  - 모든 항목에 해지 링크(`example.com`)·해지 메모·사용 횟수가 있다.
  - 종류: 스트리밍·클라우드·헬스·음악·전자책·뉴스레터·인터넷·장보기·디자인 툴·VPN·강의·채팅·게임·백업·비밀번호 관리·명상·어학·반려동물 사료·커피·휴대폰 요금·도메인·스포츠 중계·AI 도우미·공유 오피스·양말 정기배송·북클럽·호스팅·세차·사진 앱·백신
- 사용자가 직접 다 지운 장부는 다시 채우지 않는다. 자동화 테스트 브라우저(`navigator.webdriver`)는 빈 상태로 시작해 기존 E2E 기대값(데모 6개)을 그대로 쓴다.
- 더미 세트 버전(localStorage `haunted-subs-b:demo-version` = 2): 예전 더미 17개만 들어 있는 장부는 다음 방문 때 새 36개로 바뀐다. 직접 넣은 구독이 하나라도 있으면 건드리지 않는다.
- Settings → `Reset to demo spirits`(확인 창): 이 브라우저의 장부를 지우고 더미 36개를 다시 채운다. 통화·모션·가리기·정렬 설정은 그대로. `resetFullDemo` 연산.
- 공개 데모: https://jone4865.github.io/haunted-subs-b-demo/
