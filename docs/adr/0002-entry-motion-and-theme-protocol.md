# Shell–Entry Iframe Theme & Motion Protocol (Single-Card Exclusive Playback)

Status: accepted

쇼케이스 셸(`showcase/src/main.ts`)과 로컬 엔트리(`showcase/entries/<slug>/index.html`)는 iframe 경계를 사이에 두고 테마 모드와 라이브 모션 재생 상태를 동기화해야 한다. 여러 엔트리가 앨범 그리드에서 동시에 움직이면 시각적 피로와 CPU 부하가 커지므로, 일관된 통신 규약과 재생 정책을 고정한다.

## Decision

1. **초기 쿼리 파라미터 계약**:
   - 쇼케이스 셸은 로컬 엔트리 iframe URL에 `?theme=light|dark&mode=thumb|stage&motion=play|pause`를 전달한다.
2. **런타임 `postMessage` 계약** (iframe 리로드 없이 즉시 반영):
   - `{ type: 'vpa:set-theme', theme: 'light' | 'dark' }`: 엔트리의 `document.documentElement.dataset.theme` 전환.
   - `{ type: 'vpa:set-motion', playing: boolean }`: 엔트리의 CSS 애니메이션(`[data-paused='true']`)과 JS 라이브 타이머/rAF를 함께 재생·일시정지.
3. **앨범 기본 정지 · 단일 카드 단독 재생**:
   - 앨범 진입 시 모든 엔트리 카드는 `motion=pause` 상태로 시작한다.
   - 카드 좌하단의 재생 버튼(`▶ 재생` / `⏸ LIVE`)을 누르면 **해당 카드 1개만 단독 재생**되며, 다른 카드를 재생하면 기존 카드는 자동 정지한다.
   - `IntersectionObserver`로 화면 밖으로 스크롤된 카드는 자동 일시정지한다.
   - **라이브 스테이지**에서는 단일 엔트리만 노출되므로 `prefers-reduced-motion: reduce`가 아닐 때 기본 재생(`motion=play`)으로 시작하고, 상단 툴바에서 일시정지·재개한다.
   - 움직임 줄이기는 기본 재생 상태에 적용한다. 엔트리 카드나 라이브 스테이지의 재생 버튼을 누르면 시스템 설정과 관계없이 CSS 애니메이션과 라이브 데이터가 함께 재생된다.
4. **접근성 및 자동 검증**:
   - `@keyframes`를 사용하는 로컬 엔트리는 `[data-paused='true']` 정지 규칙, `vpa:set-motion` 리스너, `prefers-reduced-motion` 대응을 갖춰야 하며, `[data-preview='thumb']`로 CSS 애니메이션을 영구 고정하지 않는다.
   - 위 계약과 `meta.json` 스키마·인라인 `<script>` 문법은 `showcase/scripts/validate-entries.mjs`(`npm run check`)로 자동 검증한다.

## Consequences

- 새 애니메이션 엔트리를 추가할 때 셸 수정 없이 단일 카드 단독 재생과 라이브 스테이지 일시정지가 자동으로 동작한다.
- 계약 위반이나 `meta.json`·인라인 JS 문법 오류는 `npm run check` / `npm run build` 및 CI에서 즉시 실패로 잡힌다.
