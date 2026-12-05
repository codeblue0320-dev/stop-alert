import { distanceM } from './geo';
import type { RouteStop, Stop } from './transit/types';

/** 정류장 ID가 맞지 않을 때, 이 거리 안의 가장 가까운 정류장을 탑승 정류장으로 본다(m). */
const MATCH_RADIUS_M = 150;

/**
 * 노선의 정류장 목록에서 탑승 정류장의 위치를 찾는다.
 * 못 찾으면 -1.
 */
export function findBoardIndex(routeStops: RouteStop[], stop: Stop): number {
  const byId = routeStops.findIndex((candidate) => candidate.id === stop.id);
  if (byId !== -1) return byId;

  let nearest = -1;
  let nearestM = MATCH_RADIUS_M;
  routeStops.forEach((candidate, index) => {
    const d = distanceM(candidate, stop);
    if (d <= nearestM) {
      nearest = index;
      nearestM = d;
    }
  });
  return nearest;
}
