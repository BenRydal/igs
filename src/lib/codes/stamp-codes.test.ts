import { describe, expect, it } from 'vitest'
import { DataPoint } from '../../models/dataPoint'
import type { CodeInterval } from '../core/types'
import {
  firstIndexAtOrAfter,
  lastIndexAtOrBefore,
  rangeKey,
  renamePerson,
  stampCodes,
  stampPeople,
} from './stamp-codes'

const point = (time: number) => new DataPoint('', time, 0, 0)
const trailAt = (...times: number[]) => times.map(point)
const interval = (code: string, startTime: number, endTime: number): CodeInterval => ({
  code,
  startTime,
  endTime,
})

// The boundaries are binary searches, pinned against a plain linear scan of the
// same predicate, following the convention in src/lib/p5/hit-test.test.ts.
const scanStartIndex = (points: DataPoint[], startTime: number) =>
  points.findIndex((p) => p.time !== null && p.time >= startTime)
const scanEndIndex = (points: DataPoint[], endTime: number) =>
  points.findLastIndex((p) => p.time !== null && p.time <= endTime)

describe('code-range boundaries', () => {
  const points = trailAt(0, 10, 20, 30, 40)

  it('agrees with linear scans across the whole range', () => {
    for (let time = -5; time <= 45; time += 1) {
      expect(firstIndexAtOrAfter(points, time)).toBe(scanStartIndex(points, time))
      expect(lastIndexAtOrBefore(points, time)).toBe(scanEndIndex(points, time))
    }
  })

  it('reports -1 when nothing qualifies, matching findIndex / findLastIndex', () => {
    expect(firstIndexAtOrAfter(points, 41)).toBe(-1)
    expect(lastIndexAtOrBefore(points, -1)).toBe(-1)
  })

  it('is inclusive at both ends', () => {
    expect(firstIndexAtOrAfter(points, 20)).toBe(2)
    expect(lastIndexAtOrBefore(points, 20)).toBe(2)
  })

  it('skips null-time points at the boundary, matching the scan predicates', () => {
    const withNulls = [new DataPoint('', null), new DataPoint('', null), point(10)]
    expect(firstIndexAtOrAfter(withNulls, 0)).toBe(scanStartIndex(withNulls, 0))
    expect(lastIndexAtOrBefore(withNulls, 0)).toBe(scanEndIndex(withNulls, 0))
  })
})

describe('stampCodes', () => {
  it('includes points exactly on either boundary', () => {
    const trail = trailAt(0, 1, 2, 3, 4)
    stampCodes(trail, [interval('talk', 1, 3)])
    expect(trail.map((p) => p.codes)).toEqual([[], ['talk'], ['talk'], ['talk'], []])
  })

  it('stamps a zero-length range onto a point at that exact time only', () => {
    const trail = trailAt(0, 1, 2)
    stampCodes(trail, [interval('talk', 1, 1)])
    expect(trail.map((p) => p.codes)).toEqual([[], ['talk'], []])
  })

  it('gives overlapping codes to the points they share, in list order', () => {
    const trail = trailAt(0, 1, 2, 3)
    stampCodes(trail, [interval('talk', 0, 2), interval('walk', 1, 3)])
    expect(trail.map((p) => p.codes)).toEqual([
      ['talk'],
      ['talk', 'walk'],
      ['talk', 'walk'],
      ['walk'],
    ])
  })

  it('merges repeated ranges of one code without duplicating it', () => {
    const trail = trailAt(0, 1, 2)
    stampCodes(trail, [interval('talk', 0, 1), interval('talk', 1, 2)])
    expect(trail.map((p) => p.codes)).toEqual([['talk'], ['talk'], ['talk']])
  })

  it('clears every label when given an empty list', () => {
    const trail = trailAt(0, 1)
    trail[0].codes = ['talk']
    trail[1].codes = ['walk', 'talk']
    stampCodes(trail, [])
    expect(trail.map((p) => p.codes)).toEqual([[], []])
  })

  it('replaces old labels rather than adding to them', () => {
    const trail = trailAt(0, 1)
    trail[0].codes = ['stale']
    stampCodes(trail, [interval('talk', 1, 1)])
    expect(trail.map((p) => p.codes)).toEqual([[], ['talk']])
  })

  it('stamps nothing when a range falls outside the trail', () => {
    const trail = trailAt(0, 10)
    stampCodes(trail, [interval('talk', 100, 200), interval('walk', -20, -10)])
    expect(trail.map((p) => p.codes)).toEqual([[], []])
  })

  it('handles an empty trail', () => {
    const trail: DataPoint[] = []
    stampCodes(trail, [interval('talk', 0, 10)])
    expect(trail).toEqual([])
  })
})

describe('stampPeople', () => {
  const person = (name: string) => ({ name, dataTrail: trailAt(0, 1, 2) })
  const forPerson = (code: string, name: string): CodeInterval => ({
    ...interval(code, 0, 2),
    person: name,
  })
  const labels = (p: { dataTrail: DataPoint[] }) => p.dataTrail[1].codes

  it("labels only a range's person", () => {
    const people = [person('teacher'), person('student')]
    stampPeople(people, [forPerson('lecturing', 'teacher')])
    expect(labels(people[0])).toEqual(['lecturing'])
    expect(labels(people[1])).toEqual([])
  })

  it('labels everyone from a range with no person', () => {
    const people = [person('teacher'), person('student')]
    stampPeople(people, [interval('lesson', 0, 2), forPerson('lecturing', 'teacher')])
    expect(labels(people[0])).toEqual(['lesson', 'lecturing'])
    expect(labels(people[1])).toEqual(['lesson'])
  })

  it('matches names ignoring case', () => {
    const people = [person('Ms Lee'), person('student')]
    stampPeople(people, [forPerson('lecturing', 'ms lee')])
    expect(labels(people[0])).toEqual(['lecturing'])
    expect(labels(people[1])).toEqual([])
  })

  it("labels everyone when the range's person isn't loaded", () => {
    const people = [person('teacher'), person('student')]
    stampPeople(people, [forPerson('lesson', 'plan')])
    expect(labels(people[0])).toEqual(['lesson'])
    expect(labels(people[1])).toEqual(['lesson'])
  })
})

describe('renamePerson', () => {
  const forPerson = (name?: string): CodeInterval => ({ ...interval('talk', 0, 1), person: name })
  const keysOf = (...intervals: CodeInterval[]) => new Set(intervals.map(rangeKey))

  it("moves only that person's ranges, lowercasing the new name", () => {
    const teacher = forPerson('teacher')
    const everyone = interval('lesson', 0, 1)
    const renamed = renamePerson(
      [teacher, forPerson('student'), everyone],
      'Teacher',
      'Ms Lee',
      keysOf(teacher, everyone)
    )
    expect(renamed.map((i) => i.person)).toEqual(['ms lee', 'student', undefined])
  })

  it('moves only the ranges in `moved`', () => {
    const early = forPerson('teacher')
    const late: CodeInterval = { ...interval('talk', 5, 6), person: 'teacher' }
    const renamed = renamePerson([early, late], 'teacher', 'ms lee', keysOf(early))
    expect(renamed.map((i) => i.person)).toEqual(['ms lee', 'teacher'])
  })

  it('returns the same array when no range moves', () => {
    const intervals = [forPerson('student')]
    expect(renamePerson(intervals, 'teacher', 'ms lee', keysOf(...intervals))).toBe(intervals)
  })
})
