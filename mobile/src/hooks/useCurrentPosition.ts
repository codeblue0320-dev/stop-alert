import * as Location from 'expo-location';
import { useEffect, useState } from 'react';

import { usingSampleData } from '@/lib/transit';
import { SAMPLE_POSITION } from '@/lib/transit/sample';
import type { LatLng } from '@/lib/transit/types';

interface PositionState {
  position?: LatLng;
  /** 권한이 거부됐거나 위치를 못 잡았을 때의 안내 문구. */
  error?: string;
}

/**
 * 현재 위치를 한 번 가져온다. 앱을 쓰는 동안의 위치 권한만 요청한다.
 * 예시 데이터로 동작할 때는 권한을 묻지 않고 예시 위치를 쓴다.
 */
export function useCurrentPosition(): PositionState {
  const [state, setState] = useState<PositionState>(usingSampleData ? { position: SAMPLE_POSITION } : {});

  useEffect(() => {
    if (usingSampleData) return;
    let cancelled = false;
    (async () => {
      try {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (!permission.granted) {
          if (!cancelled) setState({ error: '위치 권한이 없어 주변 정류장을 찾을 수 없습니다. 설정에서 위치 권한을 허용해 주세요.' });
          return;
        }
        const found = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        if (!cancelled) setState({ position: { lat: found.coords.latitude, lng: found.coords.longitude } });
      } catch {
        if (!cancelled) setState({ error: '현재 위치를 가져오지 못했습니다. 잠시 뒤 다시 시도해 주세요.' });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}
