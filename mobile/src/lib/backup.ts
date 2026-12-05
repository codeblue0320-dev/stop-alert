import type { TripProgress } from './alertEngine';
import { estimateRemainingSec } from './eta';

/**
 * 예비 알람 시각 계산.
 *
 * 위치를 받는 동안에는 위치로 알린다. 터널이나 절전 때문에 위치가 끊기면 알림이 울리지 않으므로,
 * "마지막으로 확인된 위치에서 계산한 도착 예상 시각"에 울리는 알람을 기기에 따로 걸어 둔다.
 * 위치를 받을 때마다 이 시각을 다시 계산해 뒤로 미루므로, 위치가 정상이면 예비 알람은 울리지 않는다.
 */

/** 도착 예상 시각보다 이만큼 일찍 울린다(초). */
const LEAD_SEC = 120;
/** 아무리 가까워도 지금부터 이 시간은 지난 뒤에 울린다(초). 위치 알림이 먼저 울릴 여유다. */
const MIN_DELAY_SEC = 45;
/** 새 시각이 걸어 둔 시각보다 이만큼 이상 늦으면 뒤로 미룬다(ms). 위치가 오는 동안에는 울리지 않게 하려면 자주 미뤄야 한다. */
const PUSH_LATER_MS = 15_000;
/** 새 시각이 걸어 둔 시각보다 이만큼 이상 이르면 앞당긴다(ms). */
const PULL_EARLIER_MS = 45_000;

/** 지금 진행 상황에서 예비 알람이 울려야 할 시각(ms). */
export function backupAlarmTime(progress: TripProgress, now: number): number {
  // 남은 거리로 계산하므로, 버스가 예상 속도로 달리는 동안에는 시각이 거의 그대로다.
  // 그래서 알람을 다시 거는 일은 버스가 멈춰 있거나 예상보다 느릴 때로 한정된다.
  const travelSec = estimateRemainingSec(progress.remainingM, progress.remainingStops);
  return now + Math.max(MIN_DELAY_SEC, travelSec - LEAD_SEC) * 1000;
}

/**
 * 걸어 둔 시각과 새 시각이 충분히 다를 때만 다시 건다. 위치가 올 때마다 다시 걸지 않기 위해서다.
 * 도착이 가까워지면 새 시각이 계속 "지금부터 45초 뒤"가 되므로, 위치가 오는 동안에는
 * 15초마다 뒤로 밀리고, 위치가 끊기면 45초 안에 울린다.
 */
export function shouldReschedule(scheduledAt: number | undefined, nextAt: number): boolean {
  if (scheduledAt === undefined) return true;
  return nextAt - scheduledAt >= PUSH_LATER_MS || scheduledAt - nextAt >= PULL_EARLIER_MS;
}
