import type { DataPoint } from '../../models/dataPoint'
import type { CodeInterval } from '../core/types'

/**
 * Rebuilds every point's `codes` from the code intervals.
 *
 * Each point's labels are cleared and then filled in from scratch, so the
 * result depends only on the trail's times and the intervals, never on what
 * the points held before. Boundaries are inclusive at both ends.
 *
 * The trail must be sorted by time (`time ?? 0`), as finalizeUserData leaves
 * it: both boundaries come from a binary search, so stamping costs
 * O(intervals x log points) plus the points each interval covers, rather than
 * a full trail scan per interval.
 */
export function stampCodes(trail: DataPoint[], intervals: readonly CodeInterval[]): void {
  for (const point of trail) point.codes = []
  for (const { code, startTime, endTime } of intervals) {
    const startIndex = firstIndexAtOrAfter(trail, startTime)
    const endIndex = lastIndexAtOrBefore(trail, endTime)
    if (startIndex === -1 || endIndex === -1) continue

    for (let i = startIndex; i <= endIndex; i++) {
      if (!trail[i].codes.includes(code)) trail[i].codes.push(code)
    }
  }
}

/**
 * First index whose time is at or after `time`, or -1 if there is none.
 *
 * The search runs on `time ?? 0`, matching how finalizeUserData sorts, then
 * steps over any null-time points at the boundary so a null-time point is
 * never the index returned. Finalized trails hold no null times, so that step
 * is normally a no-op.
 */
export function firstIndexAtOrAfter(trail: DataPoint[], time: number): number {
  let low = 0
  let high = trail.length
  while (low < high) {
    const mid = (low + high) >>> 1
    if ((trail[mid].time ?? 0) >= time) high = mid
    else low = mid + 1
  }
  while (low < trail.length && trail[low].time === null) low++
  return low === trail.length ? -1 : low
}

/** Last index whose time is at or before `time`, or -1 if there is none. */
export function lastIndexAtOrBefore(trail: DataPoint[], time: number): number {
  let low = 0
  let high = trail.length
  while (low < high) {
    const mid = (low + high) >>> 1
    if ((trail[mid].time ?? 0) <= time) low = mid + 1
    else high = mid
  }
  let index = low - 1
  while (index >= 0 && trail[index].time === null) index--
  return index
}
