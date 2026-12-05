import type { TripMeta } from '@/lib/tripRuntime';

/** 웹 미리보기용. 알림과 진동이 없으므로 아무것도 하지 않는다. 화면 전환은 앱 안에서 처리된다. */

export interface AlarmReadiness {
  notifications: boolean;
  fullScreen: boolean;
  exactAlarm: boolean;
  batteryOptimized: boolean;
}

export async function prepareAlarm(): Promise<AlarmReadiness> {
  return { notifications: true, fullScreen: true, exactAlarm: true, batteryOptimized: false };
}

export async function openNotificationSettings(): Promise<void> {}

export async function openBatterySettings(): Promise<void> {}

export async function openExactAlarmSettings(): Promise<void> {}

export async function fireAlarm(_meta: TripMeta): Promise<void> {}

export function keepAlarmRinging(): void {}

export async function refireAlarm(_meta: TripMeta): Promise<void> {}

export async function scheduleAlarmAt(
  _meta: TripMeta,
  _timestamp: number,
  _source: 'backup' | 'test' = 'backup',
): Promise<void> {}

export interface RingingAlarm {
  meta: TripMeta;
  test: boolean;
}

export async function findRingingAlarm(): Promise<RingingAlarm | undefined> {
  return undefined;
}

export async function stopAlarm(): Promise<void> {}
