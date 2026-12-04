<script lang="ts">
  import { get } from 'svelte/store'
  import { TimelineTrack } from 'svelte-p5-components'
  import { timelineV2Store, isZoomed } from '../store'
  import { generateGridLines, formatTime } from '../utils'
  import { goToView, MIN_VIEW_SECONDS } from '../view-animation'
  import VideoStore from '../../../stores/videoStore'
  import { seekVideo } from '../../video/player'
  import { redrawCanvas } from '#lib/utils/p5.ts'

  const MAX_TICK_LABELS = 8

  const timeline = $derived($timelineV2Store)
  const duration = $derived(Math.max(timeline.dataEnd, 0.001))
  const ticks = $derived(generateGridLines(timeline.viewStart, timeline.viewEnd, MAX_TICK_LABELS))
  const viewInfo = $derived(
    `${formatTime(timeline.viewStart)}–${formatTime(timeline.viewEnd)} selected`
  )

  function seek(time: number) {
    if (time === timelineV2Store.getState().currentTime) return
    timelineV2Store.setCurrentTime(time)
    if (get(VideoStore).isVisible) seekVideo(time)
    redrawCanvas()
  }
</script>

<div class="igs-timeline w-full">
  <div class="igs-timeline-main">
    <TimelineTrack
      {duration}
      currentTime={timeline.currentTime}
      viewStart={timeline.viewStart}
      viewEnd={timeline.viewEnd}
      zoomable
      minViewDuration={MIN_VIEW_SECONDS}
      onSeek={seek}
      onViewChange={goToView}
      onBoundsChange={(bounds) => {
        timelineV2Store.updateXPositions(bounds.left, bounds.right)
        redrawCanvas()
      }}
    >
      {#snippet underlay(view)}
        <div class="igs-timeline-underlay">
          {#each ticks as tick (tick.time)}
            <span
              class="igs-timeline-tick"
              class:igs-timeline-tick-major={tick.isMajor}
              style:left="{view.timeToPercent(tick.time)}%"
            >
              {#if tick.isMajor}
                <span class="igs-timeline-tick-label">{tick.label}</span>
              {/if}
            </span>
          {/each}
        </div>
      {/snippet}
      {#snippet hoverPreview({ time })}
        <span class="igs-timeline-hover-chip">{formatTime(time)}</span>
      {/snippet}
    </TimelineTrack>
  </div>
  <!-- Always present so the track keeps its vertical position when zooming:
       a zoom affordance at full scale, the view window + pan hint while zoomed. -->
  <p class="igs-timeline-viewinfo">
    {#if $isZoomed}
      {viewInfo}<span class="igs-timeline-viewinfo-hint"> · scroll to pan</span>
    {:else}
      <span class="igs-timeline-viewinfo-hint">Drag to zoom</span>
    {/if}
  </p>
</div>

<style>
  .igs-timeline {
    padding-inline: 12px;
    overflow-x: clip;
  }
  .igs-timeline-main > :global(.timeline-track) {
    --timeline-track-height: 36px;
    --timeline-rail-height: 0px;
    --timeline-rail-height-active: 0px;
    --timeline-playhead-size: 9px;
    --timeline-playhead-size-active: 11px;
    background: #fff;
    border: 1px solid #e5e7eb;
    border-radius: 4px;
  }
  .igs-timeline-main > :global(.timeline-track .timeline-track__progress) {
    display: none;
  }
  /* Only the knob (the grab handle) takes pointer events; the line is passive. */
  .igs-timeline-main > :global(.timeline-track .timeline-track__playhead) {
    pointer-events: none;
  }
  .igs-timeline-main > :global(.timeline-track .timeline-track__playhead-knob) {
    pointer-events: auto;
  }
  /* Keep the playhead's red line fully visible and steady: no hover fade. */
  .igs-timeline-main > :global(.timeline-track .timeline-track__playhead-line) {
    opacity: 1;
    transition: none;
  }
  .igs-timeline-viewinfo {
    margin-top: 4px;
    text-align: center;
    font-size: 11px;
    line-height: 1;
    color: #374151; /* gray-700 */
    font-variant-numeric: tabular-nums;
  }
  .igs-timeline-viewinfo-hint {
    color: #6b7280; /* gray-500 */
  }
  .igs-timeline-underlay {
    position: absolute;
    inset: 0;
    overflow: hidden;
  }
  .igs-timeline-tick {
    position: absolute;
    top: 0;
    bottom: 0;
    border-left: 1px solid rgba(0, 0, 0, 0.08);
  }
  .igs-timeline-tick-major {
    border-left-color: rgba(0, 0, 0, 0.18);
  }
  .igs-timeline-tick-label {
    position: absolute;
    top: 0;
    left: 3px;
    font-size: 11px;
    line-height: 1;
    color: rgba(0, 0, 0, 0.9);
    white-space: nowrap;
  }
  /* Tooltip above the cursor showing the hovered time (rendered by the track's
     hoverPreview slot, which pins it above the hover line). */
  .igs-timeline-hover-chip {
    display: inline-block;
    margin-bottom: 6px;
    padding: 2px 6px;
    border-radius: 4px;
    background: #111827; /* gray-900 */
    color: #fff;
    font-size: 11px;
    line-height: 1;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3);
  }
  @media (prefers-reduced-motion: no-preference) {
    .igs-timeline-viewinfo {
      animation: igs-viewinfo-in 160ms ease-out;
    }
    @keyframes igs-viewinfo-in {
      from {
        opacity: 0;
        transform: translateY(-2px);
      }
      to {
        opacity: 1;
        transform: translateY(0);
      }
    }
  }
</style>
