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
import { setUserName } from '../history/user-actions'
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

describe('code files for one person', () => {
  it('labels only the person a -codes file is named after', async () => {
    const core = newCore()
    await core.processResultsData(movement(4), 'teacher')
    await core.processResultsData(movement(4), 'student')
    await core.processResultsData(multiCode([['Lecturing', 1, 2]]), 'teacher-codes')

    expect(codesOf('teacher')).toEqual([[], ['lecturing'], ['lecturing'], []])
    expect(codesOf('student')).toEqual([[], [], [], []])
  })

  it("keeps each person's codes apart, alongside a file for everyone", async () => {
    const core = newCore()
    await core.processResultsData(movement(4), 'teacher')
    await core.processResultsData(movement(4), 'student')
    await core.processResultsData(multiCode([['talk', 0, 1]]), 'teacher-codes')
    await core.processResultsData(multiCode([['talk', 2, 3]]), 'student-codes')
    await core.processResultsData(multiCode([['lesson', 3, 3]]), 'lesson plan')

    expect(codesOf('teacher')).toEqual([['talk'], ['talk'], [], ['lesson']])
    expect(codesOf('student')).toEqual([[], [], ['talk'], ['lesson', 'talk']])
  })

  it('labels everyone until the person loads, then only them', async () => {
    const core = newCore()
    await core.processResultsData(movement(3), 'student')
    await core.processResultsData(multiCode([['talk', 1, 1]]), 'teacher-codes')
    expect(codesOf('student')).toEqual([[], ['talk'], []])

    await core.processResultsData(movement(3), 'teacher')
    expect(codesOf('student')).toEqual([[], [], []])
    expect(codesOf('teacher')).toEqual([[], ['talk'], []])
  })

  it('keeps labels per person through clearing movement and undo', async () => {
    const core = newCore()
    await core.processResultsData(movement(3), 'teacher')
    await core.processResultsData(movement(3), 'student')
    await core.processResultsData(multiCode([['talk', 1, 1]]), 'teacher-codes')

    clearUsers()
    historyStore.undo()

    expect(codesOf('teacher')).toEqual([[], ['talk'], []])
    expect(codesOf('student')).toEqual([[], [], []])
  })
})

describe('renaming a person', () => {
  it('takes their codes along, through later loads, undo and redo', async () => {
    const core = newCore()
    await core.processResultsData(movement(3), 'teacher')
    await core.processResultsData(movement(3), 'student')
    await core.processResultsData(multiCode([['talk', 1, 1]]), 'teacher-codes')

    setUserName('teacher', 'Ms Lee')
    // Any load re-stamps everyone; the codes must not spread once 'teacher' is gone.
    await core.processResultsData(movement(3), 'cam')
    expect(codesOf('Ms Lee')).toEqual([[], ['talk'], []])
    expect(codesOf('student')).toEqual([[], [], []])
    expect(codesOf('cam')).toEqual([[], [], []])

    historyStore.undo()
    expect(codesOf('teacher')).toEqual([[], ['talk'], []])
    expect(codesOf('student')).toEqual([[], [], []])

    historyStore.redo()
    expect(codesOf('Ms Lee')).toEqual([[], ['talk'], []])
    expect(codesOf('student')).toEqual([[], [], []])
  })

  it('keeps code files loaded after the rename through undo and redo', async () => {
    const core = newCore()
    await core.processResultsData(movement(3), 'teacher')
    await core.processResultsData(movement(3), 'student')
    await core.processResultsData(multiCode([['talk', 0, 0]]), 'teacher-codes')

    setUserName('teacher', 'Ms Lee')
    await core.processResultsData(multiCode([['lesson', 2, 2]]), 'lesson')
    await core.processResultsData(multiCode([['walk', 1, 1]]), 'ms lee-codes')

    historyStore.undo()
    expect(codesOf('teacher')).toEqual([['talk'], ['walk'], ['lesson']])
    // Nobody is called ms lee now, so that file labels everyone.
    expect(codesOf('student')).toEqual([[], ['walk'], ['lesson']])

    historyStore.redo()
    expect(codesOf('Ms Lee')).toEqual([['talk'], ['walk'], ['lesson']])
    expect(codesOf('student')).toEqual([[], [], ['lesson']])
  })

  it('gives them the codes of a file named after the new name', async () => {
    const core = newCore()
    await core.processResultsData(movement(3), 'path-1')
    await core.processResultsData(movement(3), 'student')
    await core.processResultsData(multiCode([['talk', 1, 1]]), 'teacher-codes')
    expect(codesOf('student')).toEqual([[], ['talk'], []])

    setUserName('path-1', 'Teacher')
    expect(codesOf('Teacher')).toEqual([[], ['talk'], []])
    expect(codesOf('student')).toEqual([[], [], []])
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
