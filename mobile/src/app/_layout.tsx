import { router, Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useTripRuntime } from '@/hooks/useTripRuntime';
import { getTrip, raiseAlert } from '@/lib/tripRuntime';
import { findRingingAlarm, keepAlarmRinging, refireAlarm, stopAlarm } from '@/services/alarm';
// 백그라운드 위치 작업은 앱이 시작될 때 등록돼 있어야 한다. 화면보다 먼저 불러온다.
import '@/services/tracking';
import { TripProvider } from '@/state/trip';
import { colors } from '@/theme';

/** 알림이 울리기 시작하면 어느 화면에 있든 알림 화면으로 보낸다. */
function AlertBridge() {
  const { status } = useTripRuntime();
  const pathname = usePathname();

  useEffect(() => {
    if (status === 'alerting' && pathname !== '/alert') router.navigate('/alert');
  }, [status, pathname]);

  useEffect(() => {
    // 기기가 이미 알림을 울리고 있으면(예비 알람, 앱이 꺼진 사이에 울린 알람) 알림 화면으로 넘어가게 한다.
    const showRingingAlarm = async (): Promise<boolean> => {
      const ringing = await findRingingAlarm();
      if (ringing) raiseAlert(ringing.meta, ringing.test);
      return ringing !== undefined;
    };

    // 앱이 새로 켜졌을 때: 울리는 알림이 없으면, 이전 실행이 남긴 예약을 지운다.
    showRingingAlarm()
      .then((ringing) => (ringing || getTrip().status !== 'idle' ? undefined : stopAlarm()))
      .catch(() => undefined);

    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        keepAlarmRinging();
        showRingingAlarm().catch(() => undefined);
        return;
      }
      // 알림이 울리는 중에 화면이 꺼지거나 다른 앱으로 넘어가면, 울리던 진동을 안드로이드가 끊는다.
      // 바로 진동을 다시 걸고 알림도 새로 띄운다. 앱이 화면에 없을 때는 타이머가 돌지 않으므로
      // 기다렸다 하지 않고 이 자리에서 바로 한다.
      const { status, meta } = getTrip();
      if (status === 'alerting' && meta) refireAlarm(meta).catch(() => undefined);
    });
    return () => subscription.remove();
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
