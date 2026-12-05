import { Redirect, router } from 'expo-router';
import { FlatList, StyleSheet, Text, View } from 'react-native';

import { BackButton, Caption, Chevron, LoadState, RouteTypeBadge, RowCard, Screen, Title } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { toMinutes } from '@/lib/eta';
import { transit, type RouteAtStop } from '@/lib/transit';
import { useTrip } from '@/state/trip';
import { colors } from '@/theme';

export default function RouteScreen() {
  const { stop, chooseRoute } = useTrip();
  const routes = useAsync(stop ? () => transit.routesAtStop(stop) : undefined, [stop?.id]);

  if (!stop) return <Redirect href="/" />;

  const onPick = (row: RouteAtStop) => {
    chooseRoute(row.route);
    router.push('/dest');
  };

  return (
    <Screen>
      <BackButton onPress={() => router.back()} />
      <View style={styles.header}>
        <Caption>{[stop.name, stop.direction].filter(Boolean).join(' · ')}</Caption>
        <Title>어떤 버스를 타세요?</Title>
      </View>

      <FlatList
        data={routes.data ?? []}
        keyExtractor={(row) => row.route.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={routes.data?.length ? <Caption style={styles.listLabel}>곧 도착하는 순</Caption> : undefined}
        ListEmptyComponent={
          <LoadState
            loading={routes.loading}
            error={routes.error}
            empty="이 정류장에 서는 노선 정보가 없습니다."
            onRetry={routes.reload}
          />
        }
        renderItem={({ item }) => (
          <RowCard onPress={() => onPick(item)} label={`${item.route.no}번 ${item.route.type}`}>
            <View style={styles.routeNo}>
              <RouteTypeBadge type={item.route.type} />
              <Text style={styles.routeNoText}>{item.route.no}</Text>
            </View>
            <View style={styles.rowText}>
              {/* 노선의 양 끝. 어느 쪽으로 가는 버스인지는 다음 화면의 정류장 목록에서 확인한다. */}
              {item.route.startName || item.route.endName ? (
                <Text style={styles.direction}>
                  {[item.route.startName, item.route.endName].filter(Boolean).join(' ↔ ')}
                </Text>
              ) : null}
              {item.arrival ? (
                <Text style={styles.arrival}>
                  {toMinutes(item.arrival.etaSec)}분 뒤 · {item.arrival.stopsAway}정거장 전
                </Text>
              ) : (
                <Caption>도착 정보 없음</Caption>
              )}
            </View>
            <Chevron />
          </RowCard>
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: 6 },
  list: { gap: 10, flexGrow: 1 },
  listLabel: { marginBottom: -2 },
  routeNo: { width: 84, gap: 4 },
  routeNoText: { fontSize: 26, lineHeight: 30, fontWeight: '800', color: colors.ink },
  rowText: { flex: 1, gap: 4 },
  direction: { fontSize: 15, fontWeight: '500', color: colors.ink },
  arrival: { fontSize: 14, fontWeight: '700', color: colors.accent },
});
