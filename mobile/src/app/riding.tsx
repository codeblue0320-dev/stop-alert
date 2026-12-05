import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { BackHandler, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { StopRail, type DotKind } from '@/components/StopRail';
import { Badge, Caption, Screen } from '@/components/ui';
import { alertStopIndex, type TripPlan } from '@/lib/alertEngine';
import { clockAfter, estimateTravelSec, toMinutes } from '@/lib/eta';
import { pointAlong } from '@/lib/simulate';
import { useTripRuntime } from '@/hooks/useTripRuntime';
import { openBatterySettings, openExactAlarmSettings, openNotificationSettings } from '@/services/alarm';
import { injectTestPosition, scheduleTestAlarm, stopTracking } from '@/services/tracking';
import { colors } from '@/theme';

/** 시험 주행 버튼을 한 번 누를 때 나아가는 양. 0.5는 정류장 사이의 절반. */
const SIM_STEP = 0.5;
/**
 * "잠시 뒤 알림 시험"의 대기 시간. 그 사이에 화면을 끄면 잠금화면 위 전체화면 알림을 확인할 수 있다.
 * 앱의 타이머가 아니라 기기의 알람으로 울리므로, 화면이 꺼져 앱이 멈춰 있어도 울린다.
 */
const DELAYED_TEST_MS = 10_000;
/** 목록에 한 번에 보여 줄 정류장 수. 넘으면 가운데를 접는다. */
const MAX_ROWS = 6;

/** 가짜 위치로 앞으로 가는 시험 주행 버튼은 개발 중이거나, 빌드할 때 켜 둔 경우에만 보인다. */
const SHOW_SIMULATION = __DEV__ || Platform.OS === 'web' || process.env.EXPO_PUBLIC_TEST_DRIVE === '1';

interface Row {
  key: string;
  index?: number;
  /** 접힌 정류장 수. index가 없을 때만 쓴다. */
  hidden?: number;
}

/** 현재 정류장부터 하차 정류장까지를 보여 주되, 길면 가운데를 접는다. */
function visibleRows(plan: TripPlan, currentIndex: number): Row[] {
  const indexes: number[] = [];
  for (let i = currentIndex; i <= plan.destIndex; i += 1) indexes.push(i);
  if (indexes.length <= MAX_ROWS) return indexes.map((index) => ({ key: `s${index}`, index }));

  const alertIndex = alertStopIndex(plan);
  const keep = new Set([currentIndex, currentIndex + 1, alertIndex, plan.destIndex]);
  const rows: Row[] = [];
  let hidden = 0;
  for (const index of indexes) {
    if (keep.has(index)) {
      if (hidden > 0) rows.push({ key: `gap${index}`, hidden });
      hidden = 0;
      rows.push({ key: `s${index}`, index });
    } else {
      hidden += 1;
    }
  }
  return rows;
}

export default function RidingScreen() {
  const { status, plan, meta, progress, lastFixAt } = useTripRuntime();
  const params = useLocalSearchParams<{ fullScreen?: string; exact?: string; battery?: string }>();
  // 처음 들어올 때 탑승 중이 아니었다면 잘못 들어온 것이다. 그 뒤에 탑승이 끝난 경우와 구분한다.
  const [enteredActive] = useState(status !== 'idle');
  const [simPosition, setSimPosition] = useState<number>(plan?.boardIndex ?? 0);
  const [delayedTest, setDelayedTest] = useState(false);

  // 이동 중에는 기기의 뒤로 가기로 화면을 벗어나지 않게 한다. 끝내려면 "알림 취소"를 누른다.
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => subscription.remove();
  }, []);

  // 시험 알림이 울리면 버튼을 다시 누를 수 있게 되돌린다.
  useEffect(() => {
    if (status === 'alerting') setDelayedTest(false);
  }, [status]);

  const rows = useMemo(
    () => (plan && progress ? visibleRows(plan, progress.currentIndex) : []),
    [plan, progress],
  );

  if (!enteredActive) return <Redirect href="/" />;
  // 알림 해제나 취소로 탑승이 끝나면, 화면이 닫히는 동안 아무것도 그리지 않는다.
  if (status === 'idle' || !plan || !meta || !progress) return null;

  const alertIndex = alertStopIndex(plan);
  const remainingSec = estimateTravelSec(plan.stops, progress.currentIndex, plan.destIndex);

  const advance = () => {
    const next = Math.min(plan.destIndex, simPosition + SIM_STEP);
    setSimPosition(next);
    injectTestPosition(pointAlong(plan.stops, next)).catch(() => undefined);
  };

  const testAfterDelay = async () => {
    setDelayedTest(true);
    const scheduled = await scheduleTestAlarm(DELAYED_TEST_MS);
    if (!scheduled) setDelayedTest(false);
  };

  const cancel = async () => {
    router.dismissAll();
    await stopTracking();
  };

  const kindOf = (index: number): DotKind => {
    if (index === plan.destIndex) return 'dest';
    if (index === progress.currentIndex) return 'current';
    if (index === alertIndex) return 'alert';
    return 'upcoming';
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.status}>
          <View style={styles.statusDot} />
          <Text style={styles.statusText}>알림 켜짐 · {meta.routeNo}번</Text>
        </View>

        <View>
          <Text style={styles.toward}>{meta.destinationName}까지</Text>
          <Text style={styles.remaining} accessibilityRole="header">
            {progress.remainingStops}정거장
          </Text>
          <Caption>
            <Text style={styles.eta}>{clockAfter(remainingSec)} 도착 예상</Text> · 약 {toMinutes(remainingSec)}분 남음
          </Caption>
        </View>

        <View style={styles.card}>
          {rows.map((row, position) => {
            if (row.index === undefined) {
              return (
                <StopRail key={row.key} kind="upcoming" active minHeight={40}>
                  <Caption>정류장 {row.hidden}개</Caption>
                </StopRail>
              );
            }
            const kind = kindOf(row.index);
            return (
              <StopRail
                key={row.key}
                kind={kind}
                first={position === 0}
                last={position === rows.length - 1}
                active
                minHeight={kind === 'dest' ? 56 : 48}
              >
                <View style={styles.rowInner}>
                  <Text style={[styles.stopName, kind === 'current' && styles.bold, kind === 'dest' && styles.destName]}>
                    {plan.stops[row.index].name}
                  </Text>
                  {kind === 'current' ? <Text style={styles.here}>지금 여기</Text> : null}
                  {kind === 'alert' ? (
                    <Badge label="여기를 지나면 알림" color={colors.amberSoft} textColor={colors.amberInk} />
                  ) : null}
                  {kind === 'dest' ? <Badge label="하차" color={colors.ink} /> : null}
                </View>
              </StopRail>
            );
          })}
        </View>

        <Caption>
          {lastFixAt === undefined
            ? '위치를 기다리는 중입니다. 화면을 끄거나 다른 앱을 써도 알림은 울립니다.'
            : '위치 수신 중. 화면을 끄거나 다른 앱을 써도 알림은 울립니다.'}
        </Caption>

        {params.fullScreen === '0' ? (
          <Pressable onPress={() => openNotificationSettings()} accessibilityRole="button" style={styles.warning}>
            <Text style={styles.warningText}>
              전체화면 알림이 꺼져 있어, 화면이 꺼진 상태에서는 일반 알림으로만 표시됩니다. 눌러서 설정을 엽니다.
            </Text>
          </Pressable>
        ) : null}
        {params.exact === '0' ? (
          <Pressable onPress={() => openExactAlarmSettings()} accessibilityRole="button" style={styles.warning}>
            <Text style={styles.warningText}>
              정확한 알람이 꺼져 있어, 위치가 끊겼을 때 울리는 예비 알람이 몇 분 늦을 수 있습니다. 눌러서 설정을 엽니다.
            </Text>
          </Pressable>
        ) : null}
        {params.battery === '1' ? (
          <Pressable onPress={() => openBatterySettings()} accessibilityRole="button" style={styles.warning}>
            <Text style={styles.warningText}>
              배터리 절전 대상이라 추적이 중간에 끊길 수 있습니다. 눌러서 이 앱을 절전 대상에서 빼 주세요.
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>

      <View style={styles.actions}>
        <View style={styles.testRow}>
          {SHOW_SIMULATION ? (
            <Pressable
              onPress={advance}
              accessibilityRole="button"
              style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}
            >
              <Text style={styles.secondaryText}>시험: 반 정거장 앞으로</Text>
            </Pressable>
          ) : null}
          {/* 알림이 이 폰에서 어떻게 울리는지 미리 확인하는 버튼. 해제해도 안내는 이어진다. */}
          <Pressable
            onPress={testAfterDelay}
            disabled={delayedTest}
            accessibilityRole="button"
            style={({ pressed }) => [styles.secondary, (pressed || delayedTest) && styles.pressed]}
          >
            <Text style={styles.secondaryText}>{delayedTest ? '10초 뒤 울립니다' : '알림 시험 · 10초 뒤'}</Text>
          </Pressable>
        </View>
        <Pressable
          onPress={cancel}
          accessibilityRole="button"
          style={({ pressed }) => [styles.cancel, pressed && styles.pressed]}
        >
          <Text style={styles.cancelText}>알림 취소</Text>
        </Pressable>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { gap: 16, paddingBottom: 8 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 20 },
  statusDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.green },
  statusText: { fontSize: 14, fontWeight: '700', color: colors.green },
  toward: { fontSize: 17, fontWeight: '500', color: colors.sub },
  remaining: { fontSize: 60, lineHeight: 70, fontWeight: '800', letterSpacing: -1.5, color: colors.ink },
  eta: { fontWeight: '700', color: colors.accent },
  card: { backgroundColor: colors.card, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 6 },
  rowInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  stopName: { fontSize: 15, fontWeight: '500', color: colors.ink, flexShrink: 1 },
  bold: { fontSize: 16, fontWeight: '700' },
  destName: { fontSize: 18, fontWeight: '800' },
  here: { fontSize: 12, fontWeight: '700', color: colors.accentInk },
  warning: { backgroundColor: colors.amberSoft, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12 },
  warningText: { fontSize: 13, lineHeight: 20, color: colors.amberInk },
  actions: { gap: 6 },
  testRow: { flexDirection: 'row', gap: 8 },
  secondary: {
    flex: 1,
    minHeight: 52,
    paddingHorizontal: 8,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: { fontSize: 14, fontWeight: '700', color: colors.ink, textAlign: 'center' },
  cancel: { height: 48, alignItems: 'center', justifyContent: 'center' },
  cancelText: { fontSize: 16, fontWeight: '700', color: colors.danger },
  pressed: { opacity: 0.6 },
});
