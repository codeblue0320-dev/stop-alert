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
      return items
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
    },

    async routesAtStop(stop: Stop): Promise<RouteAtStop[]> {
      const [routeItems, arrivalItems] = await Promise.all([
        call('routesAtStop', { cityCode: stop.cityCode, nodeid: stop.id }),
        call('arrivals', { cityCode: stop.cityCode, nodeId: stop.id }),
      ]);

      // 같은 노선의 버스가 여러 대면 가장 빨리 오는 한 대만 남긴다.
      const soonest = new Map<string, Arrival>();
      for (const arrival of arrivalItems.map(toArrival)) {
        const known = soonest.get(arrival.routeId);
        if (!known || arrival.etaSec < known.etaSec) soonest.set(arrival.routeId, arrival);
      }

      return routeItems
        .map((item): RouteAtStop => {
          const route: RouteRef = {
            id: str(item.routeid),
            no: str(item.routeno),
            type: str(item.routetp),
            cityCode: stop.cityCode,
            startName: item.startnodenm === undefined ? undefined : str(item.startnodenm),
            endName: item.endnodenm === undefined ? undefined : str(item.endnodenm),
          };
          return { route, arrival: soonest.get(route.id) };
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
