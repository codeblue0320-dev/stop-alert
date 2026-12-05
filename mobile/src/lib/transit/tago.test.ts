import { describe, expect, it } from 'vitest';

import { createTagoProvider, unwrapItems } from './tago';
import { TransitError } from './types';

const ok = (items: unknown) => ({
  response: { header: { resultCode: '00', resultMsg: 'OK' }, body: { items } },
});

/** 요청한 op에 따라 미리 정한 응답을 돌려주는 가짜 fetch. */
function fakeFetch(byOp: Record<string, unknown>, calls: string[] = []) {
  return async (url: string) => {
    calls.push(url);
    const op = new URL(url).searchParams.get('op') ?? '';
    return { ok: true, status: 200, json: async () => byOp[op] };
  };
}

describe('unwrapItems', () => {
  it('여러 건이면 배열 그대로', () => {
    expect(unwrapItems(ok({ item: [{ a: 1 }, { a: 2 }] }))).toHaveLength(2);
  });

  it('한 건이면 객체로 오므로 배열로 감싼다', () => {
    expect(unwrapItems(ok({ item: { a: 1 } }))).toEqual([{ a: 1 }]);
  });

  it('결과가 없으면 items가 빈 문자열로 온다', () => {
    expect(unwrapItems(ok(''))).toEqual([]);
  });

  it('결과 코드가 00이 아니면 오류', () => {
    const failed = { response: { header: { resultCode: '30', resultMsg: 'SERVICE KEY IS NOT REGISTERED ERROR.' } } };
    expect(() => unwrapItems(failed)).toThrow(TransitError);
  });

  it('형식이 다르면 오류', () => {
    expect(() => unwrapItems({})).toThrow(TransitError);
  });
});

describe('createTagoProvider', () => {
  const here = { lat: 36.35, lng: 127.38 };

  it('주변 정류장을 가까운 순으로 돌려주고 거리를 계산한다', async () => {
    const calls: string[] = [];
    const provider = createTagoProvider(
      'https://relay.example/',
      fakeFetch(
        {
          nearbyStops: ok({
            item: [
              { nodeid: 'DJB2', nodenm: '먼 정류장', citycode: 25, gpslati: 36.36, gpslong: 127.38 },
              { nodeid: 'DJB1', nodenm: '가까운 정류장', citycode: 25, gpslati: 36.3501, gpslong: 127.38 },
            ],
          }),
        },
        calls,
      ),
    );
    const stops = await provider.nearbyStops(here);
    expect(stops.map((s) => s.id)).toEqual(['DJB1', 'DJB2']);
    expect(stops[0].cityCode).toBe('25');
    expect(stops[0].distanceM).toBeLessThan(20);
    expect(calls[0]).toBe('https://relay.example/api/tago?op=nearbyStops&gpsLati=36.35&gpsLong=127.38');
  });

  it('정류장의 노선에 가장 빠른 도착 정보를 붙이고 빨리 오는 순으로 정렬한다', async () => {
    const provider = createTagoProvider(
      'https://relay.example',
      fakeFetch({
        routesAtStop: ok({
          item: [
            { routeid: 'R1', routeno: 102, routetp: '간선버스', endnodenm: '종점A' },
            { routeid: 'R2', routeno: '급행1', routetp: '급행버스' },
            { routeid: 'R3', routeno: 5, routetp: '마을버스' },
          ],
        }),
        arrivals: ok({
          item: [
            { routeid: 'R1', routeno: 102, routetp: '간선버스', arrprevstationcnt: 6, arrtime: 600 },
            { routeid: 'R1', routeno: 102, routetp: '간선버스', arrprevstationcnt: 2, arrtime: 180 },
            { routeid: 'R2', routeno: '급행1', routetp: '급행버스', arrprevstationcnt: 1, arrtime: 60 },
          ],
        }),
      }),
    );
    const rows = await provider.routesAtStop({ id: 'DJB1', name: 'x', cityCode: '25', lat: 0, lng: 0 });
    expect(rows.map((r) => r.route.no)).toEqual(['급행1', '102', '5']);
    expect(rows[1].arrival?.etaSec).toBe(180);
    expect(rows[2].arrival).toBeUndefined();
  });

  it('노선 정류장을 순서대로 정렬한다', async () => {
    const provider = createTagoProvider(
      'https://relay.example',
      fakeFetch({
        routeStops: ok({
          item: [
            { nodeid: 'B', nodenm: '둘째', nodeord: 2, gpslati: 36.2, gpslong: 127.2 },
            { nodeid: 'A', nodenm: '첫째', nodeord: 1, gpslati: 36.1, gpslong: 127.1 },
          ],
        }),
      }),
    );
    const stops = await provider.routeStops({ id: 'R1', no: '102', type: '간선버스', cityCode: '25' });
    expect(stops.map((s) => s.name)).toEqual(['첫째', '둘째']);
  });

  it('중계 서버가 오류를 돌려주면 TransitError', async () => {
    const provider = createTagoProvider('https://relay.example', async () => ({
      ok: false,
      status: 502,
      json: async () => ({}),
    }));
    await expect(provider.nearbyStops(here)).rejects.toThrow(TransitError);
  });
});
