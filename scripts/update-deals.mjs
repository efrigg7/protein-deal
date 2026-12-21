#!/usr/bin/env node
/**
 * 단백질·저당 특가 (protein-deal) — deals.json 자동 갱신 스크립트
 * ------------------------------------------------------------------
 * 쿠팡파트너스 OpenAPI(상품 검색)로 카테고리별 실상품을 다시 모아
 * 앱이 실행 중에 읽는 deals.json 을 통째로 새로 쓴다.
 * 앱(.ait)은 다시 심사·빌드하지 않아도, 실행할 때 이 JSON 만 새로 읽으면 된다.
 *
 * 사용법:
 *   node scripts/update-deals.mjs                    # deals.json 생성 (프로젝트 루트)
 *   node scripts/update-deals.mjs --out deals.json
 *   node scripts/update-deals.mjs --snapshot index.html   # + index.html 내장 스냅샷도 교체
 *   node scripts/update-deals.mjs --raw work/raw.json     # (개발용) API 대신 저장된 응답 사용
 *
 * 환경변수(시크릿은 절대 코드/로그에 찍지 않는다):
 *   COUPANG_ACCESS_KEY, COUPANG_SECRET_KEY        (GitHub Secrets 이름)
 *   COUPANG_PARTNERS_ACCESS_KEY, COUPANG_PARTNERS_SECRET_KEY  (볼트 로컬 이름도 허용)
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const DOMAIN = 'https://api-gateway.coupang.com';
const SEARCH_PATH = '/v2/providers/affiliate_open_api/apis/openapi/products/search';
const PARTNER_TAG = 'AF7356300';

// ---------------------------------------------------------------------------
// 카테고리 설정 — 여기만 고치면 상품 구성/카테고리를 바꿀 수 있다.
// (앱은 deals.json 의 categories/items 를 그대로 그리므로 앱 재심사도 필요 없다)
//   queries: [{ keyword, limit }]  쿠팡 검색어와 가져올 개수
//   mustMatch: 상품명에 모두 있어야 하는 정규식 (주제와 안 맞는 검색 결과 거르기)
//   exclude: 상품명에 있으면 빼는 정규식
//   max: 이 카테고리에서 deals.json 에 담을 최대 상품 수
// ---------------------------------------------------------------------------
export const CATEGORY_CONFIG = [
  {
    label: '닭가슴살',
    queries: [
      { keyword: '닭가슴살', limit: 6 },
      { keyword: '닭가슴살 스테이크', limit: 5 },
      { keyword: '닭가슴살 큐브', limit: 5 },
    ],
    mustMatch: [/닭가슴살/],
    exclude: /(강아지|고양이|사료|반려)/,
    max: 8,
  },
  {
    label: '쉐이크·음료',
    queries: [
      { keyword: '단백질 쉐이크', limit: 6 },
      { keyword: '프로틴 음료', limit: 6 },
      { keyword: '고단백 두유', limit: 4 },
      { keyword: '프로틴 커피', limit: 4 },
    ],
    mustMatch: [/(단백질|프로틴|고단백)/],
    exclude: /(강아지|고양이|사료|반려)/,
    max: 8,
  },
  {
    label: '프로틴바·간식',
    queries: [
      { keyword: '프로틴바', limit: 6 },
      { keyword: '단백질 칩', limit: 5 },
      { keyword: '단백질 쿠키', limit: 5 },
      { keyword: '프로틴 스낵', limit: 5 },
    ],
    mustMatch: [/(프로틴|단백질|고단백)/],
    exclude: /(강아지|고양이|사료|반려)/,
    max: 8,
  },
  {
    label: '저당 소스',
    queries: [
      { keyword: '저당 소스', limit: 8 },
      { keyword: '제로 소스', limit: 8 },
      { keyword: '저당 드레싱', limit: 6 },
      { keyword: '제로 드레싱', limit: 6 },
      { keyword: '알룰로스 시럽', limit: 5 },
    ],
    mustMatch: [/(저당|저칼로리|제로|무설탕|알룰로스|하프칼로리)/, /(소스|케찹|케첩|드레싱|양념|시럽|마요)/],
    exclude: /(강아지|고양이|사료|반려|시즈닝)/,
    max: 9,
  },
  {
    label: '제로 간식',
    queries: [
      { keyword: '제로 젤리', limit: 5 },
      { keyword: '제로 초콜릿', limit: 5 },
      { keyword: '제로 과자', limit: 6 },
      { keyword: '제로 아이스크림', limit: 8 },
      { keyword: '제로 음료', limit: 6 },
    ],
    mustMatch: [/(제로|무설탕|설탕무첨가|무가당|저당|슈가프리|자일리톨)/],
    exclude: /(강아지|고양이|사료|반려)/,
    max: 10,
  },
  {
    label: '다이어트 음식',
    queries: [
      { keyword: '곤약면', limit: 5 },
      { keyword: '두부면', limit: 5 },
      { keyword: '곤약밥', limit: 5 },
      { keyword: '저당 도시락', limit: 6 },
      { keyword: '컵누들', limit: 5 },
      { keyword: '곤약 떡볶이', limit: 6 },
      { keyword: '저당 간편식', limit: 5 },
    ],
    mustMatch: [/(곤약|두부면|콩담백면|저당|저칼로리|제로|다이어트|컵누들|누들핏|고단백|저지방|발효곤약|칼로리)/],
    exclude: /(강아지|고양이|사료|반려|대란|호빵|아메리카노)/,
    max: 9,
  },
  {
    label: '저당 잼·베이커리',
    queries: [
      { keyword: '저당 잼', limit: 8 },
      { keyword: '저당 베이커리', limit: 6 },
      { keyword: '저당 빵', limit: 5 },
      { keyword: '알룰로스 잼', limit: 4 },
    ],
    mustMatch: [/(저당|제로|무설탕|저칼로리|알룰로스|키토|고단백)/, /(잼|빵|베이커리|카스테라|스콘|치아바타|마들렌|브라우니|도넛|베이글|케이크|슬랩|모닝빵|통밀)/],
    exclude: /(강아지|고양이|사료|반려)/,
    max: 8,
  },
  {
    label: '그릭요거트',
    queries: [
      { keyword: '그릭요거트', limit: 8 },
      { keyword: '무가당 그릭요거트', limit: 6 },
      { keyword: '저당 그릭요거트', limit: 5 },
      { keyword: '단백질 그릭요거트', limit: 5 },
    ],
    mustMatch: [/그릭/, /(요거트|요구르트)/],
    exclude: /(강아지|고양이|사료|반려|메이커|스트레이너|거름망|제조기|키트)/,
    max: 8,
  },
];

export const CATEGORIES = ['전체', ...CATEGORY_CONFIG.map((c) => c.label)];

// ---------------------------------------------------------------------------
// 단가 계산 — 상품명에 적힌 수량/중량만으로 계산한다. 추정하지 않는다.
//   · 개수(개/개입/p/팩/캔/포/봉)가 하나로 확정되면 → 1개당
//   · 개수가 없고 중량(g/ml/kg/L)이 하나로 확정되면 → 100g당 / 100ml당
//   · 둘 다 애매하면 unitPrice = null ("쿠팡에서 확인")
// ---------------------------------------------------------------------------
export function parseUnit(name, price) {
  const s = String(name).replace(/\s+/g, ' ').trim();
  const none = { unitKind: null, unitPrice: null, unitLabel: '구성 상세', unitVal: '쿠팡에서 확인', unitShort: '' };

  let count = null;

  // "5p + ... 5p", "9개입+ ... 9개입" 처럼 더하기로 묶인 동일 단위 구성은 합산
  const plus = s.match(/(\d+)\s*(개입|개|팩|캔|p|포|봉)\s*\+\s*[^,]*?(\d+)\s*(개입|개|팩|캔|p|포|봉)(?!입)/i);
  if (plus && Number(plus[1]) > 1 && Number(plus[3]) > 1) {
    count = Number(plus[1]) + Number(plus[3]);
  }

  // "5종 x 6개입" → 30
  if (count === null) {
    const m = s.match(/(\d+)\s*종\s*[x×]\s*(\d+)\s*(?:개입|개|p)/i);
    if (m && Number(m[1]) > 1 && Number(m[2]) > 1) count = Number(m[1]) * Number(m[2]);
  }

  if (count === null) {
    const found = [];
    const push = (n) => { if (Number.isFinite(n) && n >= 1) found.push(n); };
    // N개 (단, "N개입"의 일부는 제외)
    for (const m of s.matchAll(/(\d+)\s*개(?!입)/g)) push(Number(m[1]));
    // N개입 / N입
    for (const m of s.matchAll(/(\d+)\s*개?입/g)) push(Number(m[1]));
    // Np (34p, 20p, 12p) — "5종 2p"처럼 종 수와 붙으면 총량이 모호하므로 제외
    for (const m of s.matchAll(/(\d+)\s*p\b/gi)) {
      const before = s.slice(Math.max(0, m.index - 6), m.index);
      if (/\d+\s*종\s*$/.test(before)) continue;
      push(Number(m[1]));
    }
    // N팩 / N캔 / N포 / N봉 / N봉지 / N병
    for (const m of s.matchAll(/(\d+)\s*(팩|캔|포|봉지|봉|병)/g)) push(Number(m[1]));

    const multi = [...new Set(found.filter((n) => n > 1))];
    if (multi.length === 1) count = multi[0];
    // "1개입, 10개"처럼 1개입이 섞인 경우는 위에서 10만 남는다.
    // 서로 다른 2 이상 값이 섞이면(예: 여러 구성이 한 상품명에) 단가를 내지 않는다.
  }

  if (count !== null && count > 1) {
    const unitPrice = Math.max(1, Math.round(price / count));
    return {
      unitKind: 'count',
      unitPrice,
      unitLabel: `${count}개 기준 1개당`,
      unitVal: `${unitPrice.toLocaleString('ko-KR')}원`,
      unitShort: '개당',
    };
  }

  // 중량/용량 기준 (개수 정보가 없을 때만)
  // 영양성분 함량 표기(예: "프로틴 41g", "단백질26g", "21g단백질", "당류 1g")는 제품 중량이 아니다.
  //   · 수치 앞에 성분명이 단독으로 올 때: "단백질 20g", "프로틴 41g", "당 0g", "포화지방 1g"
  //   · 수치 뒤에 성분명이 붙을 때: "21g단백질", "1g저당"
  //   "무가당 500g"·"무지방 907g"처럼 성분명이 수식어(무가당/저당/무지방…) 안에 있는 경우와
  //   "100g당"·"500g 단백질 40g"의 제품 중량은 그대로 둔다.
  const NUTRIENT_WORD = '단백질|프로틴|protein|포화지방|트랜스지방|당류|당|설탕|탄수화물|지방|나트륨|콜레스테롤|식이섬유|유산균';
  const nutrientBefore = new RegExp(`(?:^|[^가-힣a-z])(?:${NUTRIENT_WORD})(?:함량)?\\s*[:/]?\\s*$`, 'i');
  const nutrientAfter = /^\s*(?:단백질|프로틴|protein|당류|저당|설탕|탄수화물|지방|나트륨|콜레스테롤|식이섬유|유산균)(?!\s*\d)/i;
  const weights = new Set();
  let volume = false;
  for (const m of s.matchAll(/(\d+(?:\.\d+)?)\s*(kg|g|ml|l)(?![a-z])/gi)) {
    const v = Number(m[1]);
    const u = m[2].toLowerCase();
    if (!Number.isFinite(v) || v <= 0) continue;
    const before = s.slice(0, m.index);
    const after = s.slice(m.index + m[0].length);
    if (nutrientBefore.test(before) || nutrientAfter.test(after)) continue;
    if (u === 'kg') weights.add(Math.round(v * 1000));
    else if (u === 'g') weights.add(Math.round(v));
    else if (u === 'l') { weights.add(Math.round(v * 1000)); volume = true; }
    else if (u === 'ml') { weights.add(Math.round(v)); volume = true; }
  }
  if (weights.size === 1) {
    const amount = [...weights][0];
    if (amount >= 10) {
      const unitPrice = Math.max(1, Math.round((price / amount) * 100));
      const label = volume ? '100ml' : '100g';
      return {
        unitKind: 'weight',
        unitPrice,
        unitLabel: `${label} 기준`,
        unitVal: `${unitPrice.toLocaleString('ko-KR')}원`,
        unitShort: `${label}당`,
      };
    }
  }
  return none;
}

function kstIso(d = new Date()) {
  const t = new Date(d.getTime() + 9 * 60 * 60 * 1000);
  return t.toISOString().replace(/\.\d{3}Z$/, '+09:00');
}

function shipInfo(p) {
  const rocket = !!p.isRocket;
  const cat = String(p.categoryName || '');
  if (rocket && cat.includes('로켓프레시')) return { ship: '로켓프레시', shipClass: 'fresh' };
  if (rocket) return { ship: '로켓배송', shipClass: 'rocket' };
  if (p.isFreeShipping) return { ship: '무료배송', shipClass: '' };
  return { ship: '일반배송', shipClass: '' };
}

export function makeItem(p, category, updatedAt) {
  const name = String(p.productName || '').trim();
  const link = String(p.productUrl || '');
  const image = String(p.productImage || '');
  const price = Math.round(Number(p.productPrice));
  if (!p.productId || !name || !Number.isFinite(price) || price <= 0) return null;
  if (!/^https:\/\/link\.coupang\.com\//.test(link)) return null;
  if (!/^https:\/\//.test(image)) return null;

  const unit = parseUnit(name, price);
  const { ship, shipClass } = shipInfo(p);
  let badge;
  if (unit.unitPrice !== null) badge = `${unit.unitShort} ${unit.unitPrice.toLocaleString('ko-KR')}원`;
  else if (shipClass === 'fresh') badge = '로켓프레시';
  else if (shipClass === 'rocket') badge = '로켓배송';
  else if (ship === '무료배송') badge = '무료배송';
  else badge = '쿠팡 특가';

  return {
    id: `cp_${p.productId}`,
    productId: Number(p.productId),
    name,
    category,
    price,
    unitKind: unit.unitKind,
    unitLabel: unit.unitLabel,
    unitPrice: unit.unitPrice,
    unitVal: unit.unitVal,
    badge,
    image,
    link,
    ship,
    shipClass,
    isRocket: !!p.isRocket,
    isFreeShipping: !!p.isFreeShipping,
    updatedAt,
  };
}

function passesName(cat, name) {
  if (cat.mustMatch && !cat.mustMatch.every((re) => re.test(name))) return false;
  if (cat.exclude && cat.exclude.test(name)) return false;
  return true;
}

// 같은 상품(productId)의 여러 판매글 중 단가가 가장 좋은 글을 고른다.
// (개수 기준 > 중량 기준 > 단가 정보 없음, 같은 종류면 낮은 단가)
function kindRank(it) {
  if (it.unitKind === 'count') return 0;
  if (it.unitKind === 'weight') return 1;
  return 2;
}
function betterOffer(cand, prev) {
  const kc = kindRank(cand);
  const kp = kindRank(prev);
  if (kc !== kp) return kc < kp;
  if (kc < 2) return cand.unitPrice < prev.unitPrice;
  return false; // 둘 다 단가 정보가 없으면 검색 상위(먼저 나온) 글 유지
}

function nameKeyOf(name) {
  // 같은 상품이 여러 판매글로 나오는 경우(예: 2개입/4개입)를 하나로 묶기 위한 키
  return String(name || '')
    .split(',')[0]
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\s+/g, '')
    .toLowerCase();
}

/**
 * 검색 원본(raw: { [keyword]: product[] })에서 deals.json 데이터를 조립한다. (순수 함수)
 * 카테고리 안에서는 검색어 풀을 번갈아(라운드로빈) 뽑아 한 검색어에 쏠리지 않게 한다.
 */
