import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import { DrawConversation } from './draw-conversation.js'
import { DrawMovement } from './draw-movement.js'
import { DataPoint } from '../../models/dataPoint.js'
import ConfigStore, { initialConfig } from '../../stores/configStore'
import CodeStore from '../../stores/codeStore'
import { setMode } from '../../stores/playbackStore'
import { timelineV2Store } from '../timeline/store'
import type { IgsP5 } from '../p5/igs-p5'
import type { DrawUtils } from './draw-utils.js'

// The conversation drawing must show a turn exactly when the movement drawing
// shows the path point it sits on. Both share DrawFilter; these tests pin the
// conversation side and check the two against each other.
//
// Positions are faked as the point's own x/y. The circle and slice select
// x < 50 and the highlight selects y < 50. A stopLength of 3+ counts as stopped.

const STOP_THRESHOLD = 3

const fakeSketch = (is3D = false) =>
  ({
    PLAN: 0,
    SPACETIME: 1,
    map: (v: number) => v,
    noStroke: () => {},
    handle3D: {
      getIs3DMode: () => is3D,
      getIs3DModeOrTransitioning: () => is3D,
      getCurTranslatePos: () => ({ zoom: 0 }),
    },
    gui: {
      fpContainer: {
        overCursor: (x: number) => x < 50,
        overSlicer: (x: number) => x < 50,
      },
      highlight: { overHighlightArray: (_x: number, y: number) => y < 50 },
    },
  }) as unknown as IgsP5

const posOf = (point: DataPoint) => ({
  floorPlanXPos: point.x ?? 0,
  floorPlanYPos: point.y ?? 0,
  timelineXPos: point.time ?? 0,
  selTimelineXPos: point.time ?? 0,
  viewXPos: point.x ?? 0,
  zPos: 0,
  rectHeight: 10,
  rectWidth: 10,
  adjustYPos: point.y ?? 0,
})

const fakeDrawUtils = {
  isStopped: (stopLength: number) => stopLength >= STOP_THRESHOLD,
  getScaledConversationPos: posOf,
  createAugmentPoint: (_view: number, point: DataPoint) => ({ point, pos: posOf(point) }),
  setCodeColor: () => '#000000',
} as unknown as DrawUtils

const turn = (time: number, x: number, y: number, stopLength = 0, codes: string[] = []) => {
  const point = new DataPoint('said something', time, x, y)
  point.stopLength = stopLength
  point.codes = codes
  return point
}

const merged = (trail: DataPoint[]) =>
  trail.map((point) => ({ point, speaker: 'teacher', color: '#ff0000' }))

beforeEach(() => {
  timelineV2Store.initialize(100, 0)
})

afterEach(() => {
  ConfigStore.set({ ...initialConfig })
  CodeStore.set([])
  setMode('stopped')
})

describe('DrawConversation.visibleTurns', () => {
  it('keeps every turn with no filters on', () => {
    const dc = new DrawConversation(fakeSketch(), fakeDrawUtils)
    const trail = [turn(0, 10, 10), turn(1, 90, 90, 5)]
    expect(dc.visibleTurns(merged(trail)).map((m) => m.point)).toEqual(trail)
  })

  it('drops turns failing the filter', () => {
    ConfigStore.set({ ...initialConfig, stopsToggle: true, circleToggle: true })
    const dc = new DrawConversation(fakeSketch(), fakeDrawUtils)
    const keep = turn(1, 10, 10, 5)
    const trail = [turn(0, 10, 10, 0), keep, turn(2, 90, 10, 5)]
    expect(dc.visibleTurns(merged(trail)).map((m) => m.point)).toEqual([keep])
  })

  it('drops turns the search box does not match', () => {
    ConfigStore.set({ ...initialConfig, wordToSearch: 'fraction' })
    const dc = new DrawConversation(fakeSketch(), fakeDrawUtils)
    const match = new DataPoint('about fractions', 1, 10, 10)
    const trail = [turn(0, 10, 10), match]
    expect(dc.visibleTurns(merged(trail)).map((m) => m.point)).toEqual([match])
  })
})

