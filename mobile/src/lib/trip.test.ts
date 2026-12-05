import { describe, expect, it } from 'vitest';

import { findBoardIndex } from './trip';
import type { RouteStop, Stop } from './transit/types';

// 2026-12-06 계룡 2002번 실제 응답의 일부. 같은 길을 갔다가 돌아오므로 가까운 정류장이 두 번 나온다.
const routeStops: RouteStop[] = [
  { id: 'GRB8001419', name: '대전역', order: 5, lat: 36.332737, lng: 127.431725 },
  { id: 'GRB8002994', name: '목척교', order: 6, lat: 36.3305, lng: 127.4285 },
  { id: 'GRB8002995', name: '목척교', order: 117, lat: 36.3303, lng: 127.4287 },
  { id: 'GRB8001418', name: '대전역', order: 118, lat: 36.33254, lng: 127.43213 },
  { id: 'GRB8001872', name: '삼성네거리', order: 119, lat: 36.3352, lng: 127.4341 },
];

const daejeonStation: Stop = { id: 'DJB8001418', name: '대전역', cityCode: '25', lat: 36.33254, lng: 127.43213 };

describe('findBoardIndex', () => {
  it('정류장 ID가 같으면 그 자리', () => {
    expect(findBoardIndex(routeStops, { ...daejeonStation, id: 'GRB8001418' })).toBe(3);
  });

  it('다른 지역 ID로 등록된 같은 정류장도 찾는다', () => {
    const stop = { ...daejeonStation, aliases: [{ id: 'GRB8001418', cityCode: '34070' }] };
    expect(findBoardIndex(routeStops, stop)).toBe(3);
  });

  it('ID가 전혀 안 맞으면 가장 가까운 정류장', () => {
    expect(findBoardIndex(routeStops, daejeonStation)).toBe(3);
  });

  it('근처에 정류장이 없으면 -1', () => {
    expect(findBoardIndex(routeStops, { ...daejeonStation, lat: 36.4, lng: 127.5 })).toBe(-1);
  });
});
