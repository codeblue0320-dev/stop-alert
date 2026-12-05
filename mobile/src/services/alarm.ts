import notifee, {
  AlarmType,
  AndroidCategory,
  AndroidImportance,
  AndroidNotificationSetting,
  AndroidVisibility,
  AuthorizationStatus,
  EventType,
  TriggerType,
  type Event,
  type Notification,
} from 'react-native-notify-kit';

import { raiseAlert, type TripMeta } from '@/lib/tripRuntime';

/**
 * 하차 알림 울리기 (안드로이드).
 *
 * 알림 하나를 "전체화면 요청"과 함께 띄운다.
 * - 화면이 꺼져 있거나 잠겨 있으면: 안드로이드가 화면을 켜고 앱의 알림 화면을 잠금화면 위에 띄운다.
 * - 폰을 쓰고 있는 중이면: 안드로이드 정책상 전체화면 대신 화면 위쪽 배너로 나온다.
 *
 * 진동은 알림 자체에 맡기고 "반복" 표시를 붙인다. 앱이 직접 울리는 진동은 화면이 꺼지면
 * 시스템이 끊지만, 알림의 진동은 화면이 꺼져 있어도 알림을 지울 때까지 이어진다.
 */

/** 채널 설정은 한 번 만들면 바꿀 수 없다. 설정을 바꿀 때는 ID의 버전을 올린다. */
const CHANNEL_ID = 'arrival-alarm-v1';
const NOTIFICATION_ID = 'arrival-alarm';

/** 진동, 쉼을 번갈아 적는다(ms). 값의 개수는 짝수여야 한다. */
const CHANNEL_VIBRATION = [700, 500, 700, 500];

export interface AlarmReadiness {
  /** 알림 권한이 있는지. 없으면 알림 자체가 뜨지 않는다. */
  notifications: boolean;
  /** 잠금화면 위 전체화면 표시가 허용돼 있는지. */
  fullScreen: boolean;
  /** 정해진 시각에 정확히 울리는 알람을 걸 수 있는지. 예비 알람에 쓴다. */
  exactAlarm: boolean;
  /** 배터리 절전 대상인지. 대상이면 추적이 중간에 끊길 수 있다. */
  batteryOptimized: boolean;
}

/** 알림이 어떤 경로로 울렸는지. 문구가 달라진다. */
type AlarmSource = 'position' | 'backup' | 'test';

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

function buildNotification(meta: TripMeta, source: AlarmSource): Notification {
  const body =
    source === 'backup'
      ? `${meta.routeNo}번 · 위치를 받지 못해 도착 예상 시각에 맞춰 알립니다. 눌러서 해제합니다.`
      : `${meta.routeNo}번 · 내릴 준비를 하세요. 눌러서 알림을 해제합니다.`;
  return {
    id: NOTIFICATION_ID,
    title: `곧 ${meta.destinationName} 도착`,
    body,
    // 앱이 꺼졌다 켜져도 알림 화면을 그릴 수 있게 노선과 하차 정류장을 담아 둔다.
    data: { routeNo: meta.routeNo, destinationName: meta.destinationName },
    android: {
      channelId: CHANNEL_ID,
      category: AndroidCategory.ALARM,
      importance: AndroidImportance.HIGH,
      visibility: AndroidVisibility.PUBLIC,
      ongoing: true,
      autoCancel: false,
      // 알림을 지우거나 열 때까지 진동을 반복한다.
      loopSound: true,
      pressAction: { id: 'default', launchActivity: 'default' },
      fullScreenAction: { id: 'default', launchActivity: 'default' },
    },
  };
}

/** 알림 권한을 요청하고, 알림이 제대로 뜰 조건이 갖춰졌는지 알려 준다. */
export async function prepareAlarm(): Promise<AlarmReadiness> {
  await ensureChannel();
  const settings = await notifee.requestPermission();
  const batteryOptimized = await notifee.isBatteryOptimizationEnabled().catch(() => false);
  return {
    notifications: settings.authorizationStatus === AuthorizationStatus.AUTHORIZED,
    fullScreen: settings.android.fullScreenIntent !== AndroidNotificationSetting.DISABLED,
    exactAlarm: settings.android.alarm !== AndroidNotificationSetting.DISABLED,
    batteryOptimized,
  };
}