describe('DrawConversation.drawAggregated', () => {
  /** Runs drawAggregated and returns the clusters it drew, as point lists. */
  const drawnClusters = (dc: DrawConversation, trail: DataPoint[]) => {
    const draw = vi.fn()
    dc.drawAggregated2D = draw
    dc.drawAggregated(merged(trail))
    return draw.mock.calls.map(([cluster]) =>
      (cluster as { point: DataPoint }[]).map((m) => m.point)
    )
  }

  it('still draws the rest of a cluster whose first turn is hidden', () => {
    ConfigStore.set({ ...initialConfig, circleToggle: true })
    const dc = new DrawConversation(fakeSketch(), fakeDrawUtils)
    // Close in time and space, so one cluster; the first turn is outside.
    const trail = [turn(0, 51, 10), turn(1, 49, 10), turn(2, 48, 10)]
    expect(drawnClusters(dc, trail)).toEqual([[trail[1], trail[2]]])
  })

  it('leaves hidden turns out of a drawn cluster', () => {
    ConfigStore.set({ ...initialConfig, circleToggle: true })
    const dc = new DrawConversation(fakeSketch(), fakeDrawUtils)
    const trail = [turn(0, 48, 10), turn(1, 51, 10), turn(2, 49, 10)]
    expect(drawnClusters(dc, trail)).toEqual([[trail[0], trail[2]]])
  })

  it('sizes a cluster from its visible turns only', () => {
    ConfigStore.set({ ...initialConfig, circleToggle: true })
    const dc = new DrawConversation(fakeSketch(), fakeDrawUtils)
    const draw = vi.fn()
    dc.drawAggregated2D = draw
    const trail = [turn(0, 48, 10), turn(1, 51, 10)]
    dc.drawAggregated(merged(trail))
    // sk.map is the identity here, so size is the cluster's text length.
    const size = draw.mock.calls[0][4]
    expect(size).toBe(trail[0].speech.length)
  })
})

// A turn is shown exactly when the movement point at the same index is drawn.
describe('conversation and movement agree', () => {
  // Every point is a turn, so each one checks both drawings.
  const trail = [
    turn(0, 10, 10, 0, ['a']),
    turn(1, 20, 60, 0, ['a']),
    turn(2, 60, 20, 5, ['a']),
    turn(3, 30, 30, 5),
    turn(4, 70, 70, 5),
    turn(5, 40, 40, 0, ['b']),
    turn(6, 80, 10, 0, ['b']),
    turn(7, 10, 80, 4, ['a', 'b']),
    turn(8, 45, 45, 0),
    turn(9, 55, 55, 0),
  ]

  const cases: [string, Partial<typeof initialConfig>, { is3D?: boolean; playhead?: number }?][] = [
    ['no filters', {}],
    ['movement', { movementToggle: true }],
    ['stops', { stopsToggle: true }],
    ['circle', { circleToggle: true }],
    ['slice', { sliceToggle: true }],
    ['highlight', { highlightToggle: true }],
    ['stops + circle', { stopsToggle: true, circleToggle: true }],
    ['movement + slice', { movementToggle: true, sliceToggle: true }],
    ['movement + highlight', { movementToggle: true, highlightToggle: true }],
    ['stops + circle in 3D', { stopsToggle: true, circleToggle: true }, { is3D: true }],
    ['movement + stops', { movementToggle: true, stopsToggle: true }],
    ['highlight during playback', { highlightToggle: true }, { playhead: 5 }],
  ]

  for (const codesOn of [true, false]) {
    for (const [name, config, opts = {}] of cases) {
      it(`${name}${codesOn ? '' : ', code b off'}`, () => {
        ConfigStore.set({ ...initialConfig, ...config })
        CodeStore.set(
          codesOn
            ? []
            : [
                { code: 'no codes', color: '#808080', enabled: true },
                { code: 'a', color: '#ff0000', enabled: true },
                { code: 'b', color: '#0000ff', enabled: false },
              ]
        )
        if (opts.playhead !== undefined) {
          timelineV2Store.setCurrentTime(opts.playhead)
          setMode('playing-animation')
        }

        const sketch = fakeSketch(opts.is3D)
        const dm = new DrawMovement(sketch, fakeDrawUtils)
        const dc = new DrawConversation(sketch, fakeDrawUtils)

        const drawn = new Set<number>()
        for (const seg of dm.visibleSegments(trail)) {
          for (let i = seg.start; i <= seg.end; i++) drawn.add(i)
        }
        const shown = new Set(dc.visibleTurns(merged(trail)).map((m) => trail.indexOf(m.point)))

        expect([...shown].sort((a, b) => a - b)).toEqual([...drawn].sort((a, b) => a - b))
      })
    }
  }
})
