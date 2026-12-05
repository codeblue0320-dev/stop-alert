import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

import type { AlertBefore, TripPlan } from '@/lib/alertEngine';
import type { RouteRef, RouteStop, Stop } from '@/lib/transit';

/** 화면을 넘어가며 고른 내용. 알림 설정이 끝나면 TripPlan이 된다. */
interface TripState {
  stop?: Stop;
  route?: RouteRef;
  routeStops?: RouteStop[];
  boardIndex?: number;
  destIndex?: number;
  alertBefore: AlertBefore;
}

interface TripContextValue extends TripState {
  chooseStop(stop: Stop): void;
  chooseRoute(route: RouteRef): void;
  setRouteStops(stops: RouteStop[], boardIndex: number): void;
  chooseDestination(destIndex: number): void;
  setAlertBefore(value: AlertBefore): void;
  reset(): void;
  /** 탑승·하차 정류장이 모두 정해졌을 때만 값이 있다. */
  plan?: TripPlan;
}

const initial: TripState = { alertBefore: 1 };

const TripContext = createContext<TripContextValue | null>(null);

export function TripProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<TripState>(initial);

  const chooseStop = useCallback((stop: Stop) => setState({ alertBefore: 1, stop }), []);
  const chooseRoute = useCallback(
    (route: RouteRef) =>
      setState((s) => ({ alertBefore: s.alertBefore, stop: s.stop, route })),
    [],
  );
  const setRouteStops = useCallback(
    (routeStops: RouteStop[], boardIndex: number) =>
      setState((s) => ({ ...s, routeStops, boardIndex, destIndex: undefined })),
    [],
  );
  const chooseDestination = useCallback(
    (destIndex: number) => setState((s) => ({ ...s, destIndex })),
    [],
  );
  const setAlertBefore = useCallback(
    (alertBefore: AlertBefore) => setState((s) => ({ ...s, alertBefore })),
    [],
  );
  const reset = useCallback(() => setState(initial), []);

  const value = useMemo<TripContextValue>(() => {
    const { routeStops, boardIndex, destIndex, alertBefore } = state;
    const plan =
      routeStops && boardIndex !== undefined && destIndex !== undefined
        ? { stops: routeStops, boardIndex, destIndex, alertBefore }
        : undefined;
    return { ...state, plan, chooseStop, chooseRoute, setRouteStops, chooseDestination, setAlertBefore, reset };
  }, [state, chooseStop, chooseRoute, setRouteStops, chooseDestination, setAlertBefore, reset]);

  return <TripContext.Provider value={value}>{children}</TripContext.Provider>;
}

export function useTrip(): TripContextValue {
  const value = useContext(TripContext);
  if (!value) throw new Error('useTrip은 TripProvider 안에서만 쓸 수 있습니다.');
  return value;
}
