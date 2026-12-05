import { Redirect, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  AppState,
  BackHandler,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  Vibration,
  View,
} from 'react-native';

import { Screen } from '@/components/ui';
import { getTrip } from '@/lib/tripRuntime';
import { stopTracking } from '@/services/tracking';
import { colors } from '@/theme';

/** 진동 패턴(ms): 대기, 진동, 쉼. 해제할 때까지 반복한다. */
const VIBRATION_PATTERN = [0, 700, 500];
const RING_COUNT = 3;
const RING_DURATION_MS = 1800;

export default function AlertScreen() {
  // 해제하는 순간 탑승 상태가 지워지므로, 화면에 쓸 내용은 처음 한 번만 읽어 둔다.
  const [meta] = useState(() => getTrip().meta);
  const rings = useRef(Array.from({ length: RING_COUNT }, () => new Animated.Value(0))).current;
  const [reduceMotion, setReduceMotion] = useState(false);

  const dismiss = useCallback(() => {
    Vibration.cancel();
    router.dismissAll();
    stopTracking().catch(() => undefined);
  }, []);

  // 화면이 떠 있는 동안 계속 진동한다. 화면이 꺼지면 이 진동은 시스템이 끊고 알림의 진동이 이어받으며,
  // 화면이 다시 켜지면 여기서 다시 시작한다.
  useEffect(() => {
    Vibration.vibrate(VIBRATION_PATTERN, true);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') Vibration.vibrate(VIBRATION_PATTERN, true);
    });
    return () => {
      subscription.remove();
      Vibration.cancel();
    };
  }, []);

  // 기기의 뒤로 가기로도 해제된다.
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      dismiss();
      return true;
    });
    return () => subscription.remove();
  }, [dismiss]);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (reduceMotion) return;
    const loops = rings.map((value, index) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay((RING_DURATION_MS / RING_COUNT) * index),
          Animated.timing(value, {
            toValue: 1,
            duration: RING_DURATION_MS,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
        ]),
      ),
    );
    loops.forEach((loop) => loop.start());
    return () => loops.forEach((loop) => loop.stop());
  }, [reduceMotion, rings]);

  if (!meta) return <Redirect href="/" />;

  return (
    <Screen dark>
      <StatusBar style="light" />
      <Text style={styles.top}>{meta.routeNo ? `하차 알림 · ${meta.routeNo}번` : '하차 알림'}</Text>

      <View style={styles.center}>
        <View style={styles.ringBox}>
          {rings.map((value, index) => (
            <Animated.View
              key={index}
              style={[
                styles.ring,
                reduceMotion
                  ? { opacity: 0.35 }
                  : {
                      opacity: value.interpolate({ inputRange: [0, 1], outputRange: [0.9, 0] }),
                      transform: [{ scale: value.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1.15] }) }],
                    },
              ]}
            />
          ))}
          <View style={styles.core} />
        </View>
        <Text style={styles.soon}>곧 도착</Text>
        <Text style={styles.destination} accessibilityRole="header" adjustsFontSizeToFit numberOfLines={2}>
          {meta.destinationName}
        </Text>
        <Text style={styles.message}>내릴 준비를 하세요.</Text>
        <View style={styles.chip}>
          <Text style={styles.chipText}>진동 중</Text>
        </View>
      </View>

      <Pressable
        onPress={dismiss}
        accessibilityRole="button"
        style={({ pressed }) => [styles.dismiss, pressed && styles.pressed]}
      >
        <Text style={styles.dismissText}>알림 해제</Text>
      </Pressable>
      <Text style={styles.footnote}>해제할 때까지 진동이 계속됩니다</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { textAlign: 'center', fontSize: 14, fontWeight: '500', color: colors.nightSub, paddingTop: 20 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  ringBox: { width: 220, height: 220, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  ring: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    borderWidth: 3,
    borderColor: colors.amber,
  },
  core: { width: 104, height: 104, borderRadius: 52, backgroundColor: colors.amber },
  soon: { fontSize: 22, fontWeight: '700', color: colors.amber },
  destination: {
    fontSize: 56,
    lineHeight: 66,
    fontWeight: '800',
    letterSpacing: -1.5,
    color: '#FFFFFF',
    textAlign: 'center',
  },
  message: { fontSize: 17, lineHeight: 26, color: colors.nightSub, textAlign: 'center' },
  chip: { marginTop: 8, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.nightCard },
  chipText: { fontSize: 13, fontWeight: '500', color: colors.nightText },
  dismiss: {
    height: 76,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dismissText: { fontSize: 22, fontWeight: '800', color: colors.ink },
  pressed: { opacity: 0.8 },
  footnote: { textAlign: 'center', fontSize: 13, color: colors.nightMute },
});
