# protein-deal — 단백질·저당 특가 (앱인토스 미니앱)

쿠팡파트너스 제휴 링크로 단백질·저당·제로·다이어트 상품 특가를 모아 보여주는 앱인토스 WebView 미니앱입니다.
Vite + `@apps-in-toss/web-framework` SDK 3.x 구조이며, GitHub Actions에서 `.ait` 번들을 빌드합니다.

## v2 (2026-12-20) 달라진 점

- **상품 60개 · 카테고리 7종**: 닭가슴살 / 쉐이크·음료 / 프로틴바·간식 / 저당 소스 / 제로 간식 / 다이어트 음식 / 저당 잼·베이커리
- **매일 자동 갱신**: 앱은 실행할 때 외부 `deals.json` 을 먼저 불러오고, 실패하면 내장 스냅샷(60개, 로컬 이미지)을 그대로 보여 줍니다.
  → 매일 상품·가격이 바뀌어도 **앱을 다시 빌드·심사할 필요가 없습니다.**
- **찜 UX 수정**: 카테고리 탭을 누르면 찜 필터가 자동 해제되고, 찜이 0개일 때는 `찜 해제하고 전체 보기` 원탭 버튼이 나옵니다. 찜 버튼은 찜이 있을 때만 강조됩니다.
- 상단 최종 업데이트 시각, 카테고리별 상품 수 배지, 개당/100g당 단가 표시.

## 앱인토스 설정 (콘솔 등록값)

| 항목 | 값 |
| --- | --- |
| appName | `protein-deal` (변경 금지) |
| displayName | `단백질 저당 특가` (SDK 3.x부터 콘솔에서 관리) |
| primaryColor | `#3182F6` (`apps-in-toss.config.ts`의 `brand.primaryColor`) |
| 앱 아이콘 | `assets/app-icon-600.png` (600×600 PNG) |
| v2 업로드 버전 | `20261220-v2` |

## 구조

- `index.html` — 미니앱 화면 (v2). 인라인 CSS/JS, `DEALS_URL` 로 외부 `deals.json` 을 읽고 실패 시 `FALLBACK_DEALS` 내장 스냅샷 사용
- `deals.json` — 앱이 실행 중에 읽는 최신 상품 데이터 (`categories`, `items`, 60개). `scripts/update-deals.mjs` 가 매일 새로 생성
- `scripts/update-deals.mjs` — 쿠팡파트너스 OpenAPI 상품 검색 → 카테고리별 선별 → `deals.json` 생성 스크립트 (의존성 없음, Node 20)
- `public/real_1.jpg` ~ `real_60.jpg` — 내장 스냅샷용 상품 이미지 (480px JPEG, Vite가 `dist/`로 복사)
- `apps-in-toss.config.ts` — SDK 3.x 앱인토스 설정 (`appName`, `primaryColor`, 권한 없음, `webBundleDir: dist`)
- `vite.config.ts` — Vite 빌드 설정 (`base: './'`, `outDir: dist`)
- `.github/workflows/build-ait.yml` — main 푸시/수동 실행 시 Node 20으로 `npm install` → `npm run build` → `npx ait build` → `protein-deal.ait` 아티팩트 업로드
- `.github/workflows/update-deals.yml` — 매일 07:00 KST(22:00 UTC) + 수동 실행: `deals.json` 재생성 → 커밋. (선택) 공개 데이터 저장소로 미러링

## 매일 자동 갱신 설정 (한 번만 하면 됨)

1. **GitHub Secrets** (저장소 Settings → Secrets and variables → Actions → New repository secret)
   - `COUPANG_ACCESS_KEY` = 쿠팡파트너스 Access Key
   - `COUPANG_SECRET_KEY` = 쿠팡파트너스 Secret Key
   - (볼트에 저장된 이름 그대로 `COUPANG_PARTNERS_ACCESS_KEY` / `COUPANG_PARTNERS_SECRET_KEY` 로 등록해도 워크플로가 그대로 읽습니다.)
2. **공개 `deals.json` 위치** — 앱은 아래 두 URL을 차례로 시도합니다.
   - `https://raw.githubusercontent.com/efrigg7/protein-deal/main/deals.json` (기본)
   - `https://raw.githubusercontent.com/efrigg7/protein-deal-data/main/deals.json` (대안)
   - 기본 저장소 `efrigg7/protein-deal` 이 **Public** 이면 첫 URL이 바로 열립니다. (저장소에는 시크릿이 없고, 이미 공개되는 쿠팡 제휴 링크·가격만 들어 있습니다.)
   - 비공개로 두려면 `efrigg7/protein-deal-data` 같은 **공개 저장소**를 하나 만들고, Variables 에 `DEALS_DATA_REPO=efrigg7/protein-deal-data`, Secrets 에 `DEALS_DATA_TOKEN`(그 공개 저장소에 push 가능한 토큰)을 넣으면 `update-deals.yml` 이 자동으로 복제합니다. 앱 코드는 그대로 두면 됩니다.
3. **`.github/workflows/update-deals.yml`** 을 저장소에 올리기 (GitHub 웹에서 Add file → Create new file, 또는 Actions 권한이 있는 토큰으로 push)

## 로컬 갱신 · 빌드 (Node 20.19+)

```bash
# deals.json 새로 만들기 (COUPANG_ACCESS_KEY / COUPANG_SECRET_KEY 환경변수 필요)
node scripts/update-deals.mjs --out deals.json

# 빌드
npm install
npm run build      # -> dist/
npm run build:ait  # -> protein-deal.ait (프로젝트 루트)
```

## 주의

- 시크릿(쿠팡파트너스 API 키 등)은 이 저장소·`deals.json`·앱 번들 어디에도 넣지 않습니다. `deals.json` 에는 공개 제휴 링크(`lptag=AF7356300`)와 가격·이미지 주소만 있습니다.
- 가격·단가는 쿠팡 검색 API가 준 값과 상품명에 적힌 수량/중량만으로 계산합니다. 수량이 모호한 상품은 단가를 표시하지 않습니다(`구성 상세`).
- `appName`은 콘솔 등록값과 같아야 하며, 바꾸면 딥링크(`intoss://protein-deal`)가 깨집니다.
- 카테고리·검색어·최대 상품 수는 `scripts/update-deals.mjs` 상단의 `CATEGORY_CONFIG` 에서 바꾸면 다음 갱신부터 적용됩니다 (앱 재심사 불필요).
