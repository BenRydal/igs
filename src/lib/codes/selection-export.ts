import { formatTime } from '../utils/format'
import type { ConfigStoreState } from '../../stores/configStore'
import type { CodeInterval } from '../core/types'

// Saving the current selection as a code: whose times it covers, whom it
// labels, the name it suggests, and the summary shown once it is saved.

/** A stretch of time, in seconds. */
export type TimeRange = { start: number; end: number }

/**
 * Whose times a saved selection covers and whose points it labels.
 *
 * - `person`: one person's times, labelling only them.
 * - `everyone-while-person`: one person's times, labelling everyone.
 * - `everyone-while-anyone`: the times any selected person matches, labelling
 *   everyone.
 */
export type CodeScope = 'person' | 'everyone-while-person' | 'everyone-while-anyone'

/** Whether a scope reads its times from one chosen person. */
export function scopeUsesPerson(scope: CodeScope): boolean {
  return scope !== 'everyone-while-anyone'
}

/**
 * The times a saved selection covers.
 *
 * `rangesOf` gives a person's times under the current filters; `people` are
 * the selected people, and `person` the chosen one for the scopes that need one.
 */
export function selectionRanges(options: {
  scope: CodeScope
  person: string
  people: readonly string[]
  rangesOf: (person: string) => TimeRange[]
}): TimeRange[] {
  const { scope, person, people, rangesOf } = options
  return scope === 'everyone-while-anyone'
    ? mergeRanges(people.flatMap((name) => rangesOf(name)))
    : rangesOf(person)
}

/**
 * The selection's ranges as code intervals: labelling only `person` for the
 * `person` scope, everyone otherwise.
 */
export function selectionIntervals(
  ranges: readonly TimeRange[],
  options: { scope: CodeScope; code: string; person: string }
): CodeInterval[] {
  const { scope, code, person } = options
  return ranges.map(({ start, end }) => ({
    code,
    startTime: start,
    endTime: end,
    ...(scope === 'person' ? { person: person.toLowerCase() } : {}),
  }))
}

/**
 * The ranges sorted, with any that overlap or touch joined into one: the
 * times covered by at least one of them.
 */
export function mergeRanges(ranges: readonly TimeRange[]): TimeRange[] {
  const sorted = [...ranges].sort((a, b) => a.start - b.start)
  const merged: TimeRange[] = []
  for (const { start, end } of sorted) {
    const last = merged[merged.length - 1]
    if (last && start <= last.end) last.end = Math.max(last.end, end)
    else merged.push({ start, end })
  }
  return merged
}

/** The filter switches that decide what the movement drawing shows. */
export type FilterToggles = Pick<
  ConfigStoreState,
  'movementToggle' | 'stopsToggle' | 'circleToggle' | 'sliceToggle' | 'highlightToggle'
>

/**
 * What the current filters select, e.g. 'stops-circle'.
 *
 * Parts combine the way the drawing combines filters: one of movement/stops
 * (movement wins), then one of circle/slice/highlight. 'selection' stands in
 * when no filter is on.
 */
export function describeSelection(toggles: FilterToggles): string {
  const parts: string[] = []
  if (toggles.movementToggle) parts.push('movement')
  else if (toggles.stopsToggle) parts.push('stops')
  if (toggles.circleToggle) parts.push('circle')
  else if (toggles.sliceToggle) parts.push('slice')
  else if (toggles.highlightToggle) parts.push('highlight')
  if (parts.length === 0) parts.push('selection')
  return parts.join('-')
}

/**
 * What the current filters select, in words that finish "while Teacher is …":
 * 'stopped in the circle', 'moving', 'in the highlighted area'. 'shown' stands
 * in when no filter is on. Combines filters as describeSelection does.
 */
export function describeFiltersInWords(toggles: FilterToggles): string {
  const parts: string[] = []
  if (toggles.movementToggle) parts.push('moving')
  else if (toggles.stopsToggle) parts.push('stopped')
  if (toggles.circleToggle) parts.push('in the circle')
  else if (toggles.sliceToggle) parts.push('in the slice')
  else if (toggles.highlightToggle) parts.push('in the highlighted area')
  if (parts.length === 0) parts.push('shown')
  return parts.join(' ')
}

/** Lowercase, with runs of anything but letters and digits turned into one '-'. */
function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/**
 * A code name describing the current selection, e.g. 'teacher-stops-circle':
 * the person's name, slugged, then describeSelection. The name is left out if
 * it slugs to nothing.
 */
export function suggestCodeName(userName: string, toggles: FilterToggles): string {
  const name = slug(userName)
  const selection = describeSelection(toggles)
  return name ? `${name}-${selection}` : selection
}

/**
 * The name suggested for a scope: 'teacher-stops-circle' for one person,
 * 'while-teacher-stops-circle' for everyone while they match, and
 * 'anyone-stops-circle' for everyone while anyone matches.
 */
export function suggestScopeCodeName(
  scope: CodeScope,
  person: string,
  toggles: FilterToggles
): string {
  if (scope === 'everyone-while-anyone') return suggestCodeName('anyone', toggles)
  const name = suggestCodeName(person, toggles)
  return scope === 'everyone-while-person' ? `while-${name}` : name
}

/**
 * A code name as the code list stores it: trimmed and lowercased, as a code
 * file's code names are when it loads.
 */
export function normalizeCodeName(name: string): string {
  return name.trim().toLowerCase()
}

/** `name`, or `name-2`, `name-3`, … if it is taken. */
export function uniqueCodeName(name: string, taken: readonly string[]): string {
  if (!taken.includes(name)) return name
  let n = 2
  while (taken.includes(`${name}-${n}`)) n++
  return `${name}-${n}`
}

/** e.g. '3 intervals (1:05 total)'. */
export function summarizeIntervals(ranges: readonly TimeRange[]): string {
  const total = ranges.reduce((sum, { start, end }) => sum + (end - start), 0)
  const count = ranges.length
  return `${count} ${count === 1 ? 'interval' : 'intervals'} (${formatTime(total)} total)`
}
