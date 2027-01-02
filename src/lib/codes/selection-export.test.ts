import { describe, it, expect } from 'vitest'
import {
  describeFiltersInWords,
  describeSelection,
  mergeRanges,
  selectionIntervals,
  selectionRanges,
  suggestCodeName,
  suggestScopeCodeName,
  summarizeIntervals,
  uniqueCodeName,
  type FilterToggles,
  type TimeRange,
} from './selection-export'

const noFilters: FilterToggles = {
  movementToggle: false,
  stopsToggle: false,
  circleToggle: false,
  sliceToggle: false,
  highlightToggle: false,
}

describe('selectionRanges', () => {
  const times: Record<string, TimeRange[]> = {
    Teacher: [{ start: 60, end: 120 }],
    Ana: [
      { start: 100, end: 150 },
      { start: 180, end: 240 },
    ],
    Ben: [],
  }
  const base = {
    person: 'Teacher',
    people: ['Teacher', 'Ana', 'Ben'],
    rangesOf: (name: string) => times[name],
  }

  it("takes the chosen person's times for the scopes that name one", () => {
    expect(selectionRanges({ ...base, scope: 'person' })).toEqual([{ start: 60, end: 120 }])
    expect(selectionRanges({ ...base, scope: 'everyone-while-person' })).toEqual([
      { start: 60, end: 120 },
    ])
  })

  it('joins everyone’s times for everyone-while-anyone', () => {
    expect(selectionRanges({ ...base, scope: 'everyone-while-anyone' })).toEqual([
      { start: 60, end: 150 },
      { start: 180, end: 240 },
    ])
  })
})

describe('selectionIntervals', () => {
  const ranges = [{ start: 60, end: 120 }]
  const base = { code: 'corner', person: 'Teacher' }

  it('labels only the person for the person scope', () => {
    expect(selectionIntervals(ranges, { ...base, scope: 'person' })).toEqual([
      { code: 'corner', startTime: 60, endTime: 120, person: 'teacher' },
    ])
  })

  it('labels everyone for the other scopes', () => {
    for (const scope of ['everyone-while-person', 'everyone-while-anyone'] as const) {
      expect(selectionIntervals(ranges, { ...base, scope })).toEqual([
        { code: 'corner', startTime: 60, endTime: 120 },
      ])
    }
  })
})

describe('mergeRanges', () => {
  it('sorts, and joins ranges that overlap or touch', () => {
    expect(
      mergeRanges([
        { start: 10, end: 20 },
        { start: 0, end: 5 },
        { start: 5, end: 8 },
        { start: 15, end: 30 },
        { start: 40, end: 50 },
      ])
    ).toEqual([
      { start: 0, end: 8 },
      { start: 10, end: 30 },
      { start: 40, end: 50 },
    ])
  })

  it('keeps a range inside another as one', () => {
    expect(
      mergeRanges([
        { start: 0, end: 100 },
        { start: 10, end: 20 },
      ])
    ).toEqual([{ start: 0, end: 100 }])
  })
})

describe('uniqueCodeName', () => {
  it('keeps a free name', () => {
    expect(uniqueCodeName('talk', ['walk'])).toBe('talk')
  })

  it('numbers a taken one from 2', () => {
    expect(uniqueCodeName('talk', ['talk'])).toBe('talk-2')
    expect(uniqueCodeName('talk', ['talk', 'talk-2'])).toBe('talk-3')
  })
})

describe('suggestScopeCodeName', () => {
  const stopsCircle = { ...noFilters, stopsToggle: true, circleToggle: true }

  it('names each scope', () => {
    expect(suggestScopeCodeName('person', 'Teacher', stopsCircle)).toBe('teacher-stops-circle')
    expect(suggestScopeCodeName('everyone-while-person', 'Teacher', stopsCircle)).toBe(
      'while-teacher-stops-circle'
    )
    expect(suggestScopeCodeName('everyone-while-anyone', 'Teacher', stopsCircle)).toBe(
      'anyone-stops-circle'
    )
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

describe('describeFiltersInWords', () => {
  it('finishes "while Teacher is …" for each filter', () => {
    expect(describeFiltersInWords(noFilters)).toBe('shown')
    expect(describeFiltersInWords({ ...noFilters, stopsToggle: true })).toBe('stopped')
    expect(describeFiltersInWords({ ...noFilters, movementToggle: true })).toBe('moving')
    expect(describeFiltersInWords({ ...noFilters, circleToggle: true })).toBe('in the circle')
    expect(describeFiltersInWords({ ...noFilters, sliceToggle: true })).toBe('in the slice')
    expect(describeFiltersInWords({ ...noFilters, highlightToggle: true })).toBe(
      'in the highlighted area'
    )
  })

  it('combines them as the drawing does', () => {
    expect(describeFiltersInWords({ ...noFilters, stopsToggle: true, circleToggle: true })).toBe(
      'stopped in the circle'
    )
    expect(
      describeFiltersInWords({
        ...noFilters,
        movementToggle: true,
        stopsToggle: true,
        highlightToggle: true,
      })
    ).toBe('moving in the highlighted area')
  })
})

describe('summarizeIntervals', () => {
  it('counts intervals and totals their length', () => {
    expect(
      summarizeIntervals([
        { start: 0, end: 30 },
        { start: 60, end: 95 },
      ])
    ).toBe('2 intervals (1:05 total)')
  })

  it('uses the singular for one interval', () => {
    expect(summarizeIntervals([{ start: 0, end: 5 }])).toBe('1 interval (0:05 total)')
  })
})
