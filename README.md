# CutList & Offcut

목공용 직사각형 판재 재단 계획과 자투리 보관함. 부품의 길이 또는 너비에 허용 범위를 입력해 이미 있는 조각으로 새 판재를 줄이는 안을 비교한다.

## 로컬 개발

Node 24와 pnpm 11을 사용한다.

```sh
pnpm install --frozen-lockfile
pnpm run check
pnpm --filter @seorilabs/mobile exec expo start --web --offline --port 8771
```

Playwright가 설치된 Python으로 `scripts/workshop_e2e.py`를 실행한다. 웹 검수에서는 앱 화면과 도메인 코드를 사용하며 저장은 브라우저 저장소에, 광고는 네이티브 SDK를 호출하지 않는 테스트 경계에 연결한다.

[제품 명세](docs/01-planning/product-spec.md) · [v1 설계](docs/design/cutlist-offcut-v1/design.md) · [Google Play](docs/05-markets/google-play.md)
