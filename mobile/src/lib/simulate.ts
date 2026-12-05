import type { LatLng, RouteStop } from './transit/types';

/**
 * 시험 주행용. 정류장 목록 위의 위치를 "정류장 번호 + 구간 진행률"로 받아 좌표로 바꾼다.
 * 예: 2.5는 stops[2]와 stops[3]의 가운데.
 */
export function pointAlong(stops: RouteStop[], position: number): LatLng {
  const clamped = Math.max(0, Math.min(stops.length - 1, position));
  const index = Math.min(Math.floor(clamped), stops.length - 2);
  const t = clamped - index;
  const a = stops[index];
  const b = stops[index + 1];
  return { lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t };
}
