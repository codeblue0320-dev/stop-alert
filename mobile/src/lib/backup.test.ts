import { describe, expect, it } from 'vitest';

import { initialProgress, type TripPlan } from './alertEngine';
import { backupAlarmTime, shouldReschedule } from './backup';
import { estimateTravelSec } from './eta';
import { SAMPLE_ROUTE_STOPS } from './transit/sample';

const stops = SAMPLE_ROUTE_STOPS;
const plan: TripPlan = { stops, boardIndex: 0, destIndex: 5, alertBefore: 1 };
const NOW = 1_800_000_000_000;

describe('backupAlarmTime', () => {
  it('출발 시점에는 도착 예상 시각의 2분 전', () => {
    const travel = estimateTravelSec(stops, 0, 5);
    expect(backupAlarmTime(initialProgress(plan), NOW)).toBe(NOW + (travel - 120) * 1000);
  });

  it('정류장 사이를 달리는 중에도 남은 거리만큼 앞당겨진다', () => {
    const start = initialProgress(plan);
    const moved = { ...start, remainingM: start.remainingM - 300 };
    expect(backupAlarmTime(moved, NOW)).toBeLessThan(backupAlarmTime(start, NOW));
  });

  it('예상 속도로 달리는 동안에는 시각이 그대로다', () => {
    const start = initialProgress(plan);
    // 시속 20km로 18초 동안 100m.
    const later = { ...start, remainingM: start.remainingM - 100 };
    expect(Math.abs(backupAlarmTime(later, NOW + 18_000) - backupAlarmTime(start, NOW))).toBeLessThan(1_000);
  });

  it('거의 다 왔어도 45초의 여유는 둔다', () => {
    const near = { ...initialProgress(plan), currentIndex: 5, remainingStops: 0, remainingM: 0 };
    expect(backupAlarmTime(near, NOW)).toBe(NOW + 45_000);
  });
});

describe('shouldReschedule', () => {
  it('걸어 둔 알람이 없으면 건다', () => {
    expect(shouldReschedule(undefined, NOW)).toBe(true);
  });

  it('차이가 작으면 다시 걸지 않는다', () => {
    expect(shouldReschedule(NOW, NOW + 14_000)).toBe(false);
    expect(shouldReschedule(NOW, NOW - 44_000)).toBe(false);
  });

  it('15초 이상 늦어지면 뒤로 미룬다', () => {
    expect(shouldReschedule(NOW, NOW + 15_000)).toBe(true);
  });

  it('45초 이상 일러지면 앞당긴다', () => {
    expect(shouldReschedule(NOW, NOW - 45_000)).toBe(true);
  });

  it('도착 직전에는 위치가 오는 동안 계속 뒤로 밀려 울리지 않는다', () => {
    const near = { ...initialProgress(plan), currentIndex: 5, remainingStops: 0, remainingM: 0 };
    let scheduled = backupAlarmTime(near, NOW);
    let fired = false;
    // 5초마다 위치가 들어오는 3분.
    for (let t = NOW + 5_000; t <= NOW + 180_000; t += 5_000) {
      if (t >= scheduled) fired = true;
      const next = backupAlarmTime(near, t);
      if (shouldReschedule(scheduled, next)) scheduled = next;
    }
    expect(fired).toBe(false);
    // 위치가 끊기면 45초 안에 울린다.
    expect(scheduled - (NOW + 180_000)).toBeLessThanOrEqual(45_000);
  });
});
