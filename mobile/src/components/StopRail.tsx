import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { colors } from '@/theme';

export type DotKind = 'board' | 'passed' | 'current' | 'upcoming' | 'alert' | 'dest';

/**
 * 정류장 목록 왼쪽의 세로 선과 점.
 * 점의 모양과 크기로도 구분되도록 종류마다 다르게 그린다.
 */
export function StopRail({
  kind,
  first = false,
  last = false,
  active = false,
  children,
  minHeight = 56,
}: {
  kind: DotKind;
  first?: boolean;
  last?: boolean;
  /** 아래로 이어지는 선을 진행 방향 색으로 칠할지. */
  active?: boolean;
  children: ReactNode;
  minHeight?: number;
}) {
  const lineColor = active ? colors.accent : colors.rail;
  return (
    <View style={[styles.row, { minHeight }]}>
      <View style={styles.rail}>
        <View style={[styles.line, !first && { backgroundColor: kind === 'passed' ? colors.rail : lineColor }]} />
        <View style={dotStyles[kind]} />
        <View style={[styles.line, !last && { backgroundColor: lineColor }]} />
      </View>
      <View style={styles.content}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'stretch', gap: 14 },
  rail: { width: 20, alignItems: 'center' },
  line: { flex: 1, width: 2 },
  content: { flex: 1, justifyContent: 'center' },
});

const dotStyles = StyleSheet.create({
  board: { width: 14, height: 14, borderRadius: 7, backgroundColor: colors.accent },
  passed: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.rail },
  current: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.accent,
    borderWidth: 3,
    borderColor: '#D9E4FB',
  },
  upcoming: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: colors.accent,
    backgroundColor: colors.card,
  },
  alert: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.amberDot },
  dest: { width: 14, height: 14, borderRadius: 7, backgroundColor: colors.ink },
});
