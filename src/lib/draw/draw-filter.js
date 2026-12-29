import { drawState } from './draw-state'
import { timelineV2Store } from '../timeline/store'

/** @typedef {import('../p5/igs-p5').IgsP5} IgsP5 */
/** @typedef {import('./draw-utils').SharedPos} SharedPos */
/** @typedef {import('../../models/dataPoint').DataPoint} DataPoint */
/** @typedef {import('../timeline/types').TimelineState} TimelineState */

/**
 * What the drawing shows: the one copy of the filter rules, used by the
 * movement drawing, the conversation drawing and the code-file export.
 *
 * Four checks, all of which must pass:
 *  - time: viewStart <= t <= viewEnd, capped at currentTime during playback
 *  - codes: any enabled code, or the "no codes" entry for unlabelled points
 *  - segment filter: movementToggle (moving only) or stopsToggle (stopped
 *    only); movement wins when both are on
 *  - selector: circle, slice or highlight (at most one is on, as they share
 *    selectToggleOptions); circle and slice are not applied in 3D
 *
 * The segment filter and the selector compose: switching on both applies
 * both, rather than one silently winning.
 *
 * Code visibility is cached by cacheEnabledCodes, which the constructor calls;
 * call it again once per frame before filtering.
 */
export class DrawFilter {
  /** @param {IgsP5} sketch */
  constructor(sketch) {
    this.sk = sketch
    /** @type {Set<string>} */
    this.enabledCodes = new Set()
    this.noCodesEnabled = true
    this.cacheEnabledCodes()
  }

  /** Caches the code list for O(1) lookups while filtering. */
  cacheEnabledCodes() {
    const codes = drawState.codes
    this.enabledCodes = new Set(codes.filter((c) => c.enabled).map((c) => c.code))
    // With no "no codes" entry present, points carrying no codes are shown
    const noCodesEntry = codes.find((c) => c.code === 'no codes')
    this.noCodesEnabled = noCodesEntry ? noCodesEntry.enabled : true
  }

  /**
   * Shown when any of the codes is enabled, or, for no codes, when the
   * "no codes" entry is.
   *
   * @param {string[]} codes
   */
  passesCodes(codes) {
    if (codes.length === 0) return this.noCodesEnabled
    return codes.some((code) => this.enabledCodes.has(code))
  }

  /**
   * The movement-only / stops-only filter. Movement wins when both are on.
   *
   * @param {boolean} isStopped
   */
  passesStopFilter(isStopped) {
    if (drawState.config.movementToggle) return !isStopped
    if (drawState.config.stopsToggle) return isStopped
    return true
  }

  /**
   * The visible time window, inclusive at both ends: the timeline view, capped
   * at the playhead during playback.
   *
   * @param {TimelineState} state
   * @returns {{ startTime: number, endTime: number }}
   */
  visibleTimeRange(state) {
    const startTime = state.viewStart
    const endTime =
      drawState.playbackMode !== 'stopped'
        ? Math.min(state.viewEnd, state.currentTime)
        : state.viewEnd
    return { startTime, endTime }
  }

  /**
   * The active per-point spatial selector, or null when none is.
   *
   * The circle and slice selectors are cursor-driven on the 2D floor plan and
   * select everything in 3D, while the highlight rectangles handle 3D
   * themselves. Reads only the position fields movement and conversation
   * positions share.
   *
   * @returns {((pos: SharedPos) => boolean) | null}
   */
  activeMask() {
    const is3D = this.sk.handle3D.getIs3DModeOrTransitioning()

    if (drawState.config.circleToggle) {
      if (is3D) return null
      return (pos) =>
        this.sk.gui.fpContainer.overCursor(
          pos.floorPlanXPos,
          pos.floorPlanYPos,
          pos.selTimelineXPos
        )
    }

    if (drawState.config.sliceToggle) {
      if (is3D) return null
      return (pos) => this.sk.gui.fpContainer.overSlicer(pos.floorPlanXPos, pos.selTimelineXPos)
    }

    if (drawState.config.highlightToggle) {
      return (pos) =>
        this.sk.gui.highlight.overHighlightArray(
          pos.floorPlanXPos,
          pos.floorPlanYPos,
          pos.timelineXPos
        )
    }

    return null
  }

  /**
   * One point against every check, for callers that don't work in segments
   * (the conversation drawing). Pass the mask from activeMask when testing many
   * points, so it is resolved once rather than per point.
   *
   * @param {DataPoint} point
   * @param {SharedPos} pos
   * @param {boolean} isStopped
   * @param {{ state?: TimelineState, mask?: ((pos: SharedPos) => boolean) | null }} [options]
   */
  pointPasses(point, pos, isStopped, options = {}) {
    const state = options.state ?? timelineV2Store.getState()
    const mask = options.mask !== undefined ? options.mask : this.activeMask()
    const t = point.time ?? 0
    const { startTime, endTime } = this.visibleTimeRange(state)
    if (t < startTime || t > endTime) return false
    if (!this.passesCodes(point.codes)) return false
    if (!this.passesStopFilter(isStopped)) return false
    return mask === null || mask(pos)
  }
}
