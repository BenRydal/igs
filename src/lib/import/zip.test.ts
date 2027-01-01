import { describe, expect, it } from 'vitest'
import { strToU8, zipSync, type Zippable } from 'fflate'
import { isZipFile, readZip, ZipImportError } from './zip'

const zipOf = (entries: Zippable, name = 'transcription-export.zip') =>
  new File([zipSync(entries) as Uint8Array<ArrayBuffer>], name, { type: 'application/zip' })

const names = (files: File[]) => files.map((f) => f.name)

describe('isZipFile', () => {
  it('goes by extension', () => {
    expect(isZipFile(new File([], 'Export.ZIP'))).toBe(true)
    expect(isZipFile(new File([], 'teacher.csv', { type: 'text/csv' }))).toBe(false)
  })
})

describe('readZip', () => {
  it('unpacks a Mondrian data export in path order', async () => {
    const { files, unsupported, oversized } = await readZip(
      zipOf({
        'Teacher.csv': strToU8('x,y,time\n1,2,0\n3,4,1'),
        'Teacher-codes.csv': strToU8('code,start,end\nCode 1,0.00,1.00'),
        'Blue.csv': strToU8('x,y,time\n5,6,0'),
        'floor-plan.png': new Uint8Array([137, 80, 78, 71]),
      })
    )
    expect(names(files)).toEqual(['Teacher.csv', 'Teacher-codes.csv', 'Blue.csv', 'floor-plan.png'])
    expect(files.map((f) => f.type)).toEqual(['text/csv', 'text/csv', 'text/csv', 'image/png'])
    expect(await files[0].text()).toBe('x,y,time\n1,2,0\n3,4,1')
    expect(unsupported).toEqual([])
    expect(oversized).toEqual([])
  })

  it('keeps ZIP order when a large entry is inflated off the main thread', async () => {
    // Over 512KB and compressible, so fflate inflates it in a worker and it
    // finishes after the small entry that follows it.
    const rows = Array.from({ length: 60_000 }, (_, i) => `${i % 700},${(i * 7) % 500},${i / 10}`)
    const { files } = await readZip(
      zipOf({
        'Teacher.csv': strToU8(`x,y,time\n${rows.join('\n')}`),
        'Blue.csv': strToU8('x,y,time\n5,6,0'),
      })
    )
    expect(names(files)).toEqual(['Teacher.csv', 'Blue.csv'])
  })

  it('reads files nested in a folder, ignoring macOS metadata', async () => {
    const { files, unsupported } = await readZip(
      zipOf({
        'export/': new Uint8Array(),
        'export/Teacher.csv': strToU8('x,y,time\n1,2,0'),
        '__MACOSX/export/._Teacher.csv': new Uint8Array([0, 5, 22, 7]),
        'export/._floor-plan.png': new Uint8Array([0, 5, 22, 7]),
      })
    )
    expect(names(files)).toEqual(['Teacher.csv'])
    expect(unsupported).toEqual([])
  })

  it('reports what it cannot load, without nesting ZIPs', async () => {
    const { files, unsupported } = await readZip(
      zipOf({
        'Teacher.csv': strToU8('x,y,time\n1,2,0'),
        'notes.txt': strToU8('hello'),
        'inner.zip': zipSync({ 'a.csv': strToU8('x,y,time') }),
      })
    )
    expect(names(files)).toEqual(['Teacher.csv'])
    expect(unsupported).toEqual(['notes.txt', 'inner.zip'])
  })

  it('refuses a Mondrian session archive with a way forward', async () => {
    const archive = zipOf(
      {
        'chunks/0.f64': new Uint8Array(8),
        'assets/floor-0': new Uint8Array([137, 80, 78, 71]),
        'session.json': strToU8('{"format":"mondrian-session"}'),
      },
      'Lesson-2026-01-01.mondrian.zip'
    )
    await expect(readZip(archive)).rejects.toThrow(/Mondrian session archive.*Export/)
  })

  it('says so when a file is not a ZIP', async () => {
    const bogus = new File([strToU8('not a zip')], 'data.zip')
    await expect(readZip(bogus)).rejects.toBeInstanceOf(ZipImportError)
  })
})
