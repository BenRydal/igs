import { beforeEach, describe, expect, it } from 'vitest'
import Papa from 'papaparse'
import { get } from 'svelte/store'
import { Core, CSV_PARSE_OPTIONS } from './core'
import type { PapaParseResult } from './types.js'
import UserStore from '../../stores/userStore'
import ConfigStore, { initialConfig } from '../../stores/configStore'
import type { IgsP5 } from '../p5/igs-p5'

// End-to-end tests for conversation files: CSV text parsed as loadCSVData
// parses a file, then loaded through processResultsData. Speaker and talk are
// read as text, so names and turns that look like numbers arrive as written.
//
// Nothing on the CSV path for movement or conversation touches the sketch, so
// a null one is sufficient.

const newCore = () => new Core(null as unknown as IgsP5)

/** A CSV's text parsed as loadCSVData parses a file. */
const parse = (csv: string) => Papa.parse(csv, CSV_PARSE_OPTIONS) as unknown as PapaParseResult

const movementCsv = 'time,x,y\n0,0,0\n1,1,1\n2,2,2\n3,3,3'

const names = () => get(UserStore).map((user) => user.name)

/** The turns a person's trail holds, as [time, speech]. */
const turnsOf = (name: string) =>
  (get(UserStore).find((user) => user.name === name)?.dataTrail ?? [])
    .filter((point) => point.speech)
    .map((point) => [point.time, point.speech])

beforeEach(() => {
  UserStore.set([])
  ConfigStore.set({ ...initialConfig })
})

describe('conversation files', () => {
  it('match a speaker named like a number to their movement file', async () => {
    const core = newCore()
    await core.processResultsData(parse(movementCsv), '007')
    await core.processResultsData(parse('time,speaker,talk\n1,007,hello'), 'conversation')

    expect(names()).toEqual(['007'])
    expect(turnsOf('007')).toEqual([[1, 'hello']])
  })

  it('keep talk that looks like a number or boolean as written', async () => {
    const core = newCore()
    await core.processResultsData(parse(movementCsv), 'teacher')
    await core.processResultsData(
      parse('time,speaker,talk\n0,teacher,007\n1,teacher,1.50\n2,teacher,TRUE'),
      'conversation'
    )

    expect(turnsOf('teacher')).toEqual([
      [0, '007'],
      [1, '1.50'],
      [2, 'TRUE'],
    ])
  })

  it('skip a row with a blank speaker or blank talk', async () => {
    const core = newCore()
    await core.processResultsData(parse(movementCsv), 'teacher')
    await core.processResultsData(
      parse('time,speaker,talk\n0,teacher,hi\n1,,lost\n2,teacher,\n3,teacher,bye'),
      'conversation'
    )

    expect(names()).toEqual(['teacher'])
    expect(turnsOf('teacher')).toEqual([
      [0, 'hi'],
      [3, 'bye'],
    ])
    // Four movement points and two turns: no blank turn was added. turnsOf
    // can't show one, as a blank turn has no speech.
    expect(get(UserStore)[0].dataTrail).toHaveLength(6)
  })

  it('load ordinary names and talk as before', async () => {
    const core = newCore()
    await core.processResultsData(parse(movementCsv), 'teacher')
    await core.processResultsData(
      parse('time,speaker,talk\n0,Teacher,Good morning\n2,Student 1,Hello'),
      'conversation'
    )

    expect(names()).toEqual(['teacher', 'student 1'])
    expect(turnsOf('teacher')).toEqual([[0, 'Good morning']])
    expect(turnsOf('student 1')).toEqual([[2, 'Hello']])
  })
})
