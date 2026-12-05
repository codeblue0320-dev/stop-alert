import { describe, expect, it } from 'vitest';

import { createTagoProvider, mergeSharedStops, unwrapItems } from './tago';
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

describe('mergeSharedStops', () => {
  // 2026-12-06 대전역 주변 실제 응답에서 가져온 값.
  const stop = (id: string, cityCode: string, no: string, lat: number, lng: number) => ({
    id,
    name: '대전역',
    cityCode,
    no,
    lat,
    lng,
  });
  const real = [
    stop('DJB8001417', '25', '12410', 36.33195, 127.43239),
    stop('DJB8001418', '25', '12400', 36.33254, 127.43213),
    stop('GRB8001418', '34070', '12400', 36.33254, 127.43213),
    stop('CJB270000883', '33010', '1160', 36.33285421, 127.43204193),
    stop('DJB8007412', '25', '14730', 36.332798, 127.43198),
    stop('SJB183002358', '12', '14730', 36.332798, 127.43197),
    stop('DJB8001419', '25', '12390', 36.332737, 127.431725),
  ];

  it('같은 자리의 다른 지역 정류장은 하나로 합치고 ID를 남긴다', () => {
    const merged = mergeSharedStops(real);
    expect(merged.map((s) => s.id)).toEqual(['DJB8001417', 'DJB8001418', 'DJB8007412', 'DJB8001419']);
    expect(merged[1].aliases).toEqual([{ id: 'GRB8001418', cityCode: '34070' }]);
  });

  it('좌표가 8m 어긋난 청주 등록분도 합치되, 이름표는 대전 것을 쓴다', () => {
    const merged = mergeSharedStops(real);
    expect(merged[2].no).toBe('14730');
    expect(merged[2].aliases).toEqual([
      { id: 'CJB270000883', cityCode: '33010' },
      { id: 'SJB183002358', cityCode: '12' },
    ]);
  });

  it('같은 지역의 이름 같은 정류장은 가까워도 합치지 않는다', () => {
    const merged = mergeSharedStops(real);
    expect(merged.filter((s) => s.cityCode === '25')).toHaveLength(4);
  });

  it('이름이 다르면 합치지 않는다', () => {
    const other = { ...stop('GRB1', '34070', '12410', 36.33195, 127.43239), name: '대전역네거리' };
    expect(mergeSharedStops([real[0], other])).toHaveLength(2);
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

  it('다른 지역 버스도 서는 정류장이면 그 지역의 노선까지 합쳐서 보여 준다', async () => {
    const calls: string[] = [];
    const fetcher = async (url: string) => {
      calls.push(url);
      const query = new URL(url).searchParams;
      const city = query.get('cityCode');
      if (query.get('op') === 'arrivals') return { ok: true, status: 200, json: async () => ok('') };
      const item =
        city === '25'
          ? [{ routeid: 'DJB30300144', routeno: 622, routetp: '간선버스', startnodenm: '비래동', endnodenm: '서대전역' }]
          : { routeid: 'GRB69690116', routeno: 2002, routetp: '광역버스', startnodenm: '대전역동광장', endnodenm: '신도안아파트' };
      return { ok: true, status: 200, json: async () => ok({ item }) };
    };
    const provider = createTagoProvider('https://relay.example', fetcher);
    const rows = await provider.routesAtStop({
      id: 'DJB8001418',
      name: '대전역',
      cityCode: '25',
      lat: 36.33254,
      lng: 127.43213,
      aliases: [{ id: 'GRB8001418', cityCode: '34070' }],
    });
    expect(rows.map((row) => [row.route.no, row.route.cityCode])).toEqual([
      ['622', '25'],
      ['2002', '34070'],
    ]);
    expect(calls.some((url) => url.includes('nodeid=GRB8001418') && url.includes('cityCode=34070'))).toBe(true);
  });

  it('같은 버스가 두 지역에 등록돼 있으면 한 번만 보여 준다', async () => {
    const fetcher = async (url: string) => {
      const query = new URL(url).searchParams;
      if (query.get('op') === 'arrivals') return { ok: true, status: 200, json: async () => ok('') };
      const routeid = query.get('cityCode') === '25' ? 'DJB30300140' : 'GRB69690116';
      return { ok: true, status: 200, json: async () => ok({ item: { routeid, routeno: 2002, routetp: '광역버스' } }) };
    };
    const provider = createTagoProvider('https://relay.example', fetcher);
    const rows = await provider.routesAtStop({
      id: 'DJB8001418',
      name: '대전역',
      cityCode: '25',
      lat: 36.33254,
      lng: 127.43213,
      aliases: [{ id: 'GRB8001418', cityCode: '34070' }],
    });
    expect(rows.map((row) => row.route.id)).toEqual(['DJB30300140']);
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
