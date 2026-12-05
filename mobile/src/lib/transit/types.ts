/** 좌표 한 점 (WGS84). */
export interface LatLng {
  lat: number;
  lng: number;
}

/** 버스 정류장. */
export interface Stop extends LatLng {
  id: string;
  name: string;
  /** TAGO 도시코드. 예시 데이터에서는 'sample'. */
  cityCode: string;
  /** 정류장 번호(있을 때만). */
  no?: string;
  /** 방면 안내 문구(있을 때만). */
  direction?: string;
  /** 현재 위치에서의 거리(m). 주변 정류장 조회 결과에만 들어 있다. */
  distanceM?: number;
  /**
   * 같은 자리의 정류장을 다른 지역 버스가 다른 ID로 쓰는 경우의 그 ID들.
   * 예: 대전역 정류장은 대전 버스와 계룡 버스가 각자 다른 ID로 등록해 두었다.
   */
  aliases?: StopAlias[];
}

/** 같은 정류장의 다른 지역 등록 정보. */
export interface StopAlias {
  id: string;
  cityCode: string;
}

/** 버스 노선. */
export interface RouteRef {
  id: string;
  /** 노선 번호. 예: "172". */
  no: string;
  /** 노선 유형. 예: "간선버스". */
  type: string;
  cityCode: string;
  startName?: string;
  endName?: string;
}

/** 노선이 지나는 정류장 하나. order는 노선 안에서의 순서. */
export interface RouteStop extends LatLng {
  id: string;
  name: string;
  order: number;
}

/** 정류장에 곧 도착하는 버스 한 대. */
export interface Arrival {
  routeId: string;
  routeNo: string;
  routeType: string;
  /** 몇 정거장 전에 있는지. */
  stopsAway: number;
  /** 도착까지 남은 시간(초). */
  etaSec: number;
}

/** 운행 중인 버스 한 대의 위치. */
export interface BusPosition {
  vehicleNo: string;
  /** 가장 최근에 지난 정류장의 노선 내 순서. */
  stopOrder: number;
  stopId: string;
  stopName: string;
  lat?: number;
  lng?: number;
}

/** 정류장에 서는 노선과, 그 노선의 가장 빠른 도착 정보. */
export interface RouteAtStop {
  route: RouteRef;
  arrival?: Arrival;
}

/**
 * 교통 데이터 공급자.
 * 지역마다 API가 달라도 화면 코드는 이 인터페이스만 본다.
 */
export interface TransitProvider {
  nearbyStops(position: LatLng): Promise<Stop[]>;
  routesAtStop(stop: Stop): Promise<RouteAtStop[]>;
  routeStops(route: RouteRef): Promise<RouteStop[]>;
  busPositions(route: RouteRef): Promise<BusPosition[]>;
}

export class TransitError extends Error {
  constructor(
    message: string,
    readonly code?: string,
  ) {
    super(message);
    this.name = 'TransitError';
  }
}
