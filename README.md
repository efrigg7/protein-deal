# protein-deal — 단백질·저당 특가 (앱인토스 미니앱)

쿠팡파트너스 제휴 링크로 단백질·저당 상품 특가를 모아 보여주는 앱인토스 WebView 미니앱입니다.
Vite + `@apps-in-toss/web-framework` SDK 3.x 구조이며, GitHub Actions에서 `.ait` 번들을 빌드합니다.

## 앱인토스 설정 (콘솔 등록값)

| 항목 | 값 |
| --- | --- |
| appName | `protein-deal` (변경 금지) |
| displayName | `단백질 저당 특가` (SDK 3.x부터 콘솔에서 관리) |
| primaryColor | `#3182F6` (`apps-in-toss.config.ts`의 `brand.primaryColor`) |
| 앱 아이콘 | `assets/app-icon-600.png` (600×600 PNG) |

## 구조

- `index.html` — 미니앱 화면 (인라인 CSS/JS, 상품 9종 데이터·공개 제휴 링크 포함)
- `public/real_1.jpg` ~ `real_9.jpg` — 상품 이미지 (Vite가 `dist/`로 복사, 번들 안에서 상대 경로로 로드)
- `apps-in-toss.config.ts` — SDK 3.x 앱인토스 설정 (`appName`, `primaryColor`, 권한 없음, `webBundleDir: dist`)
- `vite.config.ts` — Vite 빌드 설정 (`base: './'`, `outDir: dist`)
- `.github/workflows/build-ait.yml` — main 푸시/수동 실행 시 Node 20으로 `npm install` → `npm run build` → `npx ait build` → `protein-deal.ait` 아티팩트 업로드

## 빌드

로컬 (Node 20.19+):

```bash
npm install
npm run build      # -> dist/
npm run build:ait  # -> protein-deal.ait (프로젝트 루트)
```

GitHub Actions: `build-ait` 워크플로(main 푸시 또는 Actions 탭에서 Run workflow). 성공하면 `protein-deal-ait` 아티팩트 안에서 `protein-deal.ait`를 내려받습니다.

## 주의

- 시크릿(쿠팡파트너스 API 키 등)은 이 저장소에 넣지 않습니다. `index.html`에는 공개 제휴 링크만 있습니다.
- `appName`은 콘솔 등록값과 같아야 하며, 바꾸면 딥링크(`intoss://protein-deal`)가 깨집니다.
