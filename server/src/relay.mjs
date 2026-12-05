/**
 * TAGO 버스 API 중계.
 *
 * 앱에는 인증키를 넣지 않는다. 앱은 이 서버에 op 이름과 조회 조건만 보내고,
 * 서버가 인증키를 붙여 공공데이터포털을 호출한 뒤 결과를 그대로 돌려준다.
 * 허용 목록에 있는 기능과 인자만 통과시킨다.
 */

const TAGO_BASE = 'https://apis.data.go.kr/1613000';

/**
 * 허용하는 기능 목록.
 * verified: true 는 공공데이터포털 상세 페이지에서 요청 경로를 직접 확인한 것,
 * false 는 활용가이드 문서 기준으로 적은 것이다. scripts/check-tago.mjs 로 전부 실제 호출해 확인한다.
 * cacheSec 는 같은 요청을 다시 받았을 때 재사용해도 되는 시간이다.
 */
export const OPERATIONS = {
  nearbyStops: {
    path: 'BusSttnInfoInqireService/getCrdntPrxmtSttnList',
    params: ['gpsLati', 'gpsLong'],
    cacheSec: 60,
    verified: true,
  },
  routesAtStop: {
    path: 'BusSttnInfoInqireService/getSttnThrghRouteList',
    params: ['cityCode', 'nodeid'],
    cacheSec: 3600,
    verified: false,
  },
  routeStops: {
    path: 'BusRouteInfoInqireService/getRouteAcctoThrghSttnList',
    params: ['cityCode', 'routeId'],
    cacheSec: 3600,
    verified: false,
  },
  arrivals: {
    path: 'ArvlInfoInqireService/getSttnAcctoArvlPrearngeInfoList',
    params: ['cityCode', 'nodeId'],
    cacheSec: 15,
    verified: true,
  },
  busPositions: {
    path: 'BusLcInfoInqireService/getRouteAcctoBusLcList',
    params: ['cityCode', 'routeId'],
    cacheSec: 15,
    verified: false,
  },
  cityCodes: {
    path: 'BusSttnInfoInqireService/getCtyCodeList',
    params: [],
    cacheSec: 86400,
    verified: false,
  },
};

/** 한 번에 받을 최대 건수. 노선의 정류장이 100개를 넘는 경우가 있어 넉넉히 잡는다. */
const NUM_OF_ROWS = '300';
const UPSTREAM_TIMEOUT_MS = 8000;

/** 인자 값으로 허용하는 글자. 좌표, 도시코드, 정류소·노선 ID에 쓰이는 것만 통과시킨다. */
const SAFE_VALUE = /^[A-Za-z0-9._-]{1,40}$/;

function json(status, body, headers = {}) {
  return {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      // 공개 데이터만 다루므로 웹 미리보기에서도 부를 수 있게 둔다.
      'access-control-allow-origin': '*',
      ...headers,
    },
    body: JSON.stringify(body),
  };
}

/**
 * 요청 주소를 공공데이터포털 주소로 바꾼다. 잘못된 요청이면 error 를 돌려준다.
 * @param {URLSearchParams} query
 * @param {string} serviceKey
 */
export function buildUpstreamUrl(query, serviceKey) {
  const op = query.get('op') ?? '';
  const operation = Object.hasOwn(OPERATIONS, op) ? OPERATIONS[op] : undefined;
  if (!operation) {
    return { error: `알 수 없는 기능입니다: ${op || '(없음)'}` };
  }

  const upstream = new URL(`${TAGO_BASE}/${operation.path}`);
  upstream.searchParams.set('serviceKey', serviceKey);
  upstream.searchParams.set('_type', 'json');
  upstream.searchParams.set('pageNo', '1');
  upstream.searchParams.set('numOfRows', NUM_OF_ROWS);

  for (const name of operation.params) {
    const value = query.get(name);
    if (value === null || !SAFE_VALUE.test(value)) {
      return { error: `인자가 없거나 형식이 맞지 않습니다: ${name}` };
    }
    upstream.searchParams.set(name, value);
  }
  return { url: upstream, operation };
}

/**
 * 중계 요청 하나를 처리한다. 실행 환경(Vercel, 로컬 서버)과 무관한 순수 함수다.
 * @param {URL} requestUrl
 * @param {{ serviceKey?: string, fetch?: typeof fetch }} env
 */
export async function handleRelay(requestUrl, env) {
  if (!env.serviceKey) {
    return json(500, { error: '서버에 DATA_GO_KR_SERVICE_KEY 가 설정되지 않았습니다.' });
  }

  const built = buildUpstreamUrl(requestUrl.searchParams, env.serviceKey);
  if (built.error) {
    return json(400, { error: built.error });
  }

  const doFetch = env.fetch ?? fetch;
  let upstream;
  try {
    upstream = await doFetch(built.url, { signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS) });
  } catch {
    return json(504, { error: '공공데이터포털이 응답하지 않습니다.' });
  }

  const text = await upstream.text();

  // 인증키 오류 등은 상태 200에 XML로 오기도 한다. JSON이 아니면 오류로 돌려준다.
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return json(502, { error: '공공데이터포털이 예상과 다른 형식으로 응답했습니다.', detail: text.slice(0, 300) });
  }
  if (!upstream.ok) {
    return json(502, { error: `공공데이터포털 오류 (${upstream.status})`, detail: parsed });
  }

  return json(200, parsed, {
    'cache-control': `public, s-maxage=${built.operation.cacheSec}, max-age=${built.operation.cacheSec}`,
  });
}
