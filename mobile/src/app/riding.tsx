import { Redirect, router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { StopRail, type DotKind } from '@/components/StopRail';
import { Badge, Caption, Screen } from '@/components/ui';
import { alertStopIndex, evaluate, initialProgress, type TripPlan, type TripProgress } from '@/lib/alertEngine';
import { clockAfter, estimateTravelSec, toMinutes } from '@/lib/eta';
import { pointAlong } from '@/lib/simulate';
import { useTrip } from '@/state/trip';
import { colors } from '@/theme';

/** 시험 주행 버튼을 한 번 누를 때 나아가는 양. 0.5는 정류장 사이의 절반. */
const SIM_STEP = 0.5;
/** 목록에 한 번에 보여 줄 정류장 수. 넘으면 가운데를 접는다. */
const MAX_ROWS = 6;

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
  const { route, plan } = useTrip();
  const [progress, setProgress] = useState<TripProgress | undefined>(() => (plan ? initialProgress(plan) : undefined));
  const [simPosition, setSimPosition] = useState<number>(plan?.boardIndex ?? 0);

  // 알림 조건이 되면 알림 화면으로 바꾼다.
  useEffect(() => {
    if (progress?.shouldAlert) router.replace('/alert');
  }, [progress?.shouldAlert]);

  const rows = useMemo(
    () => (plan && progress ? visibleRows(plan, progress.currentIndex) : []),
    [plan, progress],
  );

  if (!route || !plan || !progress) return <Redirect href="/" />;

  const destination = plan.stops[plan.destIndex];
  const alertIndex = alertStopIndex(plan);
  const remainingSec = estimateTravelSec(plan.stops, progress.currentIndex, plan.destIndex);

  // 이 단계에서는 실제 GPS 대신 시험 주행으로 알림 판정을 확인한다.
  const advance = () => {
    const next = Math.min(plan.destIndex, simPosition + SIM_STEP);
    setSimPosition(next);
    setProgress(evaluate(plan, pointAlong(plan.stops, next), progress));
  };

  const kindOf = (index: number): DotKind => {
    if (index === plan.destIndex) return 'dest';
    if (index === progress.currentIndex) return 'current';
    if (index === alertIndex) return 'alert';
    return 'upcoming';
  };

  return (
    <Screen>
      <View style={styles.status}>
        <View style={styles.statusDot} />
        <Text style={styles.statusText}>알림 켜짐 · {route.no}번</Text>
      </View>

      <View>
        <Text style={styles.toward}>{destination.name}까지</Text>
        <Text style={styles.remaining} accessibilityRole="header">
          {progress.remainingStops}정거장
        </Text>
        <Caption>
          <Text style={styles.eta}>{clockAfter(remainingSec)} 도착 예상</Text> · 약 {toMinutes(remainingSec)}분 남음
        </Caption>
      </View>

      <View style={styles.card}>
        {rows.map((row, position) => {
          const first = position === 0;
          const last = position === rows.length - 1;
          if (row.index === undefined) {
            return (
              <StopRail key={row.key} kind="upcoming" active minHeight={40}>
                <Caption>정류장 {row.hidden}개</Caption>
              </StopRail>
            );
          }
          const kind = kindOf(row.index);
          const stop = plan.stops[row.index];
          return (
            <StopRail key={row.key} kind={kind} first={first} last={last} active minHeight={kind === 'dest' ? 56 : 48}>
              <View style={styles.rowInner}>
                <Text style={[styles.stopName, kind === 'current' && styles.bold, kind === 'dest' && styles.destName]}>
                  {stop.name}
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
        지금은 시험 주행으로 알림 판정을 확인하는 단계입니다. 실제 위치 추적과 화면이 꺼진 상태의 알림은 다음 단계에서
        들어갑니다.
      </Caption>

      <View style={styles.actions}>
        <Pressable
          onPress={advance}
          accessibilityRole="button"
          style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}
        >
          <Text style={styles.secondaryText}>시험 주행: 반 정거장 앞으로</Text>
        </Pressable>
        <Pressable
          onPress={() => router.dismissAll()}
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
  actions: { marginTop: 'auto', gap: 6 },
  secondary: {
    height: 52,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: { fontSize: 16, fontWeight: '700', color: colors.ink },
  cancel: { height: 48, alignItems: 'center', justifyContent: 'center' },
  cancelText: { fontSize: 16, fontWeight: '700', color: colors.danger },
  pressed: { opacity: 0.6 },
});
