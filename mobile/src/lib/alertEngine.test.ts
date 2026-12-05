import { describe, expect, it } from 'vitest';

import { alertStopIndex, evaluate, initialProgress, type TripPlan, type TripProgress } from './alertEngine';
import { distanceM, pathLengthM, projectOnSegment } from './geo';
import { SAMPLE_ROUTE_STOPS } from './transit/sample';
import type { LatLng } from './transit/types';

const stops = SAMPLE_ROUTE_STOPS;

/** 정류장 a와 b 사이를 t(0~1)만큼 간 지점. */
function between(a: number, b: number, t: number): LatLng {
  return {
    lat: stops[a].lat + (stops[b].lat - stops[a].lat) * t,
    lng: stops[a].lng + (stops[b].lng - stops[a].lng) * t,
  };
}

/** 위치를 차례로 넣어 마지막 진행 상황을 얻는다. */
function ride(plan: TripPlan, positions: LatLng[]): TripProgress[] {
  const history: TripProgress[] = [];
  let progress = initialProgress(plan);
  for (const position of positions) {
    progress = evaluate(plan, position, progress);
    history.push(progress);
  }
  return history;
}

describe('geo', () => {
  it('서울 시청에서 서울역까지 직선 거리는 약 1.3km', () => {
    const d = distanceM(stops[0], stops[1]);
    expect(d).toBeGreaterThan(1200);
    expect(d).toBeLessThan(1400);
  });

  it('선분 가운데 점은 t가 0.5이고 거리는 0에 가깝다', () => {
    const p = projectOnSegment(between(0, 1, 0.5), stops[0], stops[1]);
    expect(p.t).toBeCloseTo(0.5, 2);
    expect(p.distanceM).toBeLessThan(1);
  });

  it('경로 길이는 구간 거리의 합', () => {
    const sum = distanceM(stops[0], stops[1]) + distanceM(stops[1], stops[2]);
    expect(pathLengthM(stops, 0, 2)).toBeCloseTo(sum, 6);
  });
});

describe('alertEngine', () => {
  // 시청앞(0) 탑승, 삼각지역(5) 하차.
  const plan: TripPlan = { stops, boardIndex: 0, destIndex: 5, alertBefore: 1 };

  it('한 정거장 전 설정이면 용산경찰서(4)가 알림 정류장', () => {
    expect(alertStopIndex(plan)).toBe(4);
    expect(alertStopIndex({ ...plan, alertBefore: 2 })).toBe(3);
    expect(alertStopIndex({ ...plan, alertBefore: 3 })).toBe(2);
  });

  it('출발 직후에는 알리지 않는다', () => {
    const [p] = ride(plan, [between(0, 1, 0.1)]);
    expect(p.shouldAlert).toBe(false);
    expect(p.remainingStops).toBe(5);
  });

  it('알림 정류장 전까지는 조용하다가, 지나면 알린다', () => {
    const history = ride(plan, [
      between(0, 1, 0.5),
      between(1, 2, 0.5),
      between(2, 3, 0.5),
      between(3, 4, 0.2),
      between(3, 4, 0.99), // 용산경찰서 도착
      between(4, 5, 0.2),
    ]);
    expect(history.slice(0, 4).map((p) => p.shouldAlert)).toEqual([false, false, false, false]);
    expect(history[4].shouldAlert).toBe(true);
    expect(history[4].remainingStops).toBe(1);
    expect(history[5].shouldAlert).toBe(true);
  });

  it('두 정거장 전 설정이면 더 일찍 알린다', () => {
    const early: TripPlan = { ...plan, alertBefore: 2 };
    const history = ride(early, [between(1, 2, 0.5), between(2, 3, 0.99)]);
    expect(history[0].shouldAlert).toBe(false);
    expect(history[1].shouldAlert).toBe(true);
    expect(history[1].remainingStops).toBe(2);
  });

  it('GPS가 뒤로 튀어도 진행은 되돌아가지 않는다', () => {
    const history = ride(plan, [between(2, 3, 0.5), between(0, 1, 0.5)]);
    expect(history[1].currentIndex).toBe(history[0].currentIndex);
  });

  it('한 번 알리면 계속 알림 상태다', () => {
    const history = ride(plan, [between(4, 5, 0.3), between(4, 5, 0.1)]);
    expect(history.every((p) => p.shouldAlert)).toBe(true);
  });

  it('정류장 판정을 놓쳐도 남은 거리가 짧으면 알린다', () => {
    // 삼각지역(5) → 녹사평역(6)은 구간이 길다. 세 정거장 전 설정에서도 도착 직전에는 울려야 한다.
    const longLeg: TripPlan = { stops, boardIndex: 5, destIndex: 6, alertBefore: 1 };
    const history = ride(longLeg, [between(5, 6, 0.2), between(5, 6, 0.9)]);
    expect(history[0].shouldAlert).toBe(false);
    expect(history[1].shouldAlert).toBe(true);
  });

  it('바로 다음 정류장에서 내리는 여정은 절반쯤에서 알린다', () => {
    const next: TripPlan = { stops, boardIndex: 0, destIndex: 1, alertBefore: 1 };
    const history = ride(next, [between(0, 1, 0.2), between(0, 1, 0.6)]);
    expect(history[0].shouldAlert).toBe(false);
    expect(history[1].shouldAlert).toBe(true);
  });

  it('하차 정류장에 도착하면 남은 정류장이 0', () => {
    const history = ride(plan, [stops[1], stops[2], stops[3], stops[4], stops[5]]);
    expect(history[4].remainingStops).toBe(0);
    expect(history[4].remainingM).toBe(0);
  });

  it('GPS가 여러 정류장 동안 끊겼다 잡혀도 따라잡아 알린다', () => {
    const history = ride(plan, [between(0, 1, 0.3), between(4, 5, 0.5)]);
    expect(history[0].shouldAlert).toBe(false);
    expect(history[1].currentIndex).toBe(4);
    expect(history[1].shouldAlert).toBe(true);
  });

  it('노선에서 조금 벗어난 위치는 가까운 구간으로 판정한다', () => {
    const off = between(1, 2, 0.5);
    const [p] = ride(plan, [between(0, 1, 0.9), { lat: off.lat, lng: off.lng + 0.0008 }]).slice(-1);
    expect(p.currentIndex).toBe(1);
    expect(p.shouldAlert).toBe(false);
  });
});
