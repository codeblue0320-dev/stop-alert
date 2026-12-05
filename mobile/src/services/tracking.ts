import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';

import type { TripPlan } from '@/lib/alertEngine';
import { backupAlarmTime, shouldReschedule } from '@/lib/backup';
import { applyPosition, beginTrip, endTrip, getTrip, raiseAlert, resumeTrip, type TripMeta } from '@/lib/tripRuntime';

import { fireAlarm, keepAlarmRinging, prepareAlarm, scheduleAlarmAt, stopAlarm, type AlarmReadiness } from './alarm';

/**
 * 탑승 중 위치 추적 (안드로이드).
 *
 * "알림 시작"을 누르면 포그라운드 서비스로 위치 수신을 시작한다. 앱을 닫거나 화면을 꺼도
 * 상단바에 표시가 남은 채로 계속 위치를 받는다. 사용자가 앱 화면에서 직접 시작하는 방식이라
 * "항상 허용" 위치 권한은 필요 없고, "앱 사용 중에만 허용"으로 충분하다.
 *
 * 위치가 끊길 때를 대비해, 도착 예상 시각에 울리는 예비 알람을 기기에 걸어 두고
 * 위치를 받을 때마다 그 시각을 고친다.
 */

const LOCATION_TASK = 'stop-alert-location';

/** 기기에 걸어 둔 예비 알람의 시각(ms). 걸어 둔 것이 없으면 undefined. */
let backupAt: number | undefined;
/** 시험 알람을 걸어 둔 동안에는 예비 알람이 그 시각을 덮어쓰지 않게 한다. */
let testPending = false;

interface LocationTaskData {
  locations?: Location.LocationObject[];
}

/** 지금 진행 상황에 맞춰 예비 알람 시각을 고친다. */
async function refreshBackupAlarm(now: number = Date.now()): Promise<void> {
  const { status, progress, meta } = getTrip();
  if (status !== 'tracking' || !progress || !meta || testPending) return;

  // 걸어 둔 시각이 이미 지났다면 예비 알람이 울린 것이다. 다시 걸지 않고 알림 상태로 바꾼다.
  if (backupAt !== undefined && now >= backupAt) {
    raiseAlert();
    return;
  }

  const next = backupAlarmTime(progress, now);
  if (!shouldReschedule(backupAt, next)) return;
  await scheduleAlarmAt(meta, next, 'backup');
  backupAt = next;
}

// 위치가 들어올 때마다 실행된다. 앱 화면이 떠 있지 않아도 실행되므로 파일 최상위에서 등록해야 한다.
TaskManager.defineTask<LocationTaskData>(LOCATION_TASK, async ({ data, error }) => {
  if (error || !data?.locations?.length) return;

  for (const location of data.locations) {
    const firstAlert = applyPosition(
      { lat: location.coords.latitude, lng: location.coords.longitude },
      location.timestamp,
    );
    if (firstAlert) {
      const meta = getTrip().meta;
      if (meta) await fireAlarm(meta).catch(() => undefined);
      backupAt = undefined;
    }
  }
  await refreshBackupAlarm().catch(() => undefined);
  // 알림이 울리는 중이면 진동을 다시 건다. 화면이 꺼지며 끊겼더라도 다음 위치(약 5초 뒤)에 되살아난다.
  keepAlarmRinging();
});

export type StartResult =
  | { ok: true; readiness: AlarmReadiness }
  | { ok: false; reason: 'location-denied' | 'notifications-denied' | 'failed'; message: string };

/** 권한을 확인하고 추적을 시작한다. 앱 화면이 떠 있을 때만 호출할 수 있다. */
export async function startTracking(plan: TripPlan, meta: TripMeta): Promise<StartResult> {
  const location = await Location.requestForegroundPermissionsAsync();
  if (!location.granted) {
    return {
      ok: false,
      reason: 'location-denied',
      message: '위치 권한이 없어 알림을 켤 수 없습니다. 설정에서 위치 권한을 허용해 주세요.',
    };
  }

  const readiness = await prepareAlarm();
  if (!readiness.notifications) {
    return {
      ok: false,
      reason: 'notifications-denied',
      message: '알림 권한이 없어 알림을 켤 수 없습니다. 설정에서 알림을 허용해 주세요.',
    };
  }

  try {
    backupAt = undefined;
    testPending = false;
    beginTrip(plan, meta);
    await Location.startLocationUpdatesAsync(LOCATION_TASK, {
      accuracy: Location.Accuracy.High,
      // 5초마다 한 번. 버스가 서 있는 동안에도 위치를 받아야 예비 알람이 잘못 울리지 않으므로
      // 이동 거리 조건은 두지 않는다. 실제 탑승 테스트로 배터리 소모와 정확도를 보고 조정한다.
      timeInterval: 5000,
      distanceInterval: 0,
      foregroundService: {
        notificationTitle: '하차 알림 켜짐',
        notificationBody: `${meta.routeNo}번 · ${meta.destinationName}까지 안내 중`,
        notificationColor: '#1F5FE0',
        killServiceOnDestroy: true,
      },
    });
    // 예비 알람을 걸지 못해도 위치 알림은 동작하므로 시작은 계속한다.
    await refreshBackupAlarm().catch(() => undefined);
    return { ok: true, readiness };
  } catch (cause) {
    endTrip();
    return {
      ok: false,
      reason: 'failed',
      message: `위치 추적을 시작하지 못했습니다. ${cause instanceof Error ? cause.message : ''}`.trim(),
    };
  }
}

/** 추적과 알림을 모두 끝낸다. 알림 해제와 취소에서 쓴다. */
export async function stopTracking(): Promise<void> {
  endTrip();
  backupAt = undefined;
  testPending = false;
  await stopAlarm();
  const running = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK).catch(() => false);
  if (running) await Location.stopLocationUpdatesAsync(LOCATION_TASK).catch(() => undefined);
}

/**
 * 울리는 알림을 해제한다. 시험 알림이었으면 탑승을 이어 가고('resumed'),
 * 실제 알림이었으면 탑승을 끝낸다('ended').
 */
export async function dismissAlert(): Promise<'resumed' | 'ended'> {
  // 상태는 기다림 없이 바로 바꾼다. 화면 전환이 같은 순간에 일어나기 때문이다.
  if (!resumeTrip()) {
    await stopTracking();
    return 'ended';
  }
  testPending = false;
  backupAt = undefined;
  await stopAlarm();
  await refreshBackupAlarm().catch(() => undefined);
  return 'resumed';
}

/** 시험 주행: 실제 GPS 대신 가짜 위치를 넣어 같은 경로로 알림까지 확인한다. */
export async function injectTestPosition(position: { lat: number; lng: number }): Promise<void> {
  if (applyPosition(position)) {
    const meta = getTrip().meta;
    if (meta) await fireAlarm(meta).catch(() => undefined);
    backupAt = undefined;
  }
}

/**
 * 시험: delayMs 뒤에 울리는 알람을 기기에 건다.
 * 앱이 아니라 기기가 울리므로, 그 사이에 화면을 꺼서 잠금화면 위 전체화면 알림을 확인할 수 있다.
 */
export async function scheduleTestAlarm(delayMs: number): Promise<boolean> {
  const meta = getTrip().meta;
  if (!meta) return false;
  testPending = true;
  try {
    await scheduleAlarmAt(meta, Date.now() + delayMs, 'test');
    return true;
  } catch {
    testPending = false;
    return false;
  }
}