export function buildDeals(raw, updatedAt) {
  return buildDealsInner(raw, updatedAt);
}

function buildDealsInner(raw, updatedAt) {
  const usedPids = new Set();
  const usedNames = new Set();
  const items = [];
  for (const cat of CATEGORY_CONFIG) {
    // 1) 검색어별 후보 (limit 적용 + 이름 필터)
    //    같은 상품(같은 productId 또는 같은 상품명)의 여러 판매글은 단가가 가장 좋은 글 하나만 남긴다.
    const best = new Map(); // nameKey -> { item, qi, pi }
    const pidToKey = new Map();
    cat.queries.forEach((q, qi) => {
      const list = (raw[q.keyword] || []).slice(0, q.limit);
      list.forEach((p, pi) => {
        const name = String(p.productName || '');
        if (!passesName(cat, name)) return;
        const pid = String(p.productId || '');
        if (!pid || usedPids.has(pid)) return;
        const nk = nameKeyOf(name);
        if (usedNames.has(nk)) return;
        const item = makeItem(p, cat.label, updatedAt);
        if (!item) return;
        const key = pidToKey.get(pid) || nk;
        pidToKey.set(pid, key);
        const prev = best.get(key);
        if (!prev) best.set(key, { item, qi, pi });
        else if (betterOffer(item, prev.item)) best.set(key, { item, qi: prev.qi, pi: prev.pi });
      });
    });

    // 2) 검색어 풀별로 나눠 라운드로빈으로 max 개까지
    const pools = cat.queries.map((_, qi) =>
      [...best.values()].filter((v) => v.qi === qi).sort((a, b) => a.pi - b.pi).map((v) => v.item),
    );
    const picked = [];
    for (let round = 0; picked.length < cat.max; round++) {
      let any = false;
      for (const pool of pools) {
        if (pool[round]) {
          any = true;
          if (picked.length < cat.max) picked.push(pool[round]);
        }
      }
      if (!any) break;
    }
    for (const it of picked) {
      usedPids.add(String(it.productId));
      usedNames.add(nameKeyOf(it.name));
    }
    items.push(...picked);
  }
  return { version: 2, updatedAt, categories: CATEGORIES, items };
}