export function openNotificationSettings(): Promise<void> {
  return notifee.openNotificationSettings();
}

export function openBatterySettings(): Promise<void> {
  return notifee.openBatteryOptimizationSettings();
}

export function openExactAlarmSettings(): Promise<void> {
  return notifee.openAlarmPermissionSettings();
}

/** 지금 알림을 울린다. 위치 판정으로 알림 조건이 됐을 때 부른다. */
export async function fireAlarm(meta: TripMeta): Promise<void> {
  await ensureChannel();
  // 예비 알람이 나중에 한 번 더 울리지 않게 지운다.
  await notifee.cancelTriggerNotification(NOTIFICATION_ID).catch(() => undefined);
  await notifee.displayNotification(buildNotification(meta, 'position'));
}

/**
 * 울리는 중인 알림을 지웠다가 새로 띄운다. 알림 화면이 떠 있다가 화면이 꺼지거나
 * 다른 앱으로 넘어갔을 때 부른다. 새로 띄워야 진동이 다시 시작되고,
 * 화면이 꺼져 있으면 안드로이드가 화면을 켜고 전체화면으로 다시 보여 준다.
 */
export async function refireAlarm(meta: TripMeta): Promise<void> {
  await notifee.cancelDisplayedNotification(NOTIFICATION_ID).catch(() => undefined);
  await fireAlarm(meta);
}

/**
 * 정해진 시각에 울리는 알람을 기기에 걸어 둔다. 같은 ID로 다시 걸면 시각이 바뀐다.
 * 앱이 아니라 안드로이드가 시각을 지키므로, 앱이 멈춰 있거나 기기가 절전 중이어도 울린다.
 * "정확한 알람" 권한이 없으면 안드로이드가 시각을 몇 분 늦출 수 있다.
 */
export async function scheduleAlarmAt(
  meta: TripMeta,
  timestamp: number,
  source: 'backup' | 'test' = 'backup',
): Promise<void> {
  await ensureChannel();
  await notifee.createTriggerNotification(buildNotification(meta, source), {
    type: TriggerType.TIMESTAMP,
    timestamp,
    alarmManager: { type: AlarmType.SET_EXACT_AND_ALLOW_WHILE_IDLE },
  });
}

function metaOf(notification: Notification): TripMeta {
  const data = notification.data ?? {};
  return {
    routeNo: String(data.routeNo ?? ''),
    destinationName: String(data.destinationName ?? '하차 정류장'),
  };
}

/** 지금 화면에 떠 있는 하차 알림이 있으면 그 내용을 돌려준다. */
export async function findRingingAlarm(): Promise<TripMeta | undefined> {
  const displayed = await notifee.getDisplayedNotifications().catch(() => []);
  const alarm = displayed.find((entry) => entry.id === NOTIFICATION_ID || entry.notification.id === NOTIFICATION_ID);
  return alarm ? metaOf(alarm.notification) : undefined;
}

/** 울리는 알림과 걸어 둔 예비 알람을 모두 지운다. 진동도 함께 멈춘다. */
export async function stopAlarm(): Promise<void> {
  await notifee.cancelNotification(NOTIFICATION_ID).catch(() => undefined);
  await notifee.cancelTriggerNotification(NOTIFICATION_ID).catch(() => undefined);
}

/**
 * 걸어 둔 알람이 울리면(위치 판정을 거치지 않은 알림) 앱 상태도 "알림 중"으로 맞춘다.
 * 그래야 앱 화면이 알림 화면으로 넘어간다.
 */
function onAlarmEvent({ type, detail }: Event): void {
  if (type !== EventType.DELIVERED || detail.notification?.id !== NOTIFICATION_ID) return;
  raiseAlert(metaOf(detail.notification));
}

notifee.onForegroundEvent(onAlarmEvent);
notifee.onBackgroundEvent(async (event) => onAlarmEvent(event));
