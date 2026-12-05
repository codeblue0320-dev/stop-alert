import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { colors, routeTypeStyle } from '@/theme';

/** 화면 공통 틀. 안전 영역과 좌우 여백을 맡는다. */
export function Screen({ children, dark = false }: { children: ReactNode; dark?: boolean }) {
  return (
    <SafeAreaView style={[styles.screen, dark && { backgroundColor: colors.night }]}>
      <View style={styles.screenBody}>{children}</View>
    </SafeAreaView>
  );
}

export function BackButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="뒤로"
      hitSlop={8}
      style={styles.back}
    >
      <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
        <Path d="M15 6l-6 6 6 6" stroke={colors.ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </Pressable>
  );
}

export function Chevron() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
      <Path d="M9 6l6 6-6 6" stroke={colors.sub} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function Title({ children }: { children: ReactNode }) {
  return (
    <Text style={styles.title} accessibilityRole="header">
      {children}
    </Text>
  );
}

export function Caption({ children, style }: { children: ReactNode; style?: object }) {
  return <Text style={[styles.caption, style]}>{children}</Text>;
}

export function Badge({ label, color, textColor = '#FFFFFF' }: { label: string; color: string; textColor?: string }) {
  return (
    <View style={[styles.badge, { backgroundColor: color }]}>
      <Text style={[styles.badgeText, { color: textColor }]}>{label}</Text>
    </View>
  );
}

export function RouteTypeBadge({ type }: { type: string }) {
  const { label, color } = routeTypeStyle(type);
  return (
    <View style={styles.badgeStart}>
      <Badge label={label} color={color} />
    </View>
  );
}

/** 눌러서 다음 화면으로 가는 목록 한 줄. */
export function RowCard({
  children,
  onPress,
  disabled = false,
  label,
}: {
  children: ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || !onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.rowCard, pressed && styles.pressed, disabled && styles.disabled]}
    >
      {children}
    </Pressable>
  );
}

/** 둘 또는 셋 중 하나를 고르는 버튼 묶음. */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View style={styles.segmented}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={String(option.value)}
            onPress={() => onChange(option.value)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            style={[styles.segment, selected && styles.segmentSelected]}
          >
            <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function PrimaryButton({ label, onPress, style }: { label: string; onPress: () => void; style?: ViewStyle }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.primary, pressed && styles.pressed, style]}
    >
      <Text style={styles.primaryText}>{label}</Text>
    </Pressable>
  );
}

/** 불러오는 중, 오류, 빈 결과를 한 곳에서 보여 준다. */
export function LoadState({
  loading,
  error,
  empty,
  onRetry,
}: {
  loading: boolean;
  error?: string;
  empty?: string;
  onRetry?: () => void;
}) {
  if (loading) {
    return (
      <View style={styles.state}>
        <ActivityIndicator color={colors.accent} />
        <Caption>불러오는 중</Caption>
      </View>
    );
  }
  if (error) {
    return (
      <View style={styles.state}>
        <Text style={styles.stateText}>{error}</Text>
        {onRetry ? (
          <Pressable onPress={onRetry} accessibilityRole="button" style={styles.retry}>
            <Text style={styles.retryText}>다시 시도</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }
  if (empty) {
    return (
      <View style={styles.state}>
        <Text style={styles.stateText}>{empty}</Text>
      </View>
    );
  }
  return null;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  screenBody: { flex: 1, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16, gap: 18 },
  back: { width: 44, height: 44, marginLeft: -10, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 30, lineHeight: 38, fontWeight: '800', letterSpacing: -0.5, color: colors.ink },
  caption: { fontSize: 13, lineHeight: 20, color: colors.sub },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  badgeStart: { alignSelf: 'flex-start' },
  badgeText: { fontSize: 12, fontWeight: '700' },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 76,
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: colors.card,
    borderRadius: 16,
  },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.55 },
  segmented: { flexDirection: 'row', gap: 4, padding: 4, backgroundColor: colors.line, borderRadius: 14 },
  segment: { flex: 1, height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  segmentSelected: { backgroundColor: colors.card },
  segmentText: { fontSize: 15, fontWeight: '700', color: colors.sub },
  segmentTextSelected: { color: colors.ink },
  primary: {
    height: 60,
    borderRadius: 16,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: { fontSize: 18, fontWeight: '800', color: '#FFFFFF' },
  state: { paddingVertical: 32, alignItems: 'center', gap: 12 },
  stateText: { fontSize: 15, lineHeight: 22, color: colors.sub, textAlign: 'center' },
  retry: { height: 44, paddingHorizontal: 20, borderRadius: 12, backgroundColor: colors.card, justifyContent: 'center' },
  retryText: { fontSize: 15, fontWeight: '700', color: colors.accent },
});
