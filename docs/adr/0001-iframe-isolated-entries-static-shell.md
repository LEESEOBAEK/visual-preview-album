# Iframe-Isolated Entries in a Static Vite + TypeScript Showcase Shell

Status: accepted

쇼케이스에 등록되는 각 엔트리(테마·섹션·제품 시안)가 서로 완전히 다른 CSS·타이포그래피·레이아웃 체계를 가지며 외부 URL 임베드도 함께 지원해야 하므로, 쇼케이스 셸은 경량 정적 웹(Vite + TypeScript)으로 구성하고 모든 로컬 엔트리는 독립 폴더(`entries/<slug>/index.html` + `meta.json`)의 iframe 샌드박스로 격리 렌더링하기로 결정했다.

## Considered Options

- **React/Next.js 단일 앱 + 컴포넌트 엔트리**: 쇼케이스와 엔트리가 같은 번들/DOM을 공유해 상태 연동은 쉽지만, 엔트리 간 CSS/폰트 충돌을 피하기 어렵고 외부 URL 엔트리와 렌더링 파이프라인이 이원화된다.

## Consequences

- 로컬 코드 엔트리와 외부 URL 엔트리가 앨범 카드(축소 프리뷰)와 라이브 스테이지에서 동일한 iframe 기반 파이프라인으로 동작한다.
- 새 시안 추가 시 `entries/<slug>/` 폴더만 생성하면 자동 등록되며, 정적 호스팅(GitHub Pages 등)으로 서버 없이 배포할 수 있다.
- `meta.json`에서 `"sample": true`로 표시한 시안은 `?examples=1`로 열거나 해당 시안의 상세 링크를 직접 열 때 확인할 수 있다.
- 쇼케이스 셸과 로컬 엔트리 간 라이트/다크 테마 동기화가 필요할 때는 `postMessage` 또는 쿼리 파라미터 계약으로 통신한다.
