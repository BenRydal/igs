/**
 * Classifies files the user picks for import, before they are loaded, so the
 * import dialog can say what each file is and what is still missing, and the
 * loader can process them in a safe order.
 *
 * CSV classification reads only the header line, mirroring the header tests in
 * CoreUtils (core-utils.ts). It is a preview: Core still validates rows when the
 * file is actually loaded.
 */

import { getFileExtension } from '../validation/file-types'

export type ImportKind =
  | 'floorplan'
  | 'movement'
  | 'gps'
  | 'conversation'
  | 'codes'
  | 'video'
  | 'unknown'

/** Classifies a CSV by its header line. Order matches Core.processResultsData:
 *  GPS, movement, codes (multi before single), then conversation. */
export function classifyCsvHeaders(headerLine: string): ImportKind {
  const headers = headerLine
    .replace(/^\uFEFF/, '')
    .toLowerCase()
    .split(',')
    .map((h) => h.trim().replace(/"/g, ''))
  const has = (...names: string[]) => names.every((n) => headers.includes(n))

  if (has('time', 'lat', 'lng') || has('time', 'latitude', 'longitude')) return 'gps'
  if (has('time', 'x', 'y')) return 'movement'
  if (has('start', 'end')) return 'codes'
  if (has('time', 'speaker', 'talk')) return 'conversation'
  return 'unknown'
}

function readHeaderLine(file: File): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader()
    reader.onload = (e) => resolve(String(e.target?.result ?? '').split(/\r?\n/)[0] ?? '')
    reader.onerror = () => resolve('')
    // The header line is all we need; 1KB is ample.
    reader.readAsText(file.slice(0, 1024))
  })
}

const FLOOR_PLAN_EXTENSIONS = ['png', 'jpg', 'jpeg']

/** Floor plans are images; no need to read the file to tell. */
export function isFloorPlanFile(file: File): boolean {
  return FLOOR_PLAN_EXTENSIONS.includes(getFileExtension(file.name))
}

export async function detectFileKind(file: File): Promise<ImportKind> {
  if (isFloorPlanFile(file)) return 'floorplan'
  switch (getFileExtension(file.name)) {
    case 'mp4':
      return 'video'
    case 'gpx':
    case 'kml':
      return 'gps'
    case 'csv':
      return classifyCsvHeaders(await readHeaderLine(file))
    default:
      return 'unknown'
  }
}

/** Lower loads first. Floor plans and video have no dependencies; movement
 *  creates the people that conversation and codes attach to. */
const PROCESSING_ORDER: Record<ImportKind, number> = {
  floorplan: 0,
  video: 0,
  gps: 1,
  movement: 1,
  conversation: 2,
  codes: 3,
  unknown: 4,
}

export async function sortFilesForImport(files: File[]): Promise<File[]> {
  const kinds = await Promise.all(files.map(detectFileKind))
  return files
    .map((file, i) => ({ file, order: PROCESSING_ORDER[kinds[i]] }))
    .sort((a, b) => a.order - b.order)
    .map((f) => f.file)
}
