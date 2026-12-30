import type { DataPoint } from '../../models/dataPoint'
import type { CodeInterval } from '../core/types'

/**
 * Rebuilds the labels of every given person from the code intervals, each from
 * the ranges that apply to them (see rangeLabelsPerson).
 *
 * Give it everyone who is loaded, not a subset: whether a person's range falls
 * back to labelling everyone depends on who else is there.
 */
export function stampPeople(
  people: readonly { name: string; dataTrail: DataPoint[] }[],
  intervals: readonly CodeInterval[]
): void {
  const loadedNames = new Set(people.map((person) => person.name.toLowerCase()))
  for (const { name, dataTrail } of people) {
    const own = intervals.filter((interval) => rangeLabelsPerson(interval, name, loadedNames))
    stampCodes(dataTrail, own)
  }
}

/**
 * Whether a range labels the points of the person called `name`. A range for one
 * person labels only them. If nobody of that name is loaded it labels everyone
 * instead, like a range with no person, so a whole-class file that happens to end
 * in `-codes` still works; once that person loads, the range moves to just them.
 *
 * Names match ignoring case: a range's person comes lowercased from its file
 * name, but a person renamed in IGS can have capitals. `loadedNames` must be
 * lowercased.
 */
export function rangeLabelsPerson(
  interval: CodeInterval,
  name: string,
  loadedNames: ReadonlySet<string>
): boolean {
  const { person } = interval
  return person === undefined || person === name.toLowerCase() || !loadedNames.has(person)
}

/**
 * The ranges with the `moved` ones, found by rangeKey, moved from person `from`
 * to person `to`. For renaming a person so their codes follow them: the rename
 * names the ranges it moves, so undo and redo move those and no others. Returns
 * the same array if no range moves.
 */
export function renamePerson(
  intervals: CodeInterval[],
  from: string,
  to: string,
  moved: ReadonlySet<string>
): CodeInterval[] {
  const oldPerson = from.toLowerCase()
  const moves = (interval: CodeInterval) =>
    interval.person === oldPerson && moved.has(rangeKey(interval))
  if (!intervals.some(moves)) return intervals
  const newPerson = to.toLowerCase()
  return intervals.map((interval) =>
    moves(interval) ? { ...interval, person: newPerson } : interval
  )
}

/**
 * Identifies a range by its code and times, leaving out the person. By value,
 * not object identity: undoing a clear restores copies of the ranges.
 */
export function rangeKey({ code, startTime, endTime }: CodeInterval): string {
  return JSON.stringify([code, startTime, endTime])
}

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
