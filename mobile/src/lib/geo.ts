import type { LatLng } from './transit/types';

const EARTH_RADIUS_M = 6_371_000;
const toRad = (deg: number) => (deg * Math.PI) / 180;

/** 두 좌표 사이의 직선 거리(m). */
export function distanceM(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export interface SegmentProjection {
  /** 선분 위에서의 위치. 0이면 시작점, 1이면 끝점. */
  t: number;
  /** 점에서 선분까지의 거리(m). */
  distanceM: number;
}

/**
 * 점 p를 선분 a→b에 내린 수선의 발을 구한다.
 * 정류장 간격(수백 m~수 km)에서는 평면 근사로 충분하다.
 */
export function projectOnSegment(p: LatLng, a: LatLng, b: LatLng): SegmentProjection {
  const cosLat = Math.cos(toRad((a.lat + b.lat) / 2));
  const x = (v: LatLng) => toRad(v.lng) * cosLat * EARTH_RADIUS_M;
  const y = (v: LatLng) => toRad(v.lat) * EARTH_RADIUS_M;
  const ax = x(a);
  const ay = y(a);
  const dx = x(b) - ax;
  const dy = y(b) - ay;
  const lenSq = dx * dx + dy * dy;
  const raw = lenSq === 0 ? 0 : ((x(p) - ax) * dx + (y(p) - ay) * dy) / lenSq;
  const t = Math.max(0, Math.min(1, raw));
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  return { t, distanceM: Math.hypot(x(p) - cx, y(p) - cy) };
}

/** 정류장 목록을 따라 from번째부터 to번째까지의 경로 길이(m). */
export function pathLengthM(points: LatLng[], from: number, to: number): number {
  let total = 0;
  for (let i = from; i < to; i += 1) {
    total += distanceM(points[i], points[i + 1]);
  }
  return total;
}
