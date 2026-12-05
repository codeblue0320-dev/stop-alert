import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { TripProvider } from '@/state/trip';
import { colors } from '@/theme';

export default function RootLayout() {
  return (
    <TripProvider>
      <StatusBar style="dark" />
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
