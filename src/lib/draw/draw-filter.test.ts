import { afterEach, describe, it, expect } from 'vitest'
import { DrawFilter } from './draw-filter.js'
import { DataPoint } from '../../models/dataPoint.js'
import ConfigStore, { initialConfig } from '../../stores/configStore'
import { setMode } from '../../stores/playbackStore'
import type { IgsP5 } from '../p5/igs-p5'
import type { TimelineState } from '../timeline/types'

// Tests for the one copy of the filter rules shared by the movement drawing,
// the conversation drawing and the code-file export. The sketch is faked so
// the selectors are plain functions of position: the circle and slice select
// floorPlanXPos < 50, the highlight selects floorPlanYPos < 50.

const fakeSketch = (is3D = false) =>
  ({
    handle3D: { getIs3DModeOrTransitioning: () => is3D },
    gui: {
      fpContainer: {
        overCursor: (x: number) => x < 50,
        overSlicer: (x: number) => x < 50,
      },
      highlight: { overHighlightArray: (_x: number, y: number) => y < 50 },
    },
  }) as unknown as IgsP5

const state = (viewStart: number, viewEnd: number, currentTime = 0) =>
  ({ viewStart, viewEnd, currentTime, dataStart: 0, dataEnd: 100 }) as TimelineState

const pt = (time: number, codes: string[] = []) => {
  const point = new DataPoint('', time, 0, 0)
  point.codes = codes
  return point
}

/** A position at floor-plan (x, y); timeline fields are unused by the fakes. */
const at = (x: number, y: number) => ({
  floorPlanXPos: x,
  floorPlanYPos: y,
  timelineXPos: 0,
  selTimelineXPos: 0,
})

const INSIDE = at(10, 10)
const OUTSIDE_X = at(90, 10)
const OUTSIDE_Y = at(10, 90)
const FULL = state(0, 100)

afterEach(() => {
  ConfigStore.set({ ...initialConfig })
  setMode('stopped')
})

describe('DrawFilter.activeMask', () => {
  it('is null when no selector is on', () => {
    expect(new DrawFilter(fakeSketch()).activeMask()).toBeNull()
  })

  it('returns a predicate for the circle selector in 2D', () => {
    ConfigStore.set({ ...initialConfig, circleToggle: true })
    expect(new DrawFilter(fakeSketch()).activeMask()).toBeTypeOf('function')
  })

  // The circle and slice selectors select every point in 3D.
  it('is null for the circle selector in 3D', () => {
    ConfigStore.set({ ...initialConfig, circleToggle: true })
    expect(new DrawFilter(fakeSketch(true)).activeMask()).toBeNull()
  })

  it('is null for the slice selector in 3D', () => {
    ConfigStore.set({ ...initialConfig, sliceToggle: true })
    expect(new DrawFilter(fakeSketch(true)).activeMask()).toBeNull()
  })

  // Highlight rectangles handle 3D themselves inside overHighlightArray.
  it('returns a predicate for highlight in 2D and in 3D', () => {
    ConfigStore.set({ ...initialConfig, highlightToggle: true })
    expect(new DrawFilter(fakeSketch()).activeMask()).toBeTypeOf('function')
    expect(new DrawFilter(fakeSketch(true)).activeMask()).toBeTypeOf('function')
  })
})

describe('DrawFilter.passesCodes', () => {
  it('passes any point when no code list is loaded', () => {
    const filter = new DrawFilter(fakeSketch())
    expect(filter.passesCodes([])).toBe(true)
  })

  it('passes when any code is enabled', () => {
    const filter = new DrawFilter(fakeSketch())
    filter.enabledCodes = new Set(['a'])
    expect(filter.passesCodes(['a', 'b'])).toBe(true)
    expect(filter.passesCodes(['b'])).toBe(false)
  })

  it('follows the "no codes" entry for uncoded points', () => {
    const filter = new DrawFilter(fakeSketch())
    filter.noCodesEnabled = false
    expect(filter.passesCodes([])).toBe(false)
  })
})

