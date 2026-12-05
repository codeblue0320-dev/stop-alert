import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { Caption, Chevron, LoadState, RowCard, Screen, Segmented, Title } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { useCurrentPosition } from '@/hooks/useCurrentPosition';
import { useTripRuntime } from '@/hooks/useTripRuntime';
import { transit, usingSampleData, type Stop } from '@/lib/transit';
import { useTrip } from '@/state/trip';
import { colors } from '@/theme';

type Mode = 'bus' | 'subway';

export default function NearbyScreen() {
  const [mode, setMode] = useState<Mode>('bus');
  const { position, error: positionError } = useCurrentPosition();
  const { chooseStop } = useTrip();
  const active = useTripRuntime();

  const stops = useAsync(position ? () => transit.nearbyStops(position) : undefined, [position?.lat, position?.lng]);

  const onPick = (stop: Stop) => {
    chooseStop(stop);
    router.push('/route');
  };

  return (
    <Screen>
      <View style={styles.header}>
        {usingSampleData ? <Caption>예시 데이터로 보는 중</Caption> : <Caption>현재 위치 기준</Caption>}
        <Title>어디서 타세요?</Title>
      </View>

      {active.status !== 'idle' && active.meta ? (
        <Pressable
          onPress={() => router.push('/riding')}
          accessibilityRole="button"
          style={({ pressed }) => [styles.activeTrip, pressed && styles.pressed]}
        >
          <Text style={styles.activeTripText}>
            알림 켜짐 · {active.meta.routeNo}번 {active.meta.destinationName}까지
          </Text>
          <Chevron />
        </Pressable>
      ) : null}

      <Segmented<Mode>
        value={mode}
        onChange={setMode}
        options={[
          { value: 'bus', label: '버스' },
          { value: 'subway', label: '전철' },
        ]}
      />

      {mode === 'subway' ? (
        <View style={styles.notice}>
          <Text style={styles.noticeTitle}>전철은 다음 버전에서 지원합니다</Text>
          <Caption>버스 알림이 실제 탑승에서 검증된 뒤 수도권 전철을 추가합니다.</Caption>
        </View>
      ) : (
        <FlatList
          data={stops.data ?? []}
          keyExtractor={(stop) => stop.id}
          contentContainerStyle={styles.list}
          ListHeaderComponent={stops.data?.length ? <Caption style={styles.listLabel}>가까운 순</Caption> : undefined}
          ListEmptyComponent={
            <LoadState
              loading={!positionError && (stops.loading || !position)}
              error={positionError ?? stops.error}
              empty="주변 500m 안에 정류장이 없습니다."
              onRetry={positionError ? undefined : stops.reload}
            />
          }
          renderItem={({ item }) => (
            <RowCard onPress={() => onPick(item)} label={`${item.name} ${item.direction ?? ''}`}>
              <View style={styles.rowText}>
                <Text style={styles.stopName}>{item.name}</Text>
                <Caption>
                  {[item.direction, item.no ? (item.direction ? item.no : `정류장 번호 ${item.no}`) : undefined]
                    .filter(Boolean)
                    .join(' · ') || '정류장'}
                </Caption>
              </View>
              {item.distanceM !== undefined ? <Text style={styles.distance}>{item.distanceM}m</Text> : null}
              <Chevron />
            </RowCard>
          )}
        />
      )}

      <Caption>타는 곳, 노선, 내릴 곳만 고르면 알림이 켜집니다.</Caption>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: 4, paddingTop: 20 },
  list: { gap: 10, flexGrow: 1 },
  listLabel: { marginBottom: -2 },
  rowText: { flex: 1, gap: 4 },
  stopName: { fontSize: 17, fontWeight: '700', color: colors.ink },
  distance: { fontSize: 16, fontWeight: '700', color: colors.accent },
  activeTrip: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: colors.accentSoft,
  },
  activeTripText: { fontSize: 15, fontWeight: '700', color: colors.accentInk, flexShrink: 1 },
  pressed: { opacity: 0.7 },
  notice: { backgroundColor: colors.card, borderRadius: 16, padding: 18, gap: 6, flexGrow: 0 },
  noticeTitle: { fontSize: 17, fontWeight: '700', color: colors.ink },
});
