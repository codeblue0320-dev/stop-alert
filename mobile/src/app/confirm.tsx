import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BackButton, Caption, PrimaryButton, RouteTypeBadge, Screen, Segmented, Title } from '@/components/ui';
import { alertStopIndex, type AlertBefore } from '@/lib/alertEngine';
import { clockAfter, estimateTravelSec, toMinutes } from '@/lib/eta';
import { startTracking } from '@/services/tracking';
import { useTrip } from '@/state/trip';
import { colors } from '@/theme';

export default function ConfirmScreen() {
  const { stop, route, plan, alertBefore, setAlertBefore } = useTrip();
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string>();

  if (!stop || !route || !plan) return <Redirect href="/" />;

  // 권한을 확인하고 위치 추적을 시작한 뒤 이동 중 화면으로 넘어간다.
  const onStart = async () => {
    if (starting) return;
    setStarting(true);
    setStartError(undefined);
    const result = await startTracking(plan, {
      routeNo: route.no,
      destinationName: plan.stops[plan.destIndex].name,
    });
    setStarting(false);
    if (!result.ok) {
      setStartError(result.message);
      return;
    }
    router.push({
      pathname: '/riding',
      params: {
        fullScreen: result.readiness.fullScreen ? '1' : '0',
        exact: result.readiness.exactAlarm ? '1' : '0',
        battery: result.readiness.batteryOptimized ? '1' : '0',
      },
    });
  };

  const destination = plan.stops[plan.destIndex];
  const stopCount = plan.destIndex - plan.boardIndex;
  const travelSec = estimateTravelSec(plan.stops, plan.boardIndex, plan.destIndex);
  const alertIndex = alertStopIndex(plan);
  const alertsFromStart = alertIndex === plan.boardIndex;

  return (
    <Screen>
      <BackButton onPress={() => router.back()} />
      <Title>이대로 알려 드릴까요?</Title>

      <View style={styles.card}>
        <View style={styles.routeLine}>
          <RouteTypeBadge type={route.type} />
          <Caption>{route.no}</Caption>
        </View>
        <View style={styles.pairs}>
          <View style={styles.pair}>
            <Text style={styles.pairLabel}>탑승</Text>
            <Text style={styles.pairValue}>{stop.name}</Text>
          </View>
          <View style={styles.pair}>
            <Text style={styles.pairLabel}>하차</Text>
            <Text style={styles.destination}>{destination.name}</Text>
          </View>
        </View>
        <View style={[styles.pair, styles.summary]}>
          <Text style={styles.pairLabel}>
            {stopCount}정거장 · 약 {toMinutes(travelSec)}분
          </Text>
          <Text style={styles.eta}>{clockAfter(travelSec)} 도착 예상</Text>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>알림 시점</Text>
        <Segmented<AlertBefore>
          value={alertBefore}
          onChange={setAlertBefore}
          options={[
            { value: 1, label: '1정거장 전' },
            { value: 2, label: '2정거장 전' },
            { value: 3, label: '3정거장 전' },
          ]}
        />
        <Caption>
          {alertsFromStart ? (
            '내릴 곳이 가까워서, 남은 거리의 절반쯤을 지나면 알림이 울립니다.'
          ) : (
            <>
              <Text style={styles.strong}>{plan.stops[alertIndex].name}</Text> 정류장을 지나면 알림이 울립니다.
            </>
          )}
        </Caption>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>알림 방식</Text>
        <View style={styles.methodCard}>
          <View style={[styles.method, styles.methodDivider]}>
            <Text style={styles.methodName}>전체화면 + 진동</Text>
            <Caption>항상</Caption>
          </View>
          <View style={styles.methodColumn}>
            <Text style={styles.methodName}>알림음</Text>
            <Caption>이어폰을 꼈을 때만 이어폰으로 재생. 안 꼈으면 소리 없이 진동만. (다음 단계에서 구현)</Caption>
          </View>
        </View>
      </View>

      <View style={styles.start}>
        {startError ? <Text style={styles.error}>{startError}</Text> : null}
        <PrimaryButton label={starting ? '시작하는 중' : '알림 시작'} onPress={onStart} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 18, gap: 14 },
  routeLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pairs: { gap: 8 },
  pair: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  pairLabel: { fontSize: 15, color: colors.sub },
  pairValue: { fontSize: 15, fontWeight: '500', color: colors.ink, flexShrink: 1, textAlign: 'right' },
  destination: { fontSize: 18, fontWeight: '800', color: colors.ink, flexShrink: 1, textAlign: 'right' },
  summary: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 12 },
  eta: { fontSize: 15, fontWeight: '700', color: colors.accent },
  section: { gap: 10 },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: colors.ink },
  strong: { fontWeight: '700', color: colors.ink },
  methodCard: { backgroundColor: colors.card, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 4 },
  method: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  methodDivider: { borderBottomWidth: 1, borderBottomColor: colors.line },
  methodColumn: { minHeight: 64, justifyContent: 'center', gap: 2, paddingVertical: 10 },
  methodName: { fontSize: 15, fontWeight: '500', color: colors.ink },
  start: { marginTop: 'auto', gap: 10 },
  error: { fontSize: 14, lineHeight: 21, color: colors.danger },
});
