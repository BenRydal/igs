import Papa from 'papaparse'
import type { CodeInterval } from '../core/types'

// IGS's own code file: every loaded code in one multi-code CSV, with a `person`
// column saying who each range labels.
//
//   code,start,end,person
//   teacher-stops-circle,60,120,teacher
//   corner-in-use,60,120,
//
// A blank person labels everyone. With the column present, who a range labels
// comes from the column alone and never from the file's name, so renaming the
// file or the browser's ` (1)` can't change it.

/**
 * The name exported code files are saved under. It must not look like
 * `<person>-codes`, though with the column present the name is ignored anyway.
 */
export const CODES_FILE_NAME = 'codes.csv'

/** Every range as a `code,start,end,person` CSV, in load order. */
export function generateCodesCSV(intervals: readonly CodeInterval[]): string {
  const data = intervals.map(({ code, startTime, endTime, person }) => [
    code,
    startTime,
    endTime,
    person ?? '',
  ])
  return Papa.unparse({ fields: ['code', 'start', 'end', 'person'], data })
}

/**
 * The person a `person` cell names, lowercased to match how people are named,
 * or undefined when it is blank. Cells arrive dynamically typed, so a person
 * named `2` comes as a number and a blank as null or ''.
 */
export function personFromColumn(value: unknown): string | undefined {
  if (value === null || value === undefined) return undefined
  const person = String(value).trim().toLowerCase()
  return person || undefined
}
