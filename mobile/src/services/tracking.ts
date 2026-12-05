import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';

import type { TripPlan } from '@/lib/alertEngine';
import { applyPosition, beginTrip, endTrip, getTrip, type TripMeta } from '@/lib/tripRuntime';

import { fireAlarm, prepareAlarm, stopAlarm, type AlarmReadiness } from './alarm';

/**
 * 탑승 중 위치 추적 (안드로이드).
 *
 * "알림 시작"을 누르면 포그라운드 서비스로 위치 수신을 시작한다. 앱을 닫거나 화면을 꺼도
 * 상단바에 표시가 남은 채로 계속 위치를 받는다. 사용자가 앱 화면에서 직접 시작하는 방식이라
 * "항상 허용" 위치 권한은 필요 없고, "앱 사용 중에만 허용"으로 충분하다.
 */

const LOCATION_TASK = 'stop-alert-location';

interface LocationTaskData {
  locations?: Location.LocationObject[];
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
    }
  }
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
    beginTrip(plan, meta);
    await Location.startLocationUpdatesAsync(LOCATION_TASK, {
      accuracy: Location.Accuracy.High,
      // 5초 또는 20m마다 한 번. 실제 탑승 테스트로 배터리 소모와 정확도를 보고 조정한다.
      timeInterval: 5000,
      distanceInterval: 20,
      foregroundService: {
        notificationTitle: '하차 알림 켜짐',
        notificationBody: `${meta.routeNo}번 · ${meta.destinationName}까지 안내 중`,
        notificationColor: '#1F5FE0',
        killServiceOnDestroy: true,
      },
    });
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
  await stopAlarm();
  const running = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK).catch(() => false);
  if (running) await Location.stopLocationUpdatesAsync(LOCATION_TASK).catch(() => undefined);
}

/** 시험 주행: 실제 GPS 대신 가짜 위치를 넣어 같은 경로로 알림까지 확인한다. */
export async function injectTestPosition(position: { lat: number; lng: number }): Promise<void> {
  if (applyPosition(position)) {
    const meta = getTrip().meta;
    if (meta) await fireAlarm(meta).catch(() => undefined);
  }
}
