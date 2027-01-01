/**
 * Playhead Layer
 *
 * Renders the current time playhead indicator.
 */

import type { RenderContext, RenderLayer } from '../../types'
import { formatTime, resetShadow } from '../../utils'
import { LABEL_TOP_OFFSET, MONO_FONT, PLAYHEAD_HEAD_HEIGHT } from '../../constants'
import * as Colors from '../../colors'

/** Layout constants */
const HEAD_WIDTH = 12
const LINE_WIDTH = 2
const GLOW_WIDTH = 6
const TIME_LABEL_GAP = 4
const TIME_LABEL_PADDING = 5
const TIME_LABEL_HEIGHT = 15

export class PlayheadLayer implements RenderLayer {
  name = 'playhead'
  visible = true

  render(ctx: RenderContext): void {
    const { ctx: c, height, state, timeToX } = ctx

    const x = timeToX(state.currentTime)
    const isActive = state.isDragging === 'playhead'

    // Don't render if outside visible area
    if (x < -HEAD_WIDTH || x > ctx.width + HEAD_WIDTH) return

    // Glow effect
    c.strokeStyle = Colors.ACCENT_GLOW
    c.lineWidth = GLOW_WIDTH
    c.lineCap = 'round'
    c.beginPath()
    c.moveTo(x, PLAYHEAD_HEAD_HEIGHT)
    c.lineTo(x, height)
    c.stroke()

    // Main line
    c.strokeStyle = Colors.ACCENT
    c.lineWidth = LINE_WIDTH
    c.beginPath()
    c.moveTo(x, PLAYHEAD_HEAD_HEIGHT)
    c.lineTo(x, height)
    c.stroke()

    // Playhead head (triangle pointing down) at top
    this.drawPlayheadHead(c, x, 0, isActive)

    this.drawTimeLabel(c, x, state.currentTime, ctx.width)
  }

  /** Current time in a red pill beside the head; flips left near the right edge. */
  private drawTimeLabel(
    c: CanvasRenderingContext2D,
    x: number,
    time: number,
    canvasWidth: number
  ): void {
    const text = formatTime(time)
    c.font = `600 11px ${MONO_FONT}`
    const labelWidth = c.measureText(text).width + TIME_LABEL_PADDING * 2
    const offset = HEAD_WIDTH / 2 + TIME_LABEL_GAP

    let labelX = x + offset
    if (labelX + labelWidth > canvasWidth - 2) labelX = x - offset - labelWidth
    const labelY = LABEL_TOP_OFFSET - TIME_LABEL_HEIGHT / 2

    c.fillStyle = Colors.ACCENT
    c.beginPath()
    c.roundRect(labelX, labelY, labelWidth, TIME_LABEL_HEIGHT, 3)
    c.fill()

    c.fillStyle = Colors.WHITE
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(text, labelX + labelWidth / 2, LABEL_TOP_OFFSET + 0.5)
  }

  private drawPlayheadHead(
    c: CanvasRenderingContext2D,
    x: number,
    y: number,
    isActive: boolean
  ): void {
    const halfWidth = HEAD_WIDTH / 2

    // Shadow
    c.shadowColor = Colors.SHADOW_DARK
    c.shadowBlur = 4
    c.shadowOffsetY = 2

    // Head shape (rounded top, pointed bottom)
    c.fillStyle = isActive ? Colors.ACCENT_LIGHT : Colors.ACCENT
    c.beginPath()
    c.moveTo(x - halfWidth, y)
    c.lineTo(x + halfWidth, y)
    c.lineTo(x + halfWidth, y + PLAYHEAD_HEAD_HEIGHT - 6)
    c.lineTo(x, y + PLAYHEAD_HEAD_HEIGHT)
    c.lineTo(x - halfWidth, y + PLAYHEAD_HEAD_HEIGHT - 6)
    c.closePath()
    c.fill()

    // Reset shadow
    resetShadow(c)

    // Border
    c.strokeStyle = Colors.WHITE
    c.lineWidth = 1.5
    c.stroke()

    // Inner circle indicator
    c.fillStyle = Colors.WHITE
    c.beginPath()
    c.arc(x, y + 5, 2, 0, Math.PI * 2)
    c.fill()
  }
}
