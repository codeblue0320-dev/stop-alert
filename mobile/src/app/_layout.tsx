import { router, Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { useTripRuntime } from '@/hooks/useTripRuntime';
import { getTrip } from '@/lib/tripRuntime';
import { stopAlarm } from '@/services/alarm';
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

  // 앱이 꺼졌다 켜지면 탑승 상태가 사라진다. 이전 알림이 남아 있으면 지운다.
  useEffect(() => {
    if (getTrip().status === 'idle') stopAlarm().catch(() => undefined);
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
