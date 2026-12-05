import { Redirect, router } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { StopRail } from '@/components/StopRail';
import { BackButton, Badge, Caption, LoadState, RouteTypeBadge, Screen, Title } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { estimateTravelSec, toMinutes } from '@/lib/eta';
import { transit } from '@/lib/transit';
import { findBoardIndex } from '@/lib/trip';
import { useTrip } from '@/state/trip';
import { colors } from '@/theme';

export default function DestinationScreen() {
  const { stop, route, routeStops, boardIndex, setRouteStops, chooseDestination } = useTrip();
  const loaded = useAsync(route ? () => transit.routeStops(route) : undefined, [route?.id]);

  // 노선 정류장을 받으면 탑승 정류장 위치를 찾아 함께 저장한다.
  const foundBoardIndex = useMemo(
    () => (loaded.data && stop ? findBoardIndex(loaded.data, stop) : undefined),
    [loaded.data, stop],
  );
  useEffect(() => {
    if (loaded.data && foundBoardIndex !== undefined && foundBoardIndex >= 0) {
      setRouteStops(loaded.data, foundBoardIndex);
    }
  }, [loaded.data, foundBoardIndex, setRouteStops]);

  if (!stop || !route) return <Redirect href="/" />;

  const ready = routeStops !== undefined && boardIndex !== undefined;
  const after = ready ? routeStops.slice(boardIndex + 1) : [];
  const notOnRoute = foundBoardIndex === -1;

  const onPick = (offset: number) => {
    if (boardIndex === undefined) return;
    chooseDestination(boardIndex + 1 + offset);
    router.push('/confirm');
  };

  return (
    <Screen>
      <BackButton onPress={() => router.back()} />
      <View style={styles.header}>
        <View style={styles.routeLine}>
          <RouteTypeBadge type={route.type} />
          <Caption>{[route.no, route.endName ? `${route.endName} 방면` : undefined].filter(Boolean).join(' · ')}</Caption>
        </View>
        <Title>어디서 내리세요?</Title>
      </View>

      <FlatList
        data={after}
        keyExtractor={(item) => `${item.order}-${item.id}`}
        style={styles.card}
        contentContainerStyle={styles.cardBody}
        ListHeaderComponent={
          ready && after.length > 0 ? (
            <StopRail kind="board" first minHeight={56}>
              <View style={styles.rowInner}>
                <Text style={styles.boardName}>{stop.name}</Text>
                <Badge label="탑승" color={colors.accentSoft} textColor={colors.accentInk} />
              </View>
            </StopRail>
          ) : undefined
        }
        ListEmptyComponent={
          <LoadState
            loading={loaded.loading}
            error={
              loaded.error ??
              (notOnRoute ? '이 노선의 정류장 목록에서 탑승 정류장을 찾지 못했습니다. 다른 노선을 골라 주세요.' : undefined)
            }
            empty="이 정류장이 노선의 마지막 정류장입니다."
            onRetry={notOnRoute ? undefined : loaded.reload}
          />
        }
        renderItem={({ item, index }) => {
          const count = index + 1;
          const minutes =
            routeStops && boardIndex !== undefined
              ? toMinutes(estimateTravelSec(routeStops, boardIndex, boardIndex + count))
              : undefined;
          return (
            <Pressable
              onPress={() => onPick(index)}
              accessibilityRole="button"
              accessibilityLabel={`${item.name}, ${count}정거장`}
              style={({ pressed }) => pressed && styles.pressed}
            >
              <StopRail kind="upcoming" last={index === after.length - 1} minHeight={60}>
                <View style={[styles.rowInner, index < after.length - 1 && styles.divider]}>
                  <Text style={styles.stopName}>{item.name}</Text>
                  <Caption>
                    {count}정거장{minutes !== undefined ? ` · 약 ${minutes}분` : ''}
                  </Caption>
                </View>
              </StopRail>
            </Pressable>
          );
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: 6 },
  routeLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  card: { backgroundColor: colors.card, borderRadius: 16, flexGrow: 0 },
  cardBody: { paddingHorizontal: 16, paddingVertical: 4 },
  rowInner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.line },
  boardName: { fontSize: 16, fontWeight: '500', color: colors.sub, flexShrink: 1 },
  stopName: { fontSize: 16, fontWeight: '700', color: colors.ink, flexShrink: 1 },
  pressed: { opacity: 0.6 },
});
