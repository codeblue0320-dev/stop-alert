/**
 * TAGO 버스 API 점검 스크립트.
 *
 *   cd server && npm run check
 *
 * server/.env 의 인증키로 각 기능을 실제로 한 번씩 호출해,
 * 1) 요청 경로가 맞는지  2) 대상 지역(서울·경기·대전·대구)이 TAGO에 있는지 확인한다.
 * 인증키는 출력하지 않는다.
 */
import { buildUpstreamUrl } from '../src/relay.mjs';

const serviceKey = process.env.DATA_GO_KR_SERVICE_KEY;
if (!serviceKey) {
  console.error('DATA_GO_KR_SERVICE_KEY 가 없습니다. server/.env.example 을 .env 로 복사해 인증키를 넣어 주세요.');
  process.exit(1);
}

/** 대전시청 근처. 주변 정류장 조회 시험용 좌표. */
const TEST_POSITION = { gpsLati: '36.3504', gpsLong: '127.3845' };

function items(payload) {
  const item = payload?.response?.body?.items?.item;
  if (Array.isArray(item)) return item;
  return item && typeof item === 'object' ? [item] : [];
}

async function call(op, params) {
  const built = buildUpstreamUrl(new URLSearchParams({ op, ...params }), serviceKey);
  if (built.error) return { ok: false, note: built.error, list: [] };
  try {
    const res = await fetch(built.url, { signal: AbortSignal.timeout(10000) });
    const text = await res.text();
    let payload;
    try {
      payload = JSON.parse(text);
    } catch {
      // 인증키 미등록, 경로 오류 등은 XML이나 일반 문구로 온다.
      return { ok: false, note: `JSON이 아닌 응답 (HTTP ${res.status}): ${text.replace(/\s+/g, ' ').slice(0, 160)}`, list: [] };
    }
    const header = payload?.response?.header;
    const code = String(header?.resultCode ?? '');
    const list = items(payload);
    return { ok: code === '00', note: `resultCode ${code || '?'} ${header?.resultMsg ?? ''} · ${list.length}건`, list };
  } catch (cause) {
    return { ok: false, note: `요청 실패: ${cause instanceof Error ? cause.message : cause}`, list: [] };
  }
}

function report(op, result) {
  const mark = result.ok ? '정상' : '실패';
  console.log(`[${mark}] ${op} — ${result.note}`);
}

console.log('1. 도시코드 목록');
const cities = await call('cityCodes', {});
report('cityCodes', cities);

if (cities.ok) {
  const codeOf = (c) => String(c.citycode);
  const byName = (keyword) => cities.list.filter((c) => String(c.cityname).includes(keyword));
  const seoul = byName('서울');
  const daejeon = byName('대전');
  const daegu = byName('대구');
  // 행정구역 코드에서 경기도 시군은 31로 시작한다.
  const gyeonggi = cities.list.filter((c) => /^31\d{3}$/.test(codeOf(c)));

  const show = (label, list) =>
    console.log(`   ${label}: ${list.length ? list.map((c) => `${c.cityname}(${codeOf(c)})`).join(', ') : '없음'}`);
  show('서울', seoul);
  show('대전', daejeon);
  show('대구', daegu);
  show('경기 시군', gyeonggi);
  console.log(`   전체 ${cities.list.length}개 도시`);
}

console.log('\n2. 조회 기능');
const nearby = await call('nearbyStops', TEST_POSITION);
report('nearbyStops', nearby);

const stop = nearby.list[0];
if (!stop) {
  console.log('   주변 정류장을 받지 못해 나머지 기능은 건너뜁니다.');
  process.exit(nearby.ok ? 0 : 1);
}
const cityCode = String(stop.citycode);
console.log(`   시험 정류장: ${stop.nodenm} (${stop.nodeid})`);

const routes = await call('routesAtStop', { cityCode, nodeid: String(stop.nodeid) });
report('routesAtStop', routes);

const arrivals = await call('arrivals', { cityCode, nodeId: String(stop.nodeid) });
report('arrivals', arrivals);

const route = routes.list[0];
let allOk = cities.ok && nearby.ok && routes.ok && arrivals.ok;
if (route) {
  console.log(`   시험 노선: ${route.routeno} (${route.routeid})`);
  const routeStops = await call('routeStops', { cityCode, routeId: String(route.routeid) });
  report('routeStops', routeStops);
  const positions = await call('busPositions', { cityCode, routeId: String(route.routeid) });
  report('busPositions', positions);
  allOk = allOk && routeStops.ok && positions.ok;
} else {
  console.log('   노선을 받지 못해 routeStops, busPositions 는 건너뜁니다.');
  allOk = false;
}

// 도시코드 목록에 있어도 실시간 정보가 실제로 오는지는 지역마다 따로 확인한다.
console.log('\n3. 지역별 실시간 정보');
const REGIONS = [
  { name: '대구 (대구시청)', gpsLati: '35.8714', gpsLong: '128.6014' },
  { name: '경기 수원 (수원시청)', gpsLati: '37.2636', gpsLong: '127.0286' },
  { name: '경기 남양주 (남양주시청)', gpsLati: '37.6360', gpsLong: '127.2165' },
  { name: '서울 (서울시청)', gpsLati: '37.5665', gpsLong: '126.9780' },
];
for (const region of REGIONS) {
  const near = await call('nearbyStops', { gpsLati: region.gpsLati, gpsLong: region.gpsLong });
  const first = near.list[0];
  if (!first) {
    console.log(`   ${region.name}: 주변 정류장 ${near.ok ? '0건' : '조회 실패'}`);
    continue;
  }
  const city = String(first.citycode);
  const [regionRoutes, regionArrivals] = await Promise.all([
    call('routesAtStop', { cityCode: city, nodeid: String(first.nodeid) }),
    call('arrivals', { cityCode: city, nodeId: String(first.nodeid) }),
  ]);
  console.log(
    `   ${region.name}: 정류장 ${near.list.length}건(도시코드 ${city}) · ${first.nodenm} 경유 노선 ${regionRoutes.list.length}건 · 도착 정보 ${regionArrivals.list.length}건`,
  );
}

console.log(allOk ? '\n기본 기능이 모두 정상입니다.' : '\n실패한 항목이 있습니다. 위 내용을 그대로 알려 주세요.');
process.exit(allOk ? 0 : 1);
