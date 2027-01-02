/**
 * Type definitions for core data processing
 */

/**
 * Movement data CSV row structure
 * All headers are lowercase (transformed by PapaParse)
 */
export type MovementRow = {
  time: number
  x: number
  y: number
}

/**
 * GPS Movement data CSV row structure (lat/lng based)
 * Supports both 'lat/lng' and 'latitude/longitude' headers
 * All headers are lowercase (transformed by PapaParse)
 */
export type GPSMovementRow = {
  time: number
  lat?: number
  lng?: number
  latitude?: number
  longitude?: number
}

/**
 * Conversation data CSV row structure
 * All headers are lowercase (transformed by PapaParse)
 */
export type ConversationRow = {
  time: number
  speaker: string
  talk: string | number | boolean
}

/**
 * Single code CSV row structure (filename becomes code name)
 * All headers are lowercase (transformed by PapaParse)
 */
export type SingleCodeRow = {
  start: number
  end: number
}

/**
 * Multi-code CSV row structure (code name in column)
 * All headers are lowercase (transformed by PapaParse)
 */
export type MultiCodeRow = {
  code: string
  start: number
  end: number
  /** Optional column: who the row labels. Blank labels everyone. */
  person?: unknown
}

/**
 * Generic CSV row type - used for unknown/untyped rows
 */
export type CsvRow = Record<string, unknown>

/**
 * PapaParse result structure for typed CSV data
 */
export interface PapaParseResult<T = CsvRow> {
  data: T[]
  errors: Array<{
    type: string
    code: string
    message: string
    row?: number
  }>
  meta: {
    delimiter: string
    linebreak: string
    aborted: boolean
    truncated: boolean
    cursor?: number
    fields?: string[]
  }
}

/**
 * Stored movement data with filename
 */
export interface MovementDataFile {
  fileName: string
  csvData: MovementRow[]
}

/**
 * One code's time range, from a single- or multi-code file. Inclusive at both
 * ends. Not to be confused with CodeStore's CodeEntry, which is a code's name,
 * colour and on/off state.
 */
export interface CodeInterval {
  code: string
  startTime: number
  endTime: number
  /**
   * The person the range labels, lowercased: from a code file's `person`
   * column, from a file named `<person>-codes.csv` (see code-file-name), or
   * from saving a selection as a code. Absent for a range that labels everyone.
   */
  person?: string
}

/**
 * Example dropdown selection values
 */
export type ExampleId =
  | 'example-1'
  | 'example-2'
  | 'example-3'
  | 'example-4'
  | 'example-5'
  | 'example-6'
  | 'example-7'
  | 'example-8'
  | 'example-9'
  | 'example-10'
  | 'example-11'
  | 'example-12'
  | 'example-13'
  | 'example-14'
  | 'example-17'
  | 'example-18'
  | 'example-19'
  | 'example-20'

/**
 * Example dropdown selection. Only the selected value is consumed, and
 * callers dispatch plain `{ target: { value } }` objects (not real DOM
 * events), so the shape is deliberately minimal.
 */
export interface ExampleSelectEvent {
  target: { value: string }
}
