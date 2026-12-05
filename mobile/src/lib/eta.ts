import { pathLengthM } from './geo';
import type { LatLng } from './transit/types';

/** 시내버스 평균 주행 속도 가정(km/h). 실측으로 조정한다. */
const AVERAGE_SPEED_KMH = 20;
/** 정류장마다 서는 시간 가정(초). */
const DWELL_SEC = 20;

/** 정류장 목록의 from번째에서 to번째까지 걸리는 시간 추정(초). */
export function estimateTravelSec(points: LatLng[], from: number, to: number): number {
  if (to <= from) return 0;
  const meters = pathLengthM(points, from, to);
  const driving = meters / ((AVERAGE_SPEED_KMH * 1000) / 3600);
  return Math.round(driving + DWELL_SEC * (to - from));
}

/** 노선을 따라 남은 거리와 남은 정류장 수로 걸리는 시간을 추정한다(초). 정류장 사이를 달리는 중에도 줄어든다. */
export function estimateRemainingSec(remainingM: number, remainingStops: number): number {
  const driving = Math.max(0, remainingM) / ((AVERAGE_SPEED_KMH * 1000) / 3600);
  return Math.round(driving + DWELL_SEC * Math.max(0, remainingStops));
}

/** 초를 "약 N분"에 쓸 분 단위로 바꾼다. 최소 1분. */
export function toMinutes(seconds: number): number {
  return Math.max(1, Math.round(seconds / 60));
}

/** 지금부터 seconds초 뒤의 시각을 "HH:MM"으로 만든다. */
export function clockAfter(seconds: number, now: Date = new Date()): string {
  const at = new Date(now.getTime() + seconds * 1000);
  const hh = String(at.getHours()).padStart(2, '0');
  const mm = String(at.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}
