import { beforeEach, describe, expect, it } from 'vitest'
import { get } from 'svelte/store'
import { Core } from './core'
import type { CsvRow, PapaParseResult } from './types.js'
import UserStore from '../../stores/userStore'
import CodeStore from '../../stores/codeStore'
import { setCodeIntervals } from '../../stores/codeIntervalStore'
import ConfigStore, { initialConfig } from '../../stores/configStore'
import { historyStore } from '../../stores/historyStore'
import { clearAllData, clearCodes, clearUsers } from '../history/data-actions'
import type { IgsP5 } from '../p5/igs-p5'

// End-to-end tests for code files: load movement, load codes, and check the
// labels every point ends up with. They drive the real import path
// (processResultsData), so they pin the behaviour the app shows rather than any
// one helper's.
//
// Nothing on the CSV path for movement or codes touches the sketch, so a null
// one is sufficient.

const newCore = () => new Core(null as unknown as IgsP5)

const parsed = (fields: string[], data: CsvRow[]): PapaParseResult =>
  ({
    data,
    errors: [],
    meta: { delimiter: ',', linebreak: '\n', aborted: false, truncated: false, fields },
  }) as PapaParseResult

/** Movement at t = 0..count-1, moving every step so no stops form. */
const movement = (count: number) =>
  parsed(
    ['time', 'x', 'y'],
    Array.from({ length: count }, (_, i) => ({ time: i, x: i, y: i }))
  )

const singleCode = (rows: [number, number][]) =>
  parsed(
    ['start', 'end'],
    rows.map(([start, end]) => ({ start, end }))
  )

const multiCode = (rows: [string, number, number][]) =>
  parsed(
    ['code', 'start', 'end'],
    rows.map(([code, start, end]) => ({ code, start, end }))
  )

const codesOf = (name: string) =>
  (get(UserStore).find((u) => u.name === name)?.dataTrail ?? []).map((p) => [...p.codes].sort())

beforeEach(() => {
  UserStore.set([])
  setCodeIntervals([])
  CodeStore.set([])
  ConfigStore.set({ ...initialConfig })
})

describe('loading code files', () => {
  it('labels the points a single-code file covers, named after the file', async () => {
    const core = newCore()
    await core.processResultsData(movement(6), 'ana')
    await core.processResultsData(singleCode([[1, 3]]), 'Talk.csv')

    expect(codesOf('ana')).toEqual([[], ['talk'], ['talk'], ['talk'], [], []])
    expect(get(CodeStore).map((c) => c.code)).toEqual(['no codes', 'talk'])
  })

  it('labels points from a multi-code file, overlaps included', async () => {
    const core = newCore()
    await core.processResultsData(movement(6), 'ana')
    await core.processResultsData(
      multiCode([
        ['Talk', 0, 2],
        ['walk', 2, 4],
        ['talk', 5, 5],
      ]),
      'codes'
    )

    expect(codesOf('ana')).toEqual([
      ['talk'],
      ['talk'],
      ['talk', 'walk'],
      ['walk'],
      ['walk'],
      ['talk'],
    ])
    expect(get(CodeStore).map((c) => c.code)).toEqual(['no codes', 'talk', 'walk'])
  })

  it('labels people loaded after the codes', async () => {
    const core = newCore()
    await core.processResultsData(movement(4), 'ana')
    await core.processResultsData(singleCode([[2, 3]]), 'talk.csv')
    await core.processResultsData(movement(4), 'cam')

    expect(codesOf('ana')).toEqual([[], [], ['talk'], ['talk']])
    expect(codesOf('cam')).toEqual([[], [], ['talk'], ['talk']])
  })

  it('reports that the data has codes', async () => {
    const core = newCore()
    await core.processResultsData(movement(3), 'ana')
    expect(get(CodeStore)).toHaveLength(0)
    await core.processResultsData(singleCode([[0, 1]]), 'talk.csv')
    expect(get(CodeStore).length).toBeGreaterThan(0)
  })
})

describe('clearing codes', () => {
  it('wipes every point label, and undo brings them back', async () => {
    const core = newCore()
    await core.processResultsData(movement(4), 'ana')
    await core.processResultsData(singleCode([[1, 2]]), 'talk.csv')

    clearCodes()
    expect(codesOf('ana')).toEqual([[], [], [], []])
    expect(get(CodeStore)).toHaveLength(0)

    historyStore.undo()
    expect(codesOf('ana')).toEqual([[], ['talk'], ['talk'], []])
    expect(get(CodeStore).map((c) => c.code)).toEqual(['no codes', 'talk'])

    historyStore.redo()
    expect(codesOf('ana')).toEqual([[], [], [], []])
  })
})

describe('clearing all data', () => {
  it('keeps the codes through undo and a later file load', async () => {
    const core = newCore()
    await core.processResultsData(movement(4), 'ana')
    await core.processResultsData(singleCode([[1, 2]]), 'talk.csv')

    clearAllData()
    historyStore.undo()

    // Clearing all data remounts the canvas, which builds a fresh Core. The
    // next load goes through that one.
    const remounted = newCore()
    await remounted.processResultsData(movement(4), 'cam')

    expect(codesOf('ana')).toEqual([[], ['talk'], ['talk'], []])
    expect(codesOf('cam')).toEqual([[], ['talk'], ['talk'], []])
  })

  it('leaves no codes behind for the next dataset', async () => {
    const core = newCore()
    await core.processResultsData(movement(4), 'ana')
    await core.processResultsData(singleCode([[1, 2]]), 'talk.csv')

    clearAllData()
    const remounted = newCore()
    await remounted.processResultsData(movement(4), 'cam')

    expect(codesOf('cam')).toEqual([[], [], [], []])
  })
})

describe('clearing movement data', () => {
  it('gives restored people the codes loaded while they were cleared', async () => {
    const core = newCore()
    await core.processResultsData(movement(4), 'ana')

    clearUsers()
    await core.processResultsData(singleCode([[1, 2]]), 'talk.csv')
    historyStore.undo()

    expect(codesOf('ana')).toEqual([[], ['talk'], ['talk'], []])
  })
})
