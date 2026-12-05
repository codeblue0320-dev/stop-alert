import { distanceM } from '../geo';
import {
  TransitError,
  type Arrival,
  type BusPosition,
  type LatLng,
  type RouteAtStop,
  type RouteRef,
  type RouteStop,
  type Stop,
  type TransitProvider,
} from './types';

/**
 * 국토교통부 TAGO 버스 API 공급자.
 * 앱은 인증키를 갖지 않고, 중계 서버(server/)를 거쳐 호출한다.
 */

type Fetcher = (url: string) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

type Item = Record<string, unknown>;

/**
 * TAGO 응답에서 item 목록을 꺼낸다.
 * 결과가 없으면 items가 빈 문자열, 하나면 객체, 여러 개면 배열로 온다.
 */
export function unwrapItems(payload: unknown): Item[] {
  const response = (payload as { response?: Item } | null)?.response;
  if (!response) {
    throw new TransitError('TAGO 응답 형식이 예상과 다릅니다.');
  }
  const header = response.header as Item | undefined;
  const code = header?.resultCode === undefined ? undefined : String(header.resultCode);
  if (code !== undefined && code !== '00') {
    throw new TransitError(String(header?.resultMsg ?? 'TAGO 요청이 실패했습니다.'), code);
  }
  const items = (response.body as Item | undefined)?.items;
  if (!items || typeof items !== 'object') return [];
  const item = (items as Item).item;
  if (Array.isArray(item)) return item as Item[];
  return item && typeof item === 'object' ? [item as Item] : [];
}

/** 이름이 같고 지역이 다른 두 정류장이 이 거리 안이면 같은 정류장으로 본다(m). */
const SAME_STOP_RADIUS_M = 10;

/**
 * 같은 자리의 정류장이 지역마다 따로 등록돼 여러 번 나오는 것을 하나로 합친다.
 * 이름이 같고 지역이 다르며, 정류장 번호가 같거나 좌표가 거의 같을 때만 합친다.
 * 같은 지역의 정류장끼리는 합치지 않는다(길 건너편이나 옆 승강장은 서로 다른 정류장이다).
 * 합친 정류장의 이름표(번호, ID)는 이 근처에 정류장이 가장 많은 지역, 곧 지금 있는 지역의 것을 쓴다.
 * 가까운 순으로 정렬된 목록을 받는다.
 */
export function mergeSharedStops(stops: Stop[]): Stop[] {
  const perCity = new Map<string, number>();
  for (const stop of stops) perCity.set(stop.cityCode, (perCity.get(stop.cityCode) ?? 0) + 1);
  const localCity = [...perCity.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];

  const merged: Stop[] = [];
  for (const stop of stops) {
    const hostIndex = merged.findIndex((candidate) => {
      if (candidate.name !== stop.name) return false;
      const cities = [candidate.cityCode, ...(candidate.aliases ?? []).map((alias) => alias.cityCode)];
      if (cities.includes(stop.cityCode)) return false;
      const sameNo = candidate.no !== undefined && candidate.no !== '' && candidate.no === stop.no;
      return sameNo || distanceM(candidate, stop) <= SAME_STOP_RADIUS_M;
    });
    if (hostIndex === -1) {
      merged.push({ ...stop });
      continue;
    }
    const host = merged[hostIndex];
    if (stop.cityCode === localCity && host.cityCode !== localCity) {
      // 지금 있는 지역의 정류장이 대표가 되고, 먼저 들어와 있던 쪽은 딸린 정보가 된다. 목록의 자리는 그대로 둔다.
      merged[hostIndex] = {
        ...stop,
        distanceM: host.distanceM,
        aliases: [{ id: host.id, cityCode: host.cityCode }, ...(host.aliases ?? [])],
      };
    } else {
      host.aliases = [...(host.aliases ?? []), { id: stop.id, cityCode: stop.cityCode }];
    }
  }
  return merged;
}

const str = (value: unknown): string => (value === undefined || value === null ? '' : String(value));
const num = (value: unknown): number => Number(value);

