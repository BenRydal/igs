import Papa from 'papaparse'
import { formatTime } from '../utils/format'
import type { ConfigStoreState } from '../../stores/configStore'

// Helpers for exporting the current selection as a code file: the file's
// contents, its suggested code name, and the summary shown once it is saved.

/**
 * Generate a multi-code CSV (code,start,end) from parallel arrays of start and
 * end times, all rows carrying the same code name.
 */
export function generateCodeCSV(code: string, startTimes: number[], endTimes: number[]): string {
  if (startTimes.length !== endTimes.length) {
    throw new Error(
      `generateCodeCSV: startTimes length (${startTimes.length}) !== endTimes length (${endTimes.length})`
    )
  }
  const data = startTimes.map((start, i) => [code, start, endTimes[i]])
  return Papa.unparse({ fields: ['code', 'start', 'end'], data })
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
 * A code name describing the current selection, e.g. 'teacher-stops-circle':
 * the person's name, slugged, then describeSelection. The name is left out if
 * it slugs to nothing.
 */
export function suggestCodeName(userName: string, toggles: FilterToggles): string {
  const slug = userName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  const selection = describeSelection(toggles)
  return slug ? `${slug}-${selection}` : selection
}

/** e.g. '3 intervals (1:05 total)'. */
export function summarizeIntervals(startTimes: number[], endTimes: number[]): string {
  const total = startTimes.reduce((sum, start, i) => sum + (endTimes[i] - start), 0)
  const count = startTimes.length
  return `${count} ${count === 1 ? 'interval' : 'intervals'} (${formatTime(total)} total)`
}
