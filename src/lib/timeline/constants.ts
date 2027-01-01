/**
 * Timeline Layout Constants
 *
 * Single source of truth for timeline dimensions and layout.
 * Import these in rendering layers and components to keep values in sync.
 */

/** Monospace font stack for time labels and tooltips */
export const MONO_FONT = 'ui-monospace, SFMono-Regular, monospace'

/** Height of the playhead triangle head */
export const PLAYHEAD_HEAD_HEIGHT = 14

/** Vertical position for time labels */
export const LABEL_TOP_OFFSET = 10

/** Vertical position for hover tooltip (below labels) */
export const TOOLTIP_TOP_OFFSET = 22

/** Hit testing tolerance for playhead */
export const PLAYHEAD_HIT_TOLERANCE = 10

/** Playback speed presets (animationRate values) and their display labels */
export const SPEED_PRESETS = [0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 1.5]
export const SPEED_LABELS = ['0.5x', '1x', '2x', '5x', '10x', '20x', '30x']
export const DEFAULT_SPEED_INDEX = 1 // 1x

/** Preset index for an animationRate, falling back to the default for non-preset values */
export function speedIndexOf(rate: number): number {
  const idx = SPEED_PRESETS.indexOf(rate)
  return idx >= 0 ? idx : DEFAULT_SPEED_INDEX
}

/**
 * The animationRate one preset faster (direction 1) or slower (-1) than `rate`.
 * With `wrap`, stepping past either end cycles around; otherwise it stops at the end.
 */
export function stepSpeed(rate: number, direction: 1 | -1, wrap = false): number {
  const count = SPEED_PRESETS.length
  const next = speedIndexOf(rate) + direction
  const idx = wrap ? (next + count) % count : Math.min(count - 1, Math.max(0, next))
  return SPEED_PRESETS[idx]
}
