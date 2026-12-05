import { router, Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useTripRuntime } from '@/hooks/useTripRuntime';
import { getTrip, raiseAlert } from '@/lib/tripRuntime';
import { findRingingAlarm, refireAlarm, stopAlarm } from '@/services/alarm';
// 백그라운드 위치 작업은 앱이 시작될 때 등록돼 있어야 한다. 화면보다 먼저 불러온다.
import '@/services/tracking';
import { TripProvider } from '@/state/trip';
import { colors } from '@/theme';

/** 앱이 화면에서 사라진 뒤 알림을 다시 띄우기까지 기다리는 시간(ms). */
const REFIRE_DELAY_MS = 600;

/** 알림이 울리기 시작하면 어느 화면에 있든 알림 화면으로 보낸다. */
function AlertBridge() {
  const { status } = useTripRuntime();
  const pathname = usePathname();

  useEffect(() => {
    if (status === 'alerting' && pathname !== '/alert') router.navigate('/alert');
  }, [status, pathname]);

  useEffect(() => {
    let refireTimer: ReturnType<typeof setTimeout> | undefined;

    // 기기가 이미 알림을 울리고 있으면(예비 알람, 앱이 꺼진 사이에 울린 알람) 알림 화면으로 넘어가게 한다.
    const showRingingAlarm = async (): Promise<boolean> => {
      const ringing = await findRingingAlarm();
      if (ringing) raiseAlert(ringing);
      return ringing !== undefined;
    };

    // 앱이 새로 켜졌을 때: 울리는 알림이 없으면, 이전 실행이 남긴 예약을 지운다.
    showRingingAlarm()
      .then((ringing) => (ringing || getTrip().status !== 'idle' ? undefined : stopAlarm()))
      .catch(() => undefined);

    const subscription = AppState.addEventListener('change', (state) => {
      clearTimeout(refireTimer);
      if (state === 'active') {
        showRingingAlarm().catch(() => undefined);
        return;
      }
      // 알림이 울리는 중에 화면이 꺼지거나 다른 앱으로 넘어가면, 앱이 내던 진동은 시스템이 끊는다.
      // 알림을 새로 띄워 시스템이 진동을 이어 가게 하고, 화면이 꺼졌다면 전체화면으로 다시 켜지게 한다.
      // 알림을 눌러 앱으로 돌아오는 짧은 전환에는 반응하지 않도록 잠깐 기다렸다 확인한다.
      refireTimer = setTimeout(() => {
        const { status, meta } = getTrip();
        if (AppState.currentState !== 'active' && status === 'alerting' && meta) {
          refireAlarm(meta).catch(() => undefined);
        }
      }, REFIRE_DELAY_MS);
    });
    return () => {
      clearTimeout(refireTimer);
      subscription.remove();
    };
  }, []);

  return null;
}

export default function RootLayout() {
  return (
    <TripProvider>
      <StatusBar style="dark" />
      <AlertBridge />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="route" />
        <Stack.Screen name="dest" />
        <Stack.Screen name="confirm" />
        {/* 이동 중과 알림 화면은 뒤로 밀어서 닫히지 않게 한다. */}
        <Stack.Screen name="riding" options={{ gestureEnabled: false }} />
        <Stack.Screen name="alert" options={{ gestureEnabled: false, animation: 'fade' }} />
      </Stack>
    </TripProvider>
  );
}
