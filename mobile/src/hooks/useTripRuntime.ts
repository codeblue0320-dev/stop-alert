import { useSyncExternalStore } from 'react';

import { getTrip, subscribeTrip, type TripSnapshot } from '@/lib/tripRuntime';

/** 진행 중인 탑승 상태를 화면에서 읽는다. 백그라운드에서 바뀐 값도 바로 반영된다. */
export function useTripRuntime(): TripSnapshot {
  return useSyncExternalStore(subscribeTrip, getTrip, getTrip);
}
