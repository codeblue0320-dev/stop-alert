import { evaluate, initialProgress, type TripPlan, type TripProgress } from './alertEngine';
import type { LatLng } from './transit/types';

/**
 * 진행 중인 탑승 하나의 상태.
 *
 * 화면(React)과 백그라운드 위치 작업이 같은 값을 봐야 해서, React 상태가 아니라
 * 모듈 수준의 저장소로 둔다. 앱 프로세스가 살아 있는 동안만 유지된다.
 */

export type TripStatus = 'idle' | 'tracking' | 'alerting';

export interface TripMeta {
  routeNo: string;
  destinationName: string;
}

export interface TripSnapshot {
  status: TripStatus;
  plan?: TripPlan;
  meta?: TripMeta;
  progress?: TripProgress;
  /** 마지막으로 위치를 받은 시각(ms). 한 번도 못 받았으면 없다. */
  lastFixAt?: number;
  /** 시험 알림으로 울리는 중인지. 시험 알림은 해제해도 탑승이 끝나지 않고 안내가 이어진다. */
  testAlert?: boolean;
}

type Listener = (snapshot: TripSnapshot) => void;

let snapshot: TripSnapshot = { status: 'idle' };
const listeners = new Set<Listener>();

function publish(next: TripSnapshot) {
  snapshot = next;
  for (const listener of listeners) listener(snapshot);
}

export function getTrip(): TripSnapshot {
  return snapshot;
}

export function subscribeTrip(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 새 탑승을 시작한다. 진행 중이던 탑승이 있으면 덮어쓴다. */
export function beginTrip(plan: TripPlan, meta: TripMeta): void {
  publish({ status: 'tracking', plan, meta, progress: initialProgress(plan) });
}

/**
 * 위치 하나를 반영한다.
 * 이번 위치로 알림 조건이 "처음" 충족됐을 때만 true를 돌려준다. 알림은 그때 한 번만 울린다.
 */
export function applyPosition(position: LatLng, now: number = Date.now()): boolean {
  const { plan, progress, status } = snapshot;
  if (!plan || !progress || status === 'idle') return false;

  const next = evaluate(plan, position, progress);
  const firstAlert = next.shouldAlert && status !== 'alerting';
  publish({
    ...snapshot,
    progress: next,
    lastFixAt: now,
    status: next.shouldAlert ? 'alerting' : status,
    // 시험 알림이 울리는 사이에 실제 알림 조건이 되면, 그때부터는 실제 알림이다.
    testAlert: next.shouldAlert ? undefined : snapshot.testAlert,
  });
  return firstAlert;
}

/**
 * 알림 상태로 바꾼다.
 * 예비 알람처럼 위치 판정을 거치지 않고 울린 알림을 앱이 뒤늦게 알았을 때 쓴다.
 * 앱이 꺼졌다 켜져 탑승 정보가 없으면, 알림에 담아 둔 노선과 하차 정류장 이름만으로 채운다.
 * test가 true이고 탑승 중이면 시험 알림으로 표시해, 해제한 뒤 탑승을 이어 갈 수 있게 한다.
 */
export function raiseAlert(meta?: TripMeta, test: boolean = false): void {
  if (snapshot.status === 'alerting') return;
  const nextMeta = snapshot.meta ?? meta;
  if (!nextMeta) return;
  publish({
    ...snapshot,
    meta: nextMeta,
    status: 'alerting',
    testAlert: test && snapshot.status === 'tracking' ? true : undefined,
  });
}

/** 지금 울리는 것이 시험 알림이어서, 해제하면 탑승을 이어 갈 수 있는지. */
export function canResumeTrip(): boolean {
  return snapshot.status === 'alerting' && snapshot.testAlert === true && snapshot.plan !== undefined;
}

/** 시험 알림을 끝내고 추적 상태로 돌아간다. 돌아갔으면 true. */
export function resumeTrip(): boolean {
  if (!canResumeTrip()) return false;
  publish({ ...snapshot, status: 'tracking', testAlert: undefined });
  return true;
}

/** 탑승을 끝낸다. 알림 해제, 취소 모두 이 함수를 쓴다. */
export function endTrip(): void {
  publish({ status: 'idle' });
}
