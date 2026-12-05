import type { LatLng, RouteAtStop, RouteRef, RouteStop, Stop, TransitProvider } from './types';

/**
 * 예시 데이터 공급자. 중계 서버 주소가 설정되지 않았을 때 쓴다.
 * 정류장 이름, 좌표, 노선, 시간은 화면 확인용 예시이며 실제와 다르다.
 */

export const SAMPLE_POSITION: LatLng = { lat: 37.5665, lng: 126.9772 };

const CITY = 'sample';

const STOPS: Stop[] = [
  { id: 's1', name: '시청앞.덕수궁', direction: '서울역 방면', no: '02-286', cityCode: CITY, lat: 37.5663, lng: 126.9769, distanceM: 85 },
  { id: 's2', name: '시청앞.덕수궁', direction: '광화문 방면', no: '02-287', cityCode: CITY, lat: 37.5668, lng: 126.9765, distanceM: 110 },
  { id: 's3', name: '서울시청.서소문청사', direction: '충정로 방면', no: '02-140', cityCode: CITY, lat: 37.5651, lng: 126.9751, distanceM: 240 },
  { id: 's4', name: '프레스센터', direction: '종로 방면', no: '01-229', cityCode: CITY, lat: 37.5677, lng: 126.9779, distanceM: 310 },
];

const ROUTES: RouteAtStop[] = [
  {
    route: { id: 'r172', no: '172', type: '간선버스', cityCode: CITY, endName: '삼각지 · 이태원' },
    arrival: { routeId: 'r172', routeNo: '172', routeType: '간선버스', stopsAway: 1, etaSec: 120 },
  },
  {
    route: { id: 'r472', no: '472', type: '간선버스', cityCode: CITY, endName: '한남동 · 압구정' },
    arrival: { routeId: 'r472', routeNo: '472', routeType: '간선버스', stopsAway: 3, etaSec: 300 },
  },
  {
    route: { id: 'r1711', no: '1711', type: '지선버스', cityCode: CITY, endName: '공덕 · 마포' },
    arrival: { routeId: 'r1711', routeNo: '1711', routeType: '지선버스', stopsAway: 4, etaSec: 480 },
  },
  {
    route: { id: 'r9701', no: '9701', type: '광역버스', cityCode: CITY, endName: '고양 · 일산' },
    arrival: { routeId: 'r9701', routeNo: '9701', routeType: '광역버스', stopsAway: 6, etaSec: 720 },
  },
];

export const SAMPLE_ROUTE_STOPS: RouteStop[] = [
  { id: 's1', name: '시청앞.덕수궁', order: 1, lat: 37.5663, lng: 126.9769 },
  { id: 'n2', name: '서울역버스환승센터', order: 2, lat: 37.5547, lng: 126.9723 },
  { id: 'n3', name: '숙대입구역', order: 3, lat: 37.5451, lng: 126.9719 },
  { id: 'n4', name: '남영역', order: 4, lat: 37.541, lng: 126.9716 },
  { id: 'n5', name: '용산경찰서', order: 5, lat: 37.5371, lng: 126.9722 },
  { id: 'n6', name: '삼각지역', order: 6, lat: 37.5347, lng: 126.9731 },
  { id: 'n7', name: '녹사평역', order: 7, lat: 37.5346, lng: 126.9866 },
  { id: 'n8', name: '이태원역', order: 8, lat: 37.5345, lng: 126.9944 },
];

export const sampleProvider: TransitProvider = {
  async nearbyStops(): Promise<Stop[]> {
    return STOPS;
  },
  async routesAtStop(): Promise<RouteAtStop[]> {
    return ROUTES;
  },
  async routeStops(_route: RouteRef): Promise<RouteStop[]> {
    return SAMPLE_ROUTE_STOPS;
  },
  async busPositions() {
    return [];
  },
};
