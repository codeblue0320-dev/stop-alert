import { afterEach, describe, expect, it } from 'vitest';

import type { TripPlan } from './alertEngine';
import { pointAlong } from './simulate';
import { SAMPLE_ROUTE_STOPS } from './transit/sample';
import {
  applyPosition,
  beginTrip,
  endTrip,
  getTrip,
  raiseAlert,
  resumeTrip,
  subscribeTrip,
  type TripSnapshot,
} from './tripRuntime';

const stops = SAMPLE_ROUTE_STOPS;
const plan: TripPlan = { stops, boardIndex: 0, destIndex: 5, alertBefore: 1 };
const meta = { routeNo: '172', destinationName: '삼각지역' };

afterEach(() => endTrip());

describe('tripRuntime', () => {
  it('탑승 전에는 위치를 받아도 아무 일도 없다', () => {
    expect(applyPosition(stops[3])).toBe(false);
    expect(getTrip().status).toBe('idle');
  });

  it('시작하면 추적 상태가 되고 남은 정류장이 채워진다', () => {
    beginTrip(plan, meta);
    const trip = getTrip();
    expect(trip.status).toBe('tracking');
    expect(trip.progress?.remainingStops).toBe(5);
    expect(trip.meta?.destinationName).toBe('삼각지역');
  });

  it('알림 조건이 처음 충족될 때 한 번만 true를 돌려준다', () => {
    beginTrip(plan, meta);
    const fired: boolean[] = [];
    for (let s = 0.5; s <= 5; s += 0.5) fired.push(applyPosition(pointAlong(stops, s), 1000));
    expect(fired.filter(Boolean)).toHaveLength(1);
    // 용산경찰서(4번)에 도착하는 순간이다. 0.5씩 8번째 위치.
    expect(fired.indexOf(true)).toBe(7);
    expect(getTrip().status).toBe('alerting');
  });

  it('구독자는 상태가 바뀔 때마다 새 값을 받는다', () => {
    const seen: TripSnapshot[] = [];
    const unsubscribe = subscribeTrip((s) => seen.push(s));
    beginTrip(plan, meta);
    applyPosition(pointAlong(stops, 1.5), 42);
    unsubscribe();
    applyPosition(pointAlong(stops, 2.5), 43);
    expect(seen.map((s) => s.status)).toEqual(['tracking', 'tracking']);
    expect(seen[1].lastFixAt).toBe(42);
    expect(seen[1].progress?.currentIndex).toBe(1);
  });

  it('끝내면 대기 상태로 돌아가고 이후 위치는 무시한다', () => {
    beginTrip(plan, meta);
    endTrip();
    expect(getTrip()).toEqual({ status: 'idle' });
    expect(applyPosition(stops[4])).toBe(false);
  });

  it('예비 알람이 울린 것을 알게 되면 알림 상태가 되고, 이후 위치로 다시 울리지 않는다', () => {
    beginTrip(plan, meta);
    raiseAlert();
    expect(getTrip().status).toBe('alerting');
    expect(getTrip().meta?.destinationName).toBe('삼각지역');
    expect(applyPosition(stops[4])).toBe(false);
  });

  it('앱이 꺼졌다 켜진 뒤에는 알림에 담긴 정보만으로 알림 상태를 만든다', () => {
    raiseAlert({ routeNo: '707', destinationName: '대전역' });
    expect(getTrip()).toEqual({ status: 'alerting', meta: { routeNo: '707', destinationName: '대전역' } });
  });

  it('탑승 정보도 알림 정보도 없으면 아무 일도 없다', () => {
    raiseAlert();
    expect(getTrip().status).toBe('idle');
  });

  it('시험 알림은 해제하면 추적으로 돌아가고, 그 뒤 실제 알림이 정상으로 울린다', () => {
    beginTrip(plan, meta);
    raiseAlert(undefined, true);
    expect(getTrip().status).toBe('alerting');
    expect(resumeTrip()).toBe(true);
    expect(getTrip().status).toBe('tracking');
    expect(getTrip().progress?.remainingStops).toBe(5);
    expect(applyPosition(stops[4])).toBe(true);
    expect(getTrip().status).toBe('alerting');
  });

  it('실제 알림은 추적으로 되돌릴 수 없다', () => {
    beginTrip(plan, meta);
    applyPosition(stops[4]);
    expect(resumeTrip()).toBe(false);
    expect(getTrip().status).toBe('alerting');
  });

  it('시험 알림이 울리는 사이에 실제 알림 조건이 되면 실제 알림으로 바뀐다', () => {
    beginTrip(plan, meta);
    raiseAlert(undefined, true);
    applyPosition(stops[4]);
    expect(resumeTrip()).toBe(false);
    expect(getTrip().status).toBe('alerting');
  });

  it('탑승 중이 아닐 때의 시험 알림은 되돌릴 탑승이 없다', () => {
    raiseAlert({ routeNo: '707', destinationName: '대전역' }, true);
    expect(resumeTrip()).toBe(false);
  });

  it('새 탑승을 시작하면 이전 알림 상태가 남지 않는다', () => {
    beginTrip(plan, meta);
    applyPosition(stops[4]);
    beginTrip({ ...plan, destIndex: 7 }, { routeNo: '172', destinationName: '이태원역' });
    expect(getTrip().status).toBe('tracking');
    expect(getTrip().progress?.shouldAlert).toBe(false);
  });
});
