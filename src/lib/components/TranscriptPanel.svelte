<script lang="ts">
  import { onMount } from 'svelte'
  import { DraggableWindow } from 'svelte-p5-components'
  import UserStore from '../../stores/userStore'
  import { nextRevision } from '../../models/user'
  import HoveredConversationStore from '../../stores/interactionStore'
  import ConfigStore from '../../stores/configStore'
  import { requestSeek, hasVideoSource } from '../../stores/videoStore'
  import { timelineV2Store } from '../timeline/store'
  import { redrawCanvas } from '#lib/utils/p5.ts'
  import { formatTime, parseTime } from '../utils/format'
  import MdClose from '~icons/mdi/close'
  import MdPencil from '~icons/mdi/pencil'

  interface TranscriptEntry {
    time: number
    speaker: string
    text: string
    color: string
    userIndex: number
    pointIndex: number
  }

  // Props
  let { isVisible = $bindable(false) }: { isVisible?: boolean } = $props()

  const DEFAULT_WIDTH = 320
  const DEFAULT_HEIGHT = 400
  // Mount once the canvas pane has a real size: the parent-bounds plugin
  // throws if the window starts larger than its container.
  let size = $state<{ width: number; height: number } | null>(null)

  onMount(() => {
    let raf = 0
    const measure = () => {
      const rect = document.getElementById('p5-canvas-container')?.getBoundingClientRect()
      if (rect && rect.width > 200 && rect.height > 200) {
        size = {
          width: Math.min(DEFAULT_WIDTH, rect.width - 20),
          height: Math.min(DEFAULT_HEIGHT, rect.height - 20),
        }
      } else {
        raf = requestAnimationFrame(measure)
      }
    }
    measure()
    return () => cancelAnimationFrame(raf)
  })

  // Search state - derived from ConfigStore (single source of truth)
  let searchQuery = $derived($ConfigStore.wordToSearch)

  // Edit state
  let editingIndex = $state<number | null>(null)
  let editTime = $state('')
  let editTimeError = $state('')
  let editText = $state('')

  // Scroll container ref
  let scrollContainer: HTMLDivElement | undefined = $state()

  // Store subscriptions
  let hoveredConversation = $derived($HoveredConversationStore)
  let timelineCurrTime = $derived($timelineV2Store.currentTime)

  // Current time: hover takes priority, otherwise timeline
  let currentTime = $derived(hoveredConversation?.turns[0]?.time ?? timelineCurrTime)

  /**
   * Memo for allEntries.
   *
   * $derived.by re-runs on every UserStore write, including ones that cannot
   * change the transcript at all — toggling a user's visibility, renaming,
   * dragging a colour picker. A rebuild walks every point of every trail and
   * sorts the result, so the key below lets those unrelated writes return the
   * previous array instead.
   *
   * Plain `let`, deliberately: this is a cache, not reactive state.
   */
  let entriesCache: { key: string; entries: TranscriptEntry[] } | null = null

  let allEntries = $derived.by(() => {
    const users = $UserStore

    // Everything an entry embeds, plus the index it embeds, so a user being
    // added or removed invalidates the stale userIndex values too. `revision`
    // covers in-place edits that leave dataTrail.length unchanged.
    let key = ''
    for (let i = 0; i < users.length; i++) {
      const user = users[i]
      if (!user.conversationIsLoaded) continue
      key += `${i}:${user.name}:${user.revision}:${user.color}|`
    }
    if (entriesCache !== null && entriesCache.key === key) return entriesCache.entries

    // A loop rather than map().filter(): movement points outnumber speech points
    // by orders of magnitude, and this allocates only for the ones it keeps.
    const entries: TranscriptEntry[] = []
    for (let userIndex = 0; userIndex < users.length; userIndex++) {
      const user = users[userIndex]
      if (!user.conversationIsLoaded) continue
      const trail = user.dataTrail
      for (let pointIndex = 0; pointIndex < trail.length; pointIndex++) {
        const point = trail[pointIndex]
        const text = point.speech
        if (!text || text.trim() === '' || point.time == null) continue
        entries.push({
          time: point.time,
          speaker: user.name,
          text,
          color: user.color,
          userIndex,
          pointIndex,
        })
      }
    }
    entries.sort((a, b) => a.time - b.time)

    entriesCache = { key, entries }
    return entries
  })

  // Filter entries based on search query (text only, matches visualization)
  let transcriptEntries = $derived.by(() => {
    if (!searchQuery) return allEntries
    const query = searchQuery.toLowerCase()
    return allEntries.filter((entry) => entry.text.toLowerCase().includes(query))
  })

  // Update search query in ConfigStore (trim to avoid whitespace-only searches)
  function setSearch(value: string) {
    ConfigStore.update((config) => ({ ...config, wordToSearch: value.trim() }))
    redrawCanvas()
  }

  // Highlight matching text in search results
  function highlightMatch(text: string): { text: string; match: boolean }[] {
    if (!searchQuery) return [{ text, match: false }]
    const escaped = searchQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    return text
      .split(new RegExp(`(${escaped})`, 'gi'))
      .map((part, i) => ({ text: part, match: i % 2 === 1 }))
      .filter((part) => part.text !== '')
  }

  // Find active entry (closest to current time, not exceeding it)
  let activeEntryIndex = $derived.by(() => {
    let lastIndex = -1
    for (let i = 0; i < transcriptEntries.length; i++) {
      if (transcriptEntries[i].time <= currentTime) {
        lastIndex = i
      } else {
        break
      }
    }
    return lastIndex
  })

  // Auto-scroll to active entry
  let prevActiveIndex = $state(-1)
  $effect(() => {
    if (activeEntryIndex >= 0 && activeEntryIndex !== prevActiveIndex && scrollContainer) {
      prevActiveIndex = activeEntryIndex
      const activeElement = scrollContainer.querySelector(`[data-index="${activeEntryIndex}"]`)
      activeElement?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  })

  function handleEntryClick(entry: TranscriptEntry) {
    if (editingIndex !== null) return

    timelineV2Store.setCurrentTime(entry.time)

    if (hasVideoSource()) {
      requestSeek(entry.time)
    }

    redrawCanvas()
  }

  function startEditing(entry: TranscriptEntry, index: number, e: MouseEvent) {
    e.stopPropagation()
    editingIndex = index
    editTime = formatTime(entry.time)
    editText = entry.text
  }

  function deleteEntry(entry: TranscriptEntry) {
    UserStore.update((users) => {
      users[entry.userIndex].dataTrail[entry.pointIndex].speech = ''
      users[entry.userIndex].revision = nextRevision()
      return users
    })
    redrawCanvas()
    cancelEditing()
  }

  function cancelEditing() {
    editingIndex = null
    editTime = ''
    editTimeError = ''
    editText = ''
  }

  function saveEditing(entry: TranscriptEntry) {
    const newTime = parseTime(editTime)
    if (newTime === null) {
      editTimeError = 'Invalid format (use M:SS)'
      return
    }

    UserStore.update((users) => {
      const user = users[entry.userIndex]
      const point = user.dataTrail[entry.pointIndex]
      point.time = newTime
      point.speech = editText
      // Retiming a turn can move it past its neighbours, and a trail is required
      // to be sorted by time: the renderer binary-searches it for the draw range
      // and the hover dot, and Core.addMissingCoordinates binary-searches it to
      // place conversation points. Nothing else re-sorts after an edit, so this
      // does. Same comparator as Core.finalizeUserData.
      user.dataTrail.sort((a, b) => (a.time ?? 0) - (b.time ?? 0))
      user.revision = nextRevision()
      return users
    })

    redrawCanvas()
    cancelEditing()
  }
</script>

<!-- Rendered unconditionally and hidden with visibility: DraggableWindow owns
     its position and size internally, so unmounting would reset them on every
     toggle. `isolation` keeps its z-index (which the library increments without
     bound) from ever climbing over a modal. -->
<div class="transcript-shell" class:shell-hidden={!isVisible}>
  {#if size}
    <DraggableWindow
      title="Transcript"
      initialX={10}
      initialY={10}
      width={size.width}
      height={size.height}
      minWidth={Math.min(280, size.width)}
      minHeight={Math.min(200, size.height)}
      constrained="parent"
      minVisible={50}
      onClose={() => (isVisible = false)}
    >
      <div class="transcript-body">
        <!-- Search bar -->
        <div class="search-bar">
          <input
            type="text"
            placeholder="Search transcript..."
            value={searchQuery}
            oninput={(e) => setSearch((e.target as HTMLInputElement).value)}
            class="search-input"
          />
          {#if searchQuery}
            <button class="icon-btn" onclick={() => setSearch('')} aria-label="Clear search">
              <MdClose />
            </button>
            <span class="search-count">{transcriptEntries.length}/{allEntries.length}</span>
          {/if}
        </div>

        <div class="transcript-content" bind:this={scrollContainer}>
          {#if allEntries.length === 0}
            <div class="empty-state">No conversation data loaded.</div>
          {:else if transcriptEntries.length === 0}
            <div class="empty-state">No matches found for "{searchQuery}"</div>
          {:else}
            {#each transcriptEntries as entry, index (`${entry.userIndex}-${entry.pointIndex}`)}
              {#if editingIndex === index}
                <div class="transcript-entry editing" data-index={index}>
                  <div class="edit-row">
                    <div class="time-field">
                      <input
                        type="text"
                        class="edit-time"
                        class:error={editTimeError}
                        bind:value={editTime}
                        oninput={() => (editTimeError = '')}
                        placeholder="0:00"
                      />
                      {#if editTimeError}
                        <span class="time-error">{editTimeError}</span>
                      {/if}
                    </div>
                    <span class="edit-speaker-label" style="color: {entry.color}">
                      {entry.speaker}
                    </span>
                  </div>
                  <textarea class="edit-text" bind:value={editText} rows="3"></textarea>
                  <div class="edit-actions">
                    <button class="btn-delete" onclick={() => deleteEntry(entry)}>Delete</button>
                    <button class="btn-cancel" onclick={cancelEditing}>Cancel</button>
                    <button class="btn-save" onclick={() => saveEditing(entry)}>Save</button>
                  </div>
                </div>
              {:else}
                <div
                  class="transcript-entry"
                  class:active={index === activeEntryIndex}
                  style="--speaker-color: {entry.color}"
                  data-index={index}
                  onclick={() => handleEntryClick(entry)}
                  onkeydown={(e) => e.key === 'Enter' && handleEntryClick(entry)}
                  role="button"
                  tabindex="0"
                >
                  <div class="entry-header">
                    <span class="entry-time">{formatTime(entry.time)}</span>
                    <span class="entry-speaker" style="color: {entry.color}">{entry.speaker}</span>
                    <button
                      class="icon-btn edit-btn"
                      onclick={(e) => startEditing(entry, index, e)}
                      aria-label="Edit entry"
                    >
                      <MdPencil />
                    </button>
                  </div>
                  <div class="entry-text">
                    {#each highlightMatch(entry.text) as part, i (i)}
                      {#if part.match}<mark>{part.text}</mark>{:else}{part.text}{/if}
                    {/each}
                  </div>
                </div>
              {/if}
            {/each}
          {/if}
        </div>
      </div>
    </DraggableWindow>
  {/if}
</div>

<style>
  .transcript-shell {
    position: absolute;
    inset: 0;
    z-index: 99; /* below Z_INDEX.MODAL_BACKDROP */
    isolation: isolate;
    pointer-events: none;
  }

  .transcript-shell > :global(*) {
    pointer-events: auto;
  }

  .transcript-shell.shell-hidden {
    visibility: hidden;
  }

  .transcript-shell.shell-hidden > :global(*) {
    pointer-events: none;
  }

  .transcript-body {
    display: flex;
    flex-direction: column;
    height: 100%;
  }

  .icon-btn {
    width: 20px;
    height: 20px;
    padding: 0;
    border: none;
    background: transparent;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 4px;
    color: #888;
  }

  .icon-btn:hover {
    background: rgba(0, 0, 0, 0.08);
    color: #555;
  }

  .search-bar {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 8px;
    border-bottom: 1px solid #e0e0e0;
    background: #fafafa;
    flex-shrink: 0;
  }

  .search-input {
    flex: 1;
    padding: 5px 8px;
    font-size: 12px;
    border: 1px solid #ddd;
    border-radius: 4px;
    background: white;
  }

  .search-input:focus {
    outline: none;
    border-color: #2196f3;
  }

  .search-count {
    font-size: 11px;
    color: #888;
    white-space: nowrap;
  }

  .transcript-content {
    flex: 1;
    overflow-y: auto;
    padding: 8px;
  }

  .empty-state {
    color: #999;
    font-size: 13px;
    text-align: center;
    padding: 20px;
  }

  .transcript-entry {
    padding: 8px 10px;
    margin-bottom: 4px;
    border-radius: 6px;
    background: #f8f9fa;
    border-left: 3px solid var(--speaker-color, #666);
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .transcript-entry:hover {
    background: #f0f1f2;
  }

  .transcript-entry.active {
    background: color-mix(in srgb, var(--speaker-color) 12%, white);
    box-shadow: inset 0 0 0 1px var(--speaker-color);
  }

  .transcript-entry.editing {
    background: #fff;
    border-color: #2196f3;
    padding: 10px;
    cursor: default;
  }

  .entry-header {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 4px;
  }

  .entry-time {
    font-size: 10px;
    color: #888;
    font-family: ui-monospace, 'SF Mono', Monaco, monospace;
    background: rgba(0, 0, 0, 0.05);
    padding: 2px 5px;
    border-radius: 3px;
  }

  .entry-speaker {
    font-size: 13px;
    font-weight: 600;
    letter-spacing: -0.01em;
  }

  .edit-btn {
    margin-left: auto;
    opacity: 0;
    transition: opacity 0.15s ease;
  }

  .transcript-entry:hover .edit-btn {
    opacity: 1;
  }

  .entry-text {
    font-size: 13px;
    color: #444;
    line-height: 1.5;
  }

  .entry-text :global(mark) {
    background: #fff59d;
    color: inherit;
    padding: 0 2px;
    border-radius: 2px;
  }

  .edit-row {
    display: flex;
    gap: 8px;
    margin-bottom: 8px;
  }

  .time-field {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .edit-time {
    width: 60px;
    padding: 4px 6px;
    font-size: 12px;
    font-family: monospace;
    border: 1px solid #ccc;
    border-radius: 4px;
  }

  .edit-time.error {
    border-color: #c00;
    background: #fff5f5;
  }

  .time-error {
    font-size: 10px;
    color: #c00;
  }

  .edit-speaker-label {
    font-size: 12px;
    font-weight: 600;
    align-self: center;
  }

  .edit-text {
    width: 100%;
    padding: 6px 8px;
    font-size: 13px;
    font-family: inherit;
    border: 1px solid #ccc;
    border-radius: 4px;
    resize: vertical;
    min-height: 60px;
  }

  .edit-actions {
    display: flex;
    gap: 8px;
    margin-top: 8px;
    justify-content: flex-end;
  }

  .btn-save,
  .btn-cancel,
  .btn-delete {
    padding: 4px 12px;
    font-size: 12px;
    border-radius: 4px;
    cursor: pointer;
  }

  .btn-delete {
    background: white;
    color: #c00;
    border: 1px solid #fcc;
    margin-right: auto;
  }

  .btn-delete:hover {
    background: #fee;
    border-color: #c00;
  }

  .btn-save {
    background: #2196f3;
    color: white;
    border: none;
  }

  .btn-save:hover {
    background: #1976d2;
  }

  .btn-cancel {
    background: white;
    color: #666;
    border: 1px solid #ccc;
  }

  .btn-cancel:hover {
    background: #f5f5f5;
  }
</style>
