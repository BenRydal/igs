<script lang="ts">
  import { timelineV2Store, isZoomed } from '../store'
  import { isPlaying, togglePlayback, pause as pausePlayback } from '../../../stores/playbackStore'
  import ConfigStore from '../../../stores/configStore'
  import { zoomBy, zoomToFit } from '../view-animation'

  // MDI Icons
  import MdPlayArrow from '~icons/mdi/play-arrow'
  import MdPause from '~icons/mdi/pause'
  import MdReplay from '~icons/mdi/replay'
  import MdMagnifyPlus from '~icons/mdi/magnify-plus-outline'
  import MdMagnifyMinus from '~icons/mdi/magnify-minus-outline'
  import MdFitToScreen from '~icons/mdi/fit-to-screen-outline'

  /** Playback speed shows as a multiple of a base rate: 1× is BASE_RATE seconds per frame. */
  const BASE_RATE = 0.05
  const SPEED_MULTIPLIERS = [0.5, 1, 2, 5, 10, 20]

  const currentMultiplier = $derived($ConfigStore.animationRate / BASE_RATE)
  // Keep an off-preset rate (set from the Settings slider) visible as its own option.
  const speedOptions = $derived(
    SPEED_MULTIPLIERS.includes(currentMultiplier)
      ? SPEED_MULTIPLIERS
      : [...SPEED_MULTIPLIERS, currentMultiplier].sort((a, b) => a - b)
  )
  const formatSpeed = (m: number) => `${+m.toFixed(3)}×`

  function reset() {
    pausePlayback()
    // Back to the start of the current view: the whole recording when not zoomed,
    // or the start of the selected window when zoomed.
    timelineV2Store.setCurrentTime($timelineV2Store.viewStart)
  }

  function setSpeed(e: Event & { currentTarget: HTMLSelectElement }) {
    const multiplier = parseFloat(e.currentTarget.value)
    ConfigStore.update((c) => {
      c.animationRate = multiplier * BASE_RATE
      return c
    })
  }

  function zoomIn() {
    zoomBy(0.7)
  }

  function zoomOut() {
    zoomBy(1.4)
  }
</script>

<div class="ml-auto flex shrink-0 items-center gap-2 whitespace-nowrap px-2 py-1 bg-[#f6f5f3]">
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
      title="Restart from the start of the view"
      aria-label="Reset"
    >
      <MdReplay class="w-3.5 h-3.5" />
    </button>
    <span class="w-px h-3 bg-gray-200"></span>
    <select
      class="speed-select font-mono text-xs font-semibold"
      aria-label="Playback speed"
      title="Playback speed"
      onchange={setSpeed}
    >
      {#each speedOptions as multiplier (multiplier)}
        <option value={multiplier} selected={multiplier === currentMultiplier}>
          {formatSpeed(multiplier)}
        </option>
      {/each}
    </select>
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
</div>

<style>
  /* Native select, skinned to sit flush inside the transport pill. */
  .speed-select {
    width: 3.5rem;
    appearance: none;
    border: none;
    background-color: transparent;
    color: #1f2937; /* gray-800, AA on the white pill */
    cursor: pointer;
    padding: 0 0.95rem 0 0.3rem;
    background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%236b7280' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'><path d='M6 9l6 6 6-6'/></svg>");
    background-repeat: no-repeat;
    background-position: right 0.1rem center;
    background-size: 0.6rem;
  }
  .speed-select:hover {
    color: #111827;
  }
  .speed-select:focus-visible {
    outline: 2px solid #2563eb;
    outline-offset: 1px;
    border-radius: 3px;
  }
</style>
