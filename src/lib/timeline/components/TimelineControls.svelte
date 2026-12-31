<script lang="ts">
  import { timelineV2Store, isZoomed, zoomLevel } from '../store'
  import { isPlaying, togglePlayback, pause as pausePlayback } from '../../../stores/playbackStore'
  import ConfigStore from '../../../stores/configStore'
  import { redrawCanvas } from '#lib/utils/p5.ts'
  import { setAnimationRate } from '#lib/history/config-actions.ts'
  import { SPEED_LABELS, speedIndexOf, stepSpeed } from '../constants'

  // MDI Icons
  import MdPlayArrow from '~icons/mdi/play-arrow'
  import MdPause from '~icons/mdi/pause'
  import MdReplay from '~icons/mdi/replay'
  import MdMagnifyPlus from '~icons/mdi/magnify-plus-outline'
  import MdMagnifyMinus from '~icons/mdi/magnify-minus-outline'
  import MdFitToScreen from '~icons/mdi/fit-to-screen-outline'

  let speedIndex = $derived(speedIndexOf($ConfigStore.animationRate))

  function reset() {
    pausePlayback()
    timelineV2Store.setCurrentTime($timelineV2Store.viewStart)
  }

  function cycleSpeed(e: MouseEvent) {
    setAnimationRate(stepSpeed($ConfigStore.animationRate, e.shiftKey ? -1 : 1, true))
  }

  function zoomIn() {
    timelineV2Store.zoom(0.7)
    redrawCanvas()
  }

  function zoomOut() {
    timelineV2Store.zoom(1.4)
    redrawCanvas()
  }

  function zoomToFit() {
    timelineV2Store.zoomToFit()
    redrawCanvas()
  }
</script>

<div class="flex items-center gap-2 px-2 py-1 bg-[#f6f5f3]">
  <!-- Playback controls -->
  <div
    class="flex items-center gap-0.5 bg-white border border-gray-200 rounded-full pl-0.5 pr-1 py-0.5"
  >
    <button
      class="btn btn-circle btn-primary btn-xs"
      onclick={togglePlayback}
      title={$isPlaying ? 'Pause (Space)' : 'Play (Space)'}
      aria-label={$isPlaying ? 'Pause' : 'Play'}
    >
      {#if $isPlaying}
        <MdPause class="w-3.5 h-3.5" />
      {:else}
        <MdPlayArrow class="w-3.5 h-3.5" />
      {/if}
    </button>
    <button
      class="btn btn-ghost btn-square btn-xs"
      onclick={reset}
      title="Reset to start"
      aria-label="Reset"
    >
      <MdReplay class="w-3.5 h-3.5" />
    </button>
    <span class="w-px h-3 bg-gray-200"></span>
    <button
      class="btn btn-ghost btn-xs px-1 font-mono text-xs font-semibold"
      onclick={cycleSpeed}
      title="Click to change speed (Shift+click for slower)"
      aria-label="Playback speed"
    >
      {SPEED_LABELS[speedIndex]}
    </button>
  </div>

  <!-- Zoom controls -->
  <div class="flex items-center gap-0.5 bg-white border border-gray-200 rounded-full px-0.5 py-0.5">
    <button
      class="btn btn-ghost btn-square btn-xs"
      onclick={zoomOut}
      title="Zoom out (−)"
      aria-label="Zoom out"
    >
      <MdMagnifyMinus class="w-3.5 h-3.5" />
    </button>
    <button
      class="btn btn-ghost btn-square btn-xs"
      onclick={zoomToFit}
      title="Fit to view (0)"
      aria-label="Fit to view"
      disabled={!$isZoomed}
    >
      <MdFitToScreen class="w-3.5 h-3.5" />
    </button>
    <button
      class="btn btn-ghost btn-square btn-xs"
      onclick={zoomIn}
      title="Zoom in (+)"
      aria-label="Zoom in"
    >
      <MdMagnifyPlus class="w-3.5 h-3.5" />
    </button>
  </div>
  {#if $isZoomed}
    <span class="text-xs text-gray-500 font-medium">{$zoomLevel.toFixed(1)}x</span>
  {:else}
    <span class="zoom-hint">Drag to zoom</span>
  {/if}
</div>

<style>
  .zoom-hint {
    font-size: 0.75rem;
    color: #9ca3af;
    animation: fade-out 15s forwards;
  }

  @keyframes fade-out {
    0%,
    80% {
      opacity: 1;
    }
    100% {
      opacity: 0;
    }
  }
</style>
