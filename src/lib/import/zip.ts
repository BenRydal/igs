/**
 * Unpacks a ZIP chosen for import into the files inside it, so the import
 * dialog can list, classify and load them as if they had been picked one by one.
 *
 * The common case is a Mondrian Transcription export: a flat ZIP of one
 * `x,y,time` CSV per person, `<person>-codes.csv` files and `floor-plan.png`,
 * all of which IGS reads as they are.
 */

import { unzip, type Unzipped, type UnzipFileFilter } from 'fflate'
import { getFileExtension, SUPPORTED_EXTENSIONS } from '../validation/file-types'
import { FILE_SIZE_LIMITS, formatFileSize, getFileSizeLimit } from '../validation/rules'

/** Thrown with a message meant to be shown to the user as-is. */
export class ZipImportError extends Error {}

export interface ZipContents {
  files: File[]
  /** Entries of a type IGS doesn't read, by base name. */
  unsupported: string[]
  /** Entries over their type's size limit, by base name. */
  oversized: string[]
}

// A Mondrian session archive (`.mondrian.zip`) holds its drawing as binary
// chunks described by this manifest, which only Mondrian can read back.
const SESSION_MANIFEST = 'session.json'

const MIME_TYPES: Record<string, string> = {
  csv: 'text/csv',
  gpx: 'application/gpx+xml',
  kml: 'application/vnd.google-earth.kml+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  mp4: 'video/mp4',
}

// By extension only: the import dialog turns away any file without a supported
// one before it gets here, and browsers report ZIP types inconsistently anyway.
export function isZipFile(file: File): boolean {
  return getFileExtension(file.name) === 'zip'
}

// Exports made by hand or re-zipped by a file manager often nest everything in
// a folder, so entries are matched, and named, by their base name.
const basename = (path: string) => path.slice(path.lastIndexOf('/') + 1)

// Re-zipping with macOS Archive Utility adds __MACOSX/._name next to every
// entry: binary AppleDouble metadata, not data.
const isAppleDouble = (path: string) =>
  path.startsWith('__MACOSX/') || basename(path).startsWith('._')

const isLoadable = (name: string) => {
  const ext = getFileExtension(name)
  // No ZIPs within ZIPs.
  return ext !== 'zip' && SUPPORTED_EXTENSIONS.includes(ext)
}

function unzipAsync(data: Uint8Array, filter: UnzipFileFilter): Promise<Unzipped> {
  return new Promise((resolve, reject) =>
    unzip(data, { filter }, (err, files) => (err ? reject(err) : resolve(files)))
  )
}

export async function readZip(zip: File): Promise<ZipContents> {
  if (zip.size > getFileSizeLimit(zip.name)) {
    throw new ZipImportError(
      `${zip.name} (${formatFileSize(zip.size)}) exceeds ${formatFileSize(getFileSizeLimit(zip.name))}. Unzip it and pick the files you need.`
    )
  }
  const bytes = new Uint8Array(await zip.arrayBuffer())

  const kept: string[] = []
  const unsupported: string[] = []
  const oversized: string[] = []
  let isSessionArchive = false
  let tooMuch = false
  let total = 0

  // Only what passes the filter is inflated. Small entries are inflated as the
  // filter reaches them, so the running total stops the rest once it is past
  // the limit, rather than checking the whole ZIP up front. Everything kept sits
  // in memory next to the ZIP itself, hence a cap on the whole as well as the
  // per-type limits. A crafted ZIP can understate the sizes it declares, so
  // this stops an obvious decompression bomb, not a determined one.
  const keep: UnzipFileFilter = (entry) => {
    const name = basename(entry.name)
    if (!name || isAppleDouble(entry.name)) return false
    if (name === SESSION_MANIFEST) isSessionArchive = true
    if (!isLoadable(name)) {
      unsupported.push(name)
      return false
    }
    if (entry.originalSize > getFileSizeLimit(name)) {
      oversized.push(name)
      return false
    }
    total += entry.originalSize
    if (total > FILE_SIZE_LIMITS.ZIP) tooMuch = true
    if (!tooMuch) kept.push(entry.name)
    return !tooMuch
  }

  let entries: Unzipped
  try {
    entries = await unzipAsync(bytes, keep)
  } catch {
    throw new ZipImportError(`${zip.name} could not be read as a ZIP file.`)
  }

  if (isSessionArchive) {
    throw new ZipImportError(
      `${zip.name} is a Mondrian session archive, which IGS can't read. ` +
        'In Mondrian, use Export to download your data as a ZIP, and load that here.'
    )
  }
  if (tooMuch) {
    throw new ZipImportError(
      `${zip.name} holds more than ${formatFileSize(FILE_SIZE_LIMITS.ZIP)} of files, which is too much to open at once. Unzip it and pick the files you need.`
    )
  }

  // Rebuilt in ZIP order, since fflate adds an entry when it finishes inflating
  // and large ones finish later, in a worker. Mondrian writes one CSV per path
  // in path order, so keeping that order keeps each person's colour and place
  // in the list.
  const files = kept.map((path) => {
    const name = basename(path)
    return new File([entries[path] as Uint8Array<ArrayBuffer>], name, {
      type: MIME_TYPES[getFileExtension(name)] ?? '',
    })
  })
  return { files, unsupported, oversized }
}
