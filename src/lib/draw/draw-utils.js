/**
 * This class holds different utility and helper methods used in draw movement and conversation classes
 */

import { timelineV2Store } from '../timeline/store'
import { drawState } from './draw-state'

/** @typedef {import('../p5/igs-p5').IgsP5} IgsP5 */
/** @typedef {import('../../models/dataPoint').DataPoint} DataPoint */
/**
 * Scaled pixel values shared by movement and conversation drawing.
 * @typedef {{ timelineXPos: number, selTimelineXPos: number, floorPlanXPos: number, floorPlanYPos: number }} SharedPos
 */
/** @typedef {SharedPos & { viewXPos: number, zPos: number }} MovementPos */
/** @typedef {SharedPos & { rectHeight: number, rectWidth: number, adjustYPos: number }} ConversationPos */

// Shared constants for conversation rect sizing
export const MIN_RECT_SIZE = 15
export const MAX_RECT_SIZE = 80

export class DrawUtils {
  /** @param {IgsP5} sketch */
  constructor(sketch) {
    this.sk = sketch
  }

  /** @param {string[]} searchCodes */
  setCodeColor(searchCodes) {
    const entries = drawState.codes

    // Handle data points with no codes - look up the "no codes" entry color
    if (searchCodes.length === 0) {
      const noCodesEntry = entries.find((e) => e.code === 'no codes')
      return noCodesEntry ? noCodesEntry.color : '#808080'
    }

    let matchedEntries = entries.filter((e) => searchCodes.includes(e.code))

    if (matchedEntries.length === 1) {
      return matchedEntries[0].color
    } else if (matchedEntries.length > 1) {
      // TODO: If we find a new way to manage multiple codes, this is where
      // that change would be. Currently default multiple codes to black.
      return '#000000'
    } else {
      return '#808080' // Default color if no codes match
    }
  }

  /** @param {number} stopLength */
  isStopped(stopLength) {
    return stopLength >= drawState.config.stopSliderValue
  }

  /**
   * @param {number} view PLAN or SPACETIME constant
   * @param {DataPoint} point
   * @param {number} time
   */
  createAugmentPoint(view, point, time) {
    return {
      point,
      pos: this.getScaledMovementPos(point, view, time),
    }
  }

  /**
   * Returns scaled pixel values for a point to graphical display
   * IMPORTANT: currently view parameter can be either one of 2 constants or "null" for conversation drawing
   * @param {DataPoint} point
   * @param {number} time
   * @returns {SharedPos}
   */
  getSharedPosValues(point, time) {
    const timelineXPos = timelineV2Store.timeToPixel(time)
    const selTimelineXPos = this.sk.mapSelectTimeToPixelTime(timelineXPos)
    // Movement/conversation points always carry coordinates by the time they
    // reach the draw layer; the ?? 0 satisfies DataPoint's nullable typing.
    const [floorPlanXPos, floorPlanYPos] = this.sk.floorPlan.getScaledXYPos(
      point.x ?? 0,
      point.y ?? 0,
      this.sk.gui.fpContainer.getContainer()
    )
    return {
      timelineXPos,
      selTimelineXPos,
      floorPlanXPos,
      floorPlanYPos,
    }
  }

  /**
   * @param {DataPoint} point
   * @param {number} view PLAN or SPACETIME constant
   * @param {number} time
   * @returns {MovementPos}
   */
  getScaledMovementPos(point, view, time) {
    const pos = this.getSharedPosValues(point, time)
    return {
      timelineXPos: pos.timelineXPos,
      selTimelineXPos: pos.selTimelineXPos,
      floorPlanXPos: pos.floorPlanXPos,
      floorPlanYPos: pos.floorPlanYPos,
      viewXPos: this.getViewXPos(view, pos.floorPlanXPos, pos.selTimelineXPos),
      zPos: this.getZPos(view, pos.selTimelineXPos),
    }
  }

  /**
   * @param {DataPoint} point
   * @returns {ConversationPos}
   */
  getScaledConversationPos(point) {
    const pos = this.getSharedPosValues(point, point.time ?? 0)
    // Height: content length (how much text)
    const rectHeight = this.sk.map(
      point.speech.length,
      0,
      drawState.config.maxTurnLength,
      MIN_RECT_SIZE,
      MAX_RECT_SIZE
    )
    return {
      timelineXPos: pos.timelineXPos,
      selTimelineXPos: pos.selTimelineXPos,
      floorPlanXPos: pos.floorPlanXPos,
      floorPlanYPos: pos.floorPlanYPos,
      rectHeight,
      rectWidth: drawState.config.conversationRectWidth,
      adjustYPos: this.getConversationAdjustYPos(pos.floorPlanYPos, rectHeight),
    }
  }

  /**
   * @param {number} view
   * @param {number} floorPlanXPos
   * @param {number} selTimelineXPos
   */
  getViewXPos(view, floorPlanXPos, selTimelineXPos) {
    if (view === this.sk.PLAN) return floorPlanXPos
    else {
      if (this.sk.handle3D.getIs3DMode()) return floorPlanXPos
      else return selTimelineXPos
    }
  }

  /**
   * @param {number} view
   * @param {number} selTimelineXPos
   */
  getZPos(view, selTimelineXPos) {
    if (view === this.sk.PLAN) return 0
    else {
      if (this.sk.handle3D.getIs3DMode()) return selTimelineXPos
      else return 0
    }
  }

  /**
   * Adjusts Y positioning of conversation rectangles correctly for align and 3 D views
   * @param {number} floorPlanYPos
   * @param {number} rectLength
   */
  getConversationAdjustYPos(floorPlanYPos, rectLength) {
    if (drawState.config.alignToggle) {
      if (this.sk.handle3D.getIs3DMode()) return this.sk.gui.fpContainer.getContainer().height
      else return 0
    } else if (this.sk.handle3D.getIs3DMode()) {
      return floorPlanYPos
    } else return floorPlanYPos - rectLength
  }
}
