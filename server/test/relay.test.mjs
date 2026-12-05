import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildUpstreamUrl, handleRelay } from '../src/relay.mjs';

const KEY = 'test-key+with/special==';
const request = (query) => new URL(`http://localhost/api/tago?${query}`);

/** 정해 둔 응답을 돌려주고, 호출된 주소를 기록하는 가짜 fetch. */
function fakeFetch(body, { status = 200 } = {}) {
  const calls = [];
  const impl = async (url) => {
    calls.push(String(url));
    return { ok: status >= 200 && status < 300, status, text: async () => body };
  };
  return { impl, calls };
}

test('허용된 기능은 인증키와 json 형식을 붙여 TAGO 주소로 바꾼다', () => {
  const built = buildUpstreamUrl(new URLSearchParams('op=nearbyStops&gpsLati=36.35&gpsLong=127.38'), KEY);
  assert.equal(built.error, undefined);
  assert.equal(built.url.origin + built.url.pathname, 'https://apis.data.go.kr/1613000/BusSttnInfoInqireService/getCrdntPrxmtSttnList');
  assert.equal(built.url.searchParams.get('serviceKey'), KEY);
  assert.equal(built.url.searchParams.get('_type'), 'json');
  assert.equal(built.url.searchParams.get('gpsLati'), '36.35');
});

test('목록에 없는 기능은 거부한다', () => {
  assert.match(buildUpstreamUrl(new URLSearchParams('op=deleteEverything'), KEY).error, /알 수 없는 기능/);
  assert.match(buildUpstreamUrl(new URLSearchParams('op=constructor'), KEY).error, /알 수 없는 기능/);
  assert.match(buildUpstreamUrl(new URLSearchParams(''), KEY).error, /알 수 없는 기능/);
});

test('필수 인자가 없거나 형식이 이상하면 거부한다', () => {
  assert.match(buildUpstreamUrl(new URLSearchParams('op=arrivals&cityCode=25'), KEY).error, /nodeId/);
  assert.match(
    buildUpstreamUrl(new URLSearchParams('op=arrivals&cityCode=25&nodeId=' + encodeURIComponent('A&serviceKey=x')), KEY).error,
    /nodeId/,
  );
});

test('허용 목록에 없는 인자는 전달하지 않는다', () => {
  const built = buildUpstreamUrl(new URLSearchParams('op=cityCodes&serviceKey=stolen&numOfRows=99999'), KEY);
  assert.equal(built.url.searchParams.get('serviceKey'), KEY);
  assert.equal(built.url.searchParams.get('numOfRows'), '300');
});

test('정상 응답은 그대로 돌려주고 캐시 시간을 붙인다', async () => {
  const upstream = JSON.stringify({ response: { header: { resultCode: '00' }, body: { items: '' } } });
  const { impl, calls } = fakeFetch(upstream);
  const result = await handleRelay(request('op=arrivals&cityCode=25&nodeId=DJB8001793'), { serviceKey: KEY, fetch: impl });
  assert.equal(result.status, 200);
  assert.equal(result.body, upstream);
  assert.match(result.headers['cache-control'], /s-maxage=15/);
  assert.equal(calls.length, 1);
});

test('응답에 인증키가 섞여 나가지 않는다', async () => {
  const { impl } = fakeFetch('<OpenAPI_ServiceResponse>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</OpenAPI_ServiceResponse>');
  const result = await handleRelay(request('op=cityCodes'), { serviceKey: KEY, fetch: impl });
  assert.equal(result.status, 502);
  assert.ok(!result.body.includes(KEY));
});

test('인증키가 없으면 호출하지 않고 500', async () => {
  const { impl, calls } = fakeFetch('{}');
  const result = await handleRelay(request('op=cityCodes'), { fetch: impl });
  assert.equal(result.status, 500);
  assert.equal(calls.length, 0);
});

test('잘못된 요청은 호출하지 않고 400', async () => {
  const { impl, calls } = fakeFetch('{}');
  const result = await handleRelay(request('op=nope'), { serviceKey: KEY, fetch: impl });
  assert.equal(result.status, 400);
  assert.equal(calls.length, 0);
});

test('공공데이터포털이 응답하지 않으면 504', async () => {
  const result = await handleRelay(request('op=cityCodes'), {
    serviceKey: KEY,
    fetch: async () => {
      throw new Error('timeout');
    },
  });
  assert.equal(result.status, 504);
});