export function createTagoProvider(relayBaseUrl: string, fetcher: Fetcher = fetch): TransitProvider {
  const base = relayBaseUrl.replace(/\/+$/, '');

  async function call(op: string, params: Record<string, string | number>): Promise<Item[]> {
    const query = new URLSearchParams({ op });
    for (const [key, value] of Object.entries(params)) query.set(key, String(value));
    const res = await fetcher(`${base}/api/tago?${query.toString()}`);
    if (!res.ok) {
      throw new TransitError(`중계 서버 응답 오류 (${res.status})`, String(res.status));
    }
    return unwrapItems(await res.json());
  }

  function toArrival(item: Item): Arrival {
    return {
      routeId: str(item.routeid),
      routeNo: str(item.routeno),
      routeType: str(item.routetp),
      stopsAway: num(item.arrprevstationcnt),
      etaSec: num(item.arrtime),
    };
  }

  return {
    async nearbyStops(position: LatLng): Promise<Stop[]> {
      const items = await call('nearbyStops', { gpsLati: position.lat, gpsLong: position.lng });
      const stops = items
        .map((item) => {
          const stop: Stop = {
            id: str(item.nodeid),
            name: str(item.nodenm),
            cityCode: str(item.citycode),
            lat: num(item.gpslati),
            lng: num(item.gpslong),
            no: item.nodeno === undefined ? undefined : str(item.nodeno),
          };
          return { ...stop, distanceM: Math.round(distanceM(position, stop)) };
        })
        .sort((a, b) => a.distanceM - b.distanceM);
      return mergeSharedStops(stops);
    },

    async routesAtStop(stop: Stop): Promise<RouteAtStop[]> {
      // 한 지역의 등록 정보로 그 정류장의 노선과 도착 정보를 받는다.
      const load = async (source: { id: string; cityCode: string }): Promise<RouteAtStop[]> => {
        const [routeItems, arrivalItems] = await Promise.all([
          call('routesAtStop', { cityCode: source.cityCode, nodeid: source.id }),
          // 도착 정보는 없어도 노선은 고를 수 있어야 하므로, 실패하면 빈 목록으로 둔다.
          call('arrivals', { cityCode: source.cityCode, nodeId: source.id }).catch((): Item[] => []),
        ]);

        // 같은 노선의 버스가 여러 대면 가장 빨리 오는 한 대만 남긴다.
        const soonest = new Map<string, Arrival>();
        for (const arrival of arrivalItems.map(toArrival)) {
          const known = soonest.get(arrival.routeId);
          if (!known || arrival.etaSec < known.etaSec) soonest.set(arrival.routeId, arrival);
        }

        return routeItems.map((item): RouteAtStop => {
          const route: RouteRef = {
            id: str(item.routeid),
            no: str(item.routeno),
            type: str(item.routetp),
            cityCode: source.cityCode,
            startName: item.startnodenm === undefined ? undefined : str(item.startnodenm),
            endName: item.endnodenm === undefined ? undefined : str(item.endnodenm),
          };
          return { route, arrival: soonest.get(route.id) };
        });
      };

      // 다른 지역 버스도 서는 정류장이면 그 지역의 노선까지 함께 보여 준다.
      // 다른 지역 쪽 조회가 실패해도 이 정류장의 노선은 보여 준다.
      const [own, ...others] = await Promise.all([
        load(stop),
        ...(stop.aliases ?? []).map((alias) => load(alias).catch((): RouteAtStop[] => [])),
      ]);

      // 같은 버스가 지역마다 다른 노선 ID로 등록돼 있기도 하다(예: 대전역의 2002번).
      // 번호와 유형이 같으면 한 번만 보여 주고, 이 정류장 쪽 등록분을 남긴다.
      const seen = new Set<string>();
      return [...own, ...others.flat()]
        .filter((row) => {
          const keys = [row.route.id, `${row.route.no}|${row.route.type}`];
          if (keys.some((key) => seen.has(key))) return false;
          keys.forEach((key) => seen.add(key));
          return true;
        })
        .sort((a, b) => (a.arrival?.etaSec ?? Infinity) - (b.arrival?.etaSec ?? Infinity));
    },

    async routeStops(route: RouteRef): Promise<RouteStop[]> {
      const items = await call('routeStops', { cityCode: route.cityCode, routeId: route.id });
      return items
        .map((item) => ({
          id: str(item.nodeid),
          name: str(item.nodenm),
          order: num(item.nodeord),
          lat: num(item.gpslati),
          lng: num(item.gpslong),
        }))
        .sort((a, b) => a.order - b.order);
    },

    async busPositions(route: RouteRef): Promise<BusPosition[]> {
      const items = await call('busPositions', { cityCode: route.cityCode, routeId: route.id });
      return items.map((item) => ({
        vehicleNo: str(item.vehicleno),
        stopOrder: num(item.nodeord),
        stopId: str(item.nodeid),
        stopName: str(item.nodenm),
        lat: item.gpslati === undefined ? undefined : num(item.gpslati),
        lng: item.gpslong === undefined ? undefined : num(item.gpslong),
      }));
    },
  };
}
