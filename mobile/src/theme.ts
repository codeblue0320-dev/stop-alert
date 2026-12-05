export const colors = {
  bg: '#F4F5F7',
  card: '#FFFFFF',
  ink: '#14171C',
  sub: '#5B6472',
  line: '#E4E7EC',
  rail: '#C5CBD4',
  accent: '#1F5FE0',
  accentSoft: '#E8EEFC',
  accentInk: '#1747B0',
  green: '#17773F',
  red: '#C7302B',
  danger: '#B3261E',
  amber: '#FFB020',
  amberDot: '#F2A100',
  amberSoft: '#FFF1D6',
  amberInk: '#6B4200',
  night: '#0E1116',
  nightCard: '#1C222B',
  nightText: '#E6E9EE',
  nightSub: '#C9CED6',
  nightMute: '#9AA3AF',
} as const;

/** 노선 유형 이름("간선버스" 등)을 짧은 라벨과 색으로 바꾼다. 색 외에 라벨로도 구분된다. */
export function routeTypeStyle(type: string): { label: string; color: string } {
  if (type.includes('광역') || type.includes('급행') || type.includes('직행')) {
    return { label: type.replace('버스', ''), color: colors.red };
  }
  if (type.includes('지선') || type.includes('마을')) {
    return { label: type.replace('버스', ''), color: colors.green };
  }
  return { label: type.replace('버스', '') || '버스', color: colors.accent };
}
