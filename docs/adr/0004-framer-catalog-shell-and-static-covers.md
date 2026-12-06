# ADR 0004: Framer Marketplace 카탈로그 셸, 분류 스키마, 정적 4:3 커버 분리

- **상태**: 채택 (Supersedes [0003-album-grouped-by-scale-and-series.md](./0003-album-grouped-by-scale-and-series.md))
- **날짜**: 2026-12-06

## 맥락

기존 `showcase/`는 스케일별 3단 섹션 분리(`테마 / 섹션 / 제품`), 플로팅 후보 독, 목록 내 13개 동시 `<iframe>` 축소 렌더링을 사용했다. 프로덕션 레퍼런스(Framer Marketplace)와 정밀 비교한 결과 다음 문제가 드러났다.

1. 목록에서 `1280×800` 라이브 `<iframe>`을 13개 동시에 축소 렌더링하면 초기 로드가 무겁고 어두운 HUD 시안들의 디테일이 뭉개진다.
2. 스케일별 3단 섹션 분리와 별도 플로팅 독이 탐색 흐름을 끊고, 상단 크롬이 모바일에서 과도하게 쌓인다.
3. `?view=catalog&examples=1` 같은 임시 쿼리 분기와 하드코딩된 정렬/분류 매핑이 유지보수 복잡도를 높였다.

## 결정

1. **단일 기본 카탈로그 셸(`/`)**: 50px 단일 상단 바(브랜드 · 텍스트 스케일 링크 · 검색 · 모션 선택) + 히어로·추천 스포트라이트 + 10열 텍스트 분류 디렉토리 + 1줄 계열/태그 필터 + 4:3 연속 그리드(1440px 4열 · 768px 2열 · 390px 2열)를 기본 진입점으로 승격한다.
2. **메타데이터 스키마 확장**: `meta.json`에 `category`, `subcategory`, `featured`, `order`, `cover` 필드를 정식 도입하고, `validate-entries.mjs`가 타입과 커버 파일 존재 여부를 검증한다. 정렬(`sortEntries`)과 분류 필터(`filterEntries`)는 하드코딩 슬러그 대신 `meta.json` 필드를 직접 사용한다.
3. **정적 커버(목록)와 라이브 `<iframe>`(상세) 분리**: `npm run covers` (`scripts/capture-covers.mjs`)가 각 로컬 엔트리의 4:3 `cover.png`를 자동 생성한다. 목록은 `<img>`로 즉시·선명하게 렌더링하고, 카드를 클릭해 상세 라이브 스테이지로 진입할 때만 인터랙티브 `<iframe>`을 로드한다.
4. **가상 분류 슬롯 유지**: 아직 실제 엔트리가 없는 분류를 클릭했을 때도 탐색 구조가 끊기지 않도록 `catalog-categories.ts`의 가상 시안 카드를 별도 그리드로 표시하며, 실제 엔트리가 추가되면 자연스럽게 대체된다.

## 결과

- 기본 `/`에서 즉시 정식 카탈로그가 열리며, 목록 초기 렌더링 비용과 가로 넘침 결함이 제거되었다.
- 새 엔트리를 추가할 때는 `entries/<slug>/index.html` + `meta.json` 작성 후 `npm run covers && npm run build`로 커버와 검증을 한 번에 갱신한다.