// ---------------------------------------------------------------------------
// 쿠팡파트너스 API
// ---------------------------------------------------------------------------
export function readKeys(env = process.env) {
  const access = env.COUPANG_ACCESS_KEY || env.COUPANG_PARTNERS_ACCESS_KEY;
  const secret = env.COUPANG_SECRET_KEY || env.COUPANG_PARTNERS_SECRET_KEY;
  if (!access || !secret) throw new Error('쿠팡파트너스 API 키가 없습니다. COUPANG_ACCESS_KEY / COUPANG_SECRET_KEY 환경변수를 설정하세요.');
  return { access, secret };
}

export function authorization(method, apiPath, query, secret, access) {
  const dt = new Date().toISOString().replace(/[-:]/g, '').slice(2, 15) + 'Z';
  const message = dt + method + apiPath + query;
  const signature = crypto.createHmac('sha256', secret).update(message).digest('hex');
  return `CEA algorithm=HmacSHA256, access-key=${access}, signed-date=${dt}, signature=${signature}`;
}

async function searchProducts(keyword, limit, keys) {
  const query = new URLSearchParams({ keyword, limit: String(limit) }).toString();
  const res = await fetch(`${DOMAIN}${SEARCH_PATH}?${query}`, {
    method: 'GET',
    headers: {
      Authorization: authorization('GET', SEARCH_PATH, query, keys.secret, keys.access),
      'Content-Type': 'application/json;charset=UTF-8',
    },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  if (String(json.rCode) !== '0') throw new Error(`rCode=${json.rCode} ${String(json.rMessage || '').slice(0, 120)}`);
  return json.data?.productData ?? [];
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function embedSnapshot(htmlPath, data) {
  const html = fs.readFileSync(htmlPath, 'utf8');
  const re = /\/\/ __DEALS_SNAPSHOT_START__[\s\S]*?\/\/ __DEALS_SNAPSHOT_END__/;
  if (!re.test(html)) throw new Error(`${htmlPath} 에 스냅샷 마커가 없습니다.`);
  const block = `// __DEALS_SNAPSHOT_START__\nconst FALLBACK_DEALS = ${JSON.stringify(data)};\n// __DEALS_SNAPSHOT_END__`;
  fs.writeFileSync(htmlPath, html.replace(re, () => block));
}

function toSnapshotShape(data) {
  // 내장 스냅샷은 index.html 과 같은 필드만 담는다 (rank 등 불필요). 그대로 사용 가능.
  return data;
}

async function main() {
  const args = process.argv.slice(2);
  const opt = (name, def = null) => {
    const i = args.indexOf(name);
    return i >= 0 && args[i + 1] ? args[i + 1] : def;
  };
  const outPath = opt('--out', 'deals.json');
  const snapshotPath = opt('--snapshot');
  const rawPath = opt('--raw');
  const delayMs = Number(opt('--delay', '1500'));

  let raw = {};
  if (rawPath) {
    raw = JSON.parse(fs.readFileSync(rawPath, 'utf8'));
  } else {
    const keys = readKeys();
    const seenKw = new Set();
    let calls = 0;
    for (const cat of CATEGORY_CONFIG) {
      for (const q of cat.queries) {
        if (seenKw.has(q.keyword)) continue;
        seenKw.add(q.keyword);
        let ok = false;
        for (let attempt = 1; attempt <= 2 && !ok; attempt++) {
          try {
            raw[q.keyword] = await searchProducts(q.keyword, q.limit, keys);
            ok = true;
            calls++;
            console.log(`[search] ${q.keyword} (${q.limit}) → ${raw[q.keyword].length}건`);
          } catch (e) {
            console.warn(`[warn] ${q.keyword} 실패(${attempt}/2): ${e.message}`);
            if (attempt < 2) await sleep(Math.max(delayMs, 2000));
          }
        }
        await sleep(delayMs);
      }
    }
    if (calls === 0) throw new Error('쿠팡파트너스 API 검색 결과를 하나도 받지 못했습니다.');
  }

  const updatedAt = kstIso();
  const data = buildDealsInner(raw, updatedAt);

  // 안전 검증: 실패한 날에는 기존 deals.json 을 덮어쓰지 않는다.
  const counts = {};
  for (const it of data.items) counts[it.category] = (counts[it.category] || 0) + 1;
  const empty = CATEGORY_CONFIG.filter((c) => (counts[c.label] || 0) < 3).map((c) => c.label);
  console.log(`\n=== ${updatedAt} · 총 ${data.items.length}개`);
  for (const c of CATEGORY_CONFIG) console.log(`  - ${c.label}: ${counts[c.label] || 0}개`);
  if (data.items.length < 25 || empty.length) {
    throw new Error(`수집 결과가 부족해 저장하지 않았습니다 (총 ${data.items.length}개, 부족 카테고리: ${empty.join(', ') || '없음'})`);
  }

  fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(data, null, 2) + '\n');
  console.log(`\nSAVED ${outPath} (${fs.statSync(outPath).size} bytes)`);

  if (snapshotPath) {
    embedSnapshot(snapshotPath, toSnapshotShape(data));
    console.log(`SNAPSHOT updated: ${snapshotPath}`);
  }
  const flag = args.includes('--list') ? 'detail' : 'summary';
  if (flag === 'detail') {
    console.log('\n--- items ---');
    data.items.forEach((it, i) => {
      console.log(`${String(i + 1).padStart(2)}. [${it.category}] ${it.name} | ${it.price.toLocaleString('ko-KR')}원 | ${it.badge} (${it.unitLabel}) | ${it.ship}`);
    });
  }
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isDirectRun) {
  main().catch((e) => {
    console.error('ERROR:', e.message);
    process.exit(1);
  });
}
