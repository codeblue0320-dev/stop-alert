import type { TripPlan } from '@/lib/alertEngine';
import { applyPosition, beginTrip, endTrip, raiseAlert, resumeTrip, type TripMeta } from '@/lib/tripRuntime';

import type { AlarmReadiness } from './alarm';

/** 웹 미리보기용. 실제 위치 추적 없이 탑승 상태만 관리한다. 진행은 시험 주행으로 확인한다. */

export type StartResult =
  | { ok: true; readiness: AlarmReadiness }
  | { ok: false; reason: 'location-denied' | 'notifications-denied' | 'failed'; message: string };

export async function startTracking(plan: TripPlan, meta: TripMeta): Promise<StartResult> {
  beginTrip(plan, meta);
  return { ok: true, readiness: { notifications: true, fullScreen: true, exactAlarm: true, batteryOptimized: false } };
}

let testTimer: ReturnType<typeof setTimeout> | undefined;

export async function stopTracking(): Promise<void> {
  clearTimeout(testTimer);
  endTrip();
}

export async function dismissAlert(): Promise<'resumed' | 'ended'> {
  if (resumeTrip()) return 'resumed';
  await stopTracking();
  return 'ended';
}

/** 웹에는 기기 알람이 없으므로, 같은 시간 뒤에 알림 화면으로 넘어가기만 한다. */
export async function scheduleTestAlarm(delayMs: number): Promise<boolean> {
  clearTimeout(testTimer);
  testTimer = setTimeout(() => raiseAlert(undefined, true), delayMs);
  return true;
}

export async function injectTestPosition(position: { lat: number; lng: number }): Promise<void> {
  applyPosition(position);
}
