import { describe, expect, it } from 'vitest'
import Papa from 'papaparse'
import { generateCodesCSV, personFromColumn } from './codes-csv'
import { CoreUtils } from '../core/core-utils'
import type { PapaParseResult } from '../core/types'

describe('generateCodesCSV', () => {
  it('writes code,start,end,person rows, blank for everyone', () => {
    const csv = generateCodesCSV([
      { code: 'talk', startTime: 0, endTime: 10, person: 'teacher' },
      { code: 'lesson', startTime: 30, endTime: 95 },
    ])
    expect(csv.split(/\r?\n/)).toEqual([
      'code,start,end,person',
      'talk,0,10,teacher',
      'lesson,30,95,',
    ])
  })

  it('writes a file the multi-code loader accepts', () => {
    const csv = generateCodesCSV([{ code: 'talk', startTime: 0, endTime: 10 }])
    const results = Papa.parse(csv, { header: true, dynamicTyping: true, skipEmptyLines: true })
    expect(new CoreUtils().testMulticode(results as unknown as PapaParseResult)).toBe(true)
  })
})

describe('personFromColumn', () => {
  it('lowercases and trims a name', () => {
    expect(personFromColumn(' Mr Smith ')).toBe('mr smith')
  })

  it('reads a name typed as a number', () => {
    expect(personFromColumn(2)).toBe('2')
  })

  it('finds no one in a blank cell', () => {
    expect(personFromColumn('')).toBeUndefined()
    expect(personFromColumn('  ')).toBeUndefined()
    expect(personFromColumn(null)).toBeUndefined()
    expect(personFromColumn(undefined)).toBeUndefined()
  })
})
