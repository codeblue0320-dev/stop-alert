import { Vibration } from 'react-native';
import notifee, {
  AndroidCategory,
  AndroidImportance,
  AndroidNotificationSetting,
  AndroidVisibility,
  AuthorizationStatus,
} from 'react-native-notify-kit';

import type { TripMeta } from '@/lib/tripRuntime';

/**
 * 하차 알림 울리기 (안드로이드).
 *
 * 알림 하나를 "전체화면 요청"과 함께 띄운다.
 * - 화면이 꺼져 있거나 잠겨 있으면: 안드로이드가 화면을 켜고 앱의 알림 화면을 잠금화면 위에 띄운다.
 * - 폰을 쓰고 있는 중이면: 안드로이드 정책상 전체화면 대신 화면 위쪽 배너로 나온다.
 * 어느 쪽이든 해제할 때까지 진동이 이어지도록, 알림과 별개로 진동을 직접 반복시킨다.
 */

/** 채널 설정은 한 번 만들면 바꿀 수 없다. 설정을 바꿀 때는 ID의 버전을 올린다. */
const CHANNEL_ID = 'arrival-alarm-v1';
const NOTIFICATION_ID = 'arrival-alarm';

/** 진동, 쉼을 번갈아 적는다(ms). 값의 개수는 짝수여야 한다. */
const CHANNEL_VIBRATION = [700, 500, 700, 500];
/** 직접 반복시키는 진동 패턴(ms): 대기, 진동, 쉼. */
const LOOP_VIBRATION = [0, 700, 500];

export interface AlarmReadiness {
  /** 알림 권한이 있는지. 없으면 알림 자체가 뜨지 않는다. */
  notifications: boolean;
  /** 잠금화면 위 전체화면 표시가 허용돼 있는지. */
  fullScreen: boolean;
  /** 배터리 절전 대상인지. 대상이면 추적이 중간에 끊길 수 있다. */
  batteryOptimized: boolean;
}

async function ensureChannel(): Promise<void> {
  await notifee.createChannel({
    id: CHANNEL_ID,
    name: '하차 알림',
    description: '내릴 정류장에 가까워졌을 때 울리는 알림',
    importance: AndroidImportance.HIGH,
    visibility: AndroidVisibility.PUBLIC,
    vibration: true,
    vibrationPattern: CHANNEL_VIBRATION,
    // 소리는 넣지 않는다. 이어폰을 꼈을 때만 내는 알림음은 따로 재생한다.
  });
}

/** 알림 권한을 요청하고, 알림이 제대로 뜰 조건이 갖춰졌는지 알려 준다. */
export async function prepareAlarm(): Promise<AlarmReadiness> {
  await ensureChannel();
  const settings = await notifee.requestPermission();
  const batteryOptimized = await notifee.isBatteryOptimizationEnabled().catch(() => false);
  return {
    notifications: settings.authorizationStatus === AuthorizationStatus.AUTHORIZED,
    fullScreen: settings.android.fullScreenIntent !== AndroidNotificationSetting.DISABLED,
    batteryOptimized,
  };
}

export function openNotificationSettings(): Promise<void> {
  return notifee.openNotificationSettings();
}

export function openBatterySettings(): Promise<void> {
  return notifee.openBatteryOptimizationSettings();
}

/** 알림을 울린다. 백그라운드 위치 작업에서 호출된다. */
export async function fireAlarm(meta: TripMeta): Promise<void> {
  Vibration.vibrate(LOOP_VIBRATION, true);
  await ensureChannel();
  await notifee.displayNotification({
    id: NOTIFICATION_ID,
    title: `곧 ${meta.destinationName} 도착`,
    body: `${meta.routeNo}번 · 내릴 준비를 하세요. 눌러서 알림을 해제합니다.`,
    android: {
      channelId: CHANNEL_ID,
      category: AndroidCategory.ALARM,
      importance: AndroidImportance.HIGH,
      visibility: AndroidVisibility.PUBLIC,
      ongoing: true,
      autoCancel: false,
      pressAction: { id: 'default', launchActivity: 'default' },
      fullScreenAction: { id: 'default', launchActivity: 'default' },
    },
  });
}

/** 진동을 멈추고 알림을 지운다. */
export async function stopAlarm(): Promise<void> {
  Vibration.cancel();
  await notifee.cancelNotification(NOTIFICATION_ID).catch(() => undefined);
}

// 앱이 백그라운드일 때의 알림 이벤트. 등록해 두지 않으면 라이브러리가 경고를 낸다.
// 해제는 앱 화면에서만 하므로 여기서는 할 일이 없다.
notifee.onBackgroundEvent(async () => undefined);