describe('DrawFilter.passesStopFilter', () => {
  it('passes everything with no segment filter', () => {
    const filter = new DrawFilter(fakeSketch())
    expect(filter.passesStopFilter(true)).toBe(true)
    expect(filter.passesStopFilter(false)).toBe(true)
  })

  it('lets movement win over stops', () => {
    ConfigStore.set({ ...initialConfig, movementToggle: true, stopsToggle: true })
    const filter = new DrawFilter(fakeSketch())
    expect(filter.passesStopFilter(false)).toBe(true)
    expect(filter.passesStopFilter(true)).toBe(false)
  })
})

describe('DrawFilter.pointPasses — time', () => {
  const filter = () => new DrawFilter(fakeSketch())

  it('includes both ends of the view', () => {
    expect(filter().pointPasses(pt(10), INSIDE, false, { state: state(10, 20) })).toBe(true)
    expect(filter().pointPasses(pt(20), INSIDE, false, { state: state(10, 20) })).toBe(true)
  })

  it('excludes points outside the view', () => {
    expect(filter().pointPasses(pt(9), INSIDE, false, { state: state(10, 20) })).toBe(false)
    expect(filter().pointPasses(pt(21), INSIDE, false, { state: state(10, 20) })).toBe(false)
  })

  it('stops at the playhead during playback, including a point exactly on it', () => {
    setMode('playing-animation')
    const playing = state(0, 100, 40)
    expect(filter().pointPasses(pt(40), INSIDE, false, { state: playing })).toBe(true)
    expect(filter().pointPasses(pt(41), INSIDE, false, { state: playing })).toBe(false)
  })

  it('ignores the playhead when stopped', () => {
    expect(filter().pointPasses(pt(90), INSIDE, false, { state: state(0, 100, 40) })).toBe(true)
  })
})

describe('DrawFilter.pointPasses — codes', () => {
  it('drops a point whose codes are all disabled', () => {
    const filter = new DrawFilter(fakeSketch())
    filter.enabledCodes = new Set(['a'])
    expect(filter.pointPasses(pt(5, ['b']), INSIDE, false, { state: FULL })).toBe(false)
    expect(filter.pointPasses(pt(5, ['a']), INSIDE, false, { state: FULL })).toBe(true)
  })

  it('drops an uncoded point when the "no codes" entry is off', () => {
    const filter = new DrawFilter(fakeSketch())
    filter.noCodesEnabled = false
    expect(filter.pointPasses(pt(5), INSIDE, false, { state: FULL })).toBe(false)
  })
})

// Every case where the old conversation filter, which let the first active
// filter win, disagreed with the movement drawing.
describe('DrawFilter.pointPasses — segment filter and selector together', () => {
  const passes = (pos: ReturnType<typeof at>, isStopped: boolean, is3D = false) =>
    new DrawFilter(fakeSketch(is3D)).pointPasses(pt(5), pos, isStopped, { state: FULL })

  it('stops + circle: stopped points inside the circle', () => {
    ConfigStore.set({ ...initialConfig, stopsToggle: true, circleToggle: true })
    expect(passes(INSIDE, true)).toBe(true)
    expect(passes(INSIDE, false)).toBe(false)
    expect(passes(OUTSIDE_X, true)).toBe(false)
  })

  it('movement + slice: moving points in the slice', () => {
    ConfigStore.set({ ...initialConfig, movementToggle: true, sliceToggle: true })
    expect(passes(INSIDE, false)).toBe(true)
    expect(passes(INSIDE, true)).toBe(false)
    expect(passes(OUTSIDE_X, false)).toBe(false)
  })

  it('movement + highlight: moving points inside the highlight', () => {
    ConfigStore.set({ ...initialConfig, movementToggle: true, highlightToggle: true })
    expect(passes(INSIDE, false)).toBe(true)
    expect(passes(INSIDE, true)).toBe(false)
    expect(passes(OUTSIDE_Y, false)).toBe(false)
  })

  it('stops + circle in 3D: stopped points, the circle not applied', () => {
    ConfigStore.set({ ...initialConfig, stopsToggle: true, circleToggle: true })
    expect(passes(OUTSIDE_X, true, true)).toBe(true)
    expect(passes(OUTSIDE_X, false, true)).toBe(false)
  })

  it('uses a mask passed in rather than resolving its own', () => {
    ConfigStore.set({ ...initialConfig, circleToggle: true })
    const filter = new DrawFilter(fakeSketch())
    expect(filter.pointPasses(pt(5), OUTSIDE_X, false, { state: FULL, mask: null })).toBe(true)
  })
})
