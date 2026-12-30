import { describe, it, expect } from 'vitest'
import Papa from 'papaparse'
import {
  describeSelection,
  generateCodeCSV,
  suggestCodeName,
  summarizeIntervals,
  type FilterToggles,
} from './selection-export'
import { CoreUtils } from '../core/core-utils'
import type { PapaParseResult } from '../core/types'

const noFilters: FilterToggles = {
  movementToggle: false,
  stopsToggle: false,
  circleToggle: false,
  sliceToggle: false,
  highlightToggle: false,
}

describe('generateCodeCSV', () => {
  it('writes code,start,end rows', () => {
    const csv = generateCodeCSV('teacher-selection', [0, 30], [10, 95])
    expect(csv.split(/\r?\n/)).toEqual([
      'code,start,end',
      'teacher-selection,0,10',
      'teacher-selection,30,95',
    ])
  })

  it('throws on a length mismatch', () => {
    expect(() => generateCodeCSV('x', [0, 1], [2])).toThrow()
  })

  it('writes a file the multi-code loader accepts', () => {
    const csv = generateCodeCSV('teacher-stops', [0, 30], [10, 95])
    const results = Papa.parse(csv, { header: true, dynamicTyping: true, skipEmptyLines: true })
    expect(new CoreUtils().testMulticode(results as unknown as PapaParseResult)).toBe(true)
  })
})

describe('suggestCodeName', () => {
  it('names a plain selection', () => {
    expect(suggestCodeName('Teacher', noFilters)).toBe('teacher-selection')
  })

  it('combines a segment filter with a selector', () => {
    expect(
      suggestCodeName('Teacher', { ...noFilters, stopsToggle: true, circleToggle: true })
    ).toBe('teacher-stops-circle')
  })

  it('lets movement win over stops', () => {
    expect(
      suggestCodeName('Teacher', { ...noFilters, movementToggle: true, stopsToggle: true })
    ).toBe('teacher-movement')
  })

  it('slugs the name', () => {
    expect(suggestCodeName('  Student #1 (A) ', noFilters)).toBe('student-1-a-selection')
  })

  it('falls back to the parts when the name slugs to nothing', () => {
    expect(suggestCodeName('!!!', noFilters)).toBe('selection')
  })
})

describe('describeSelection', () => {
  it('names the filters without a person', () => {
    expect(describeSelection({ ...noFilters, stopsToggle: true, sliceToggle: true })).toBe(
      'stops-slice'
    )
    expect(describeSelection(noFilters)).toBe('selection')
  })
})

describe('summarizeIntervals', () => {
  it('counts intervals and totals their length', () => {
    expect(summarizeIntervals([0, 60], [30, 95])).toBe('2 intervals (1:05 total)')
  })

  it('uses the singular for one interval', () => {
    expect(summarizeIntervals([0], [5])).toBe('1 interval (0:05 total)')
  })
})
