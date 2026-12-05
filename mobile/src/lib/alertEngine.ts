import { distanceM, pathLengthM, projectOnSegment } from './geo';
import type { LatLng, RouteStop } from './transit/types';

export type AlertBefore = 1 | 2 | 3;

/** 한 번의 탑승. 정류장 목록은 노선 순서대로 들어 있어야 한다. */
export interface TripPlan {
  stops: RouteStop[];
  /** 탑승 정류장의 stops 내 위치. */
  boardIndex: number;
  /** 하차 정류장의 stops 내 위치. */
  destIndex: number;
  /** 몇 정거장 전에 알릴지. */
  alertBefore: AlertBefore;
}

export interface TripProgress {
  /** 가장 최근에 지난(또는 도착한) 정류장의 stops 내 위치. */
  currentIndex: number;
  /** 하차 정류장까지 남은 정류장 수. */
  remainingStops: number;
  /** 하차 정류장까지 노선을 따라 남은 거리(m). */
  remainingM: number;
  /** 알림을 울려야 하는지. 한 번 true가 되면 계속 true다. */
  shouldAlert: boolean;
}

export interface EngineOptions {
  /** 이 거리 안으로 들어오면 그 정류장에 도착한 것으로 본다(m). */
  arriveRadiusM: number;
  /** 이번 판정에서 앞으로 몇 구간까지 살펴볼지. 노선이 같은 길을 되돌아올 때 건너뛰는 것을 막는다. */
  lookaheadSegments: number;
  /** 남은 거리가 이 값 이하면 정류장 수와 무관하게 알린다(m). */
  minRemainingM: number;
  /** 살펴본 구간에서 이보다 멀면 노선 전체에서 다시 찾는다(m). GPS가 한동안 끊겼다 잡힌 경우다. */
  offRouteM: number;
}

/** 초기값. 실제 탑승 테스트 결과로 조정한다. */
export const DEFAULT_OPTIONS: EngineOptions = {
  arriveRadiusM: 50,
  lookaheadSegments: 3,
  minRemainingM: 250,
  offRouteM: 200,
};

/** 이 정류장을 지나면 알림이 울린다. 탑승 정류장보다 앞설 수는 없다. */
export function alertStopIndex(plan: TripPlan): number {
  return Math.max(plan.boardIndex, plan.destIndex - plan.alertBefore);
}

export function initialProgress(plan: TripPlan): TripProgress {
  return {
    currentIndex: plan.boardIndex,
    remainingStops: plan.destIndex - plan.boardIndex,
    remainingM: pathLengthM(plan.stops, plan.boardIndex, plan.destIndex),
    shouldAlert: false,
  };
}

/**
 * 현재 위치로 진행 상황을 갱신한다.
 * 진행은 뒤로 가지 않는다. GPS가 튀어도 이미 지난 정류장으로 되돌아가지 않는다.
 */
export function evaluate(
  plan: TripPlan,
  position: LatLng,
  previous: TripProgress = initialProgress(plan),
  options: EngineOptions = DEFAULT_OPTIONS,
): TripProgress {
  const { stops, destIndex } = plan;
  const start = Math.min(previous.currentIndex, destIndex);

  if (start >= destIndex) {
    return { currentIndex: destIndex, remainingStops: 0, remainingM: 0, shouldAlert: true };
  }

  // 현재 구간부터 몇 구간 앞까지만 보고, 위치에서 가장 가까운 구간을 고른다.
  const nearest = (from: number, to: number) => {
    let segment = from;
    let t = 0;
    let distance = Number.POSITIVE_INFINITY;
    for (let i = from; i <= to; i += 1) {
      const projection = projectOnSegment(position, stops[i], stops[i + 1]);
      if (projection.distanceM < distance) {
        distance = projection.distanceM;
        segment = i;
        t = projection.t;
      }
    }
    return { segment, t, distance };
  };

  let best = nearest(start, Math.min(destIndex - 1, start + options.lookaheadSegments - 1));
  if (best.distance > options.offRouteM) {
    // 터널 등으로 GPS가 끊겼다 잡히면 여러 정류장을 건너뛴 위치일 수 있다.
    best = nearest(start, destIndex - 1);
  }
  const bestSegment = best.segment;
  const bestT = best.t;

  // 구간의 끝 정류장에 충분히 가까우면 그 정류장에 도착한 것으로 본다.
  const segmentEnd = stops[bestSegment + 1];
  const arrivedAtEnd = distanceM(position, segmentEnd) <= options.arriveRadiusM;
  const currentIndex = Math.max(start, arrivedAtEnd ? bestSegment + 1 : bestSegment);

  const remainingM =
    currentIndex >= destIndex
      ? 0
      : arrivedAtEnd
        ? pathLengthM(stops, currentIndex, destIndex)
        : (1 - bestT) * distanceM(stops[bestSegment], segmentEnd) +
          pathLengthM(stops, bestSegment + 1, destIndex);

  const remainingStops = Math.max(0, destIndex - currentIndex);
  const passedAlertStop = currentIndex >= alertStopIndex(plan) && currentIndex > plan.boardIndex;
  const closeEnough = remainingM <= options.minRemainingM;

  // 탑승 정류장이 곧 알림 정류장인 짧은 여정은, 남은 구간의 절반을 지나면 알린다.
  const tripM = pathLengthM(stops, plan.boardIndex, destIndex);
  const shortTrip = alertStopIndex(plan) === plan.boardIndex;
  const halfway = shortTrip && remainingM <= tripM / 2;

  return {
    currentIndex,
    remainingStops,
    remainingM,
    shouldAlert: previous.shouldAlert || passedAlertStop || closeEnough || halfway,
  };
}
