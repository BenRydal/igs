<script lang="ts">
  import {
    Sketch,
    CanvasFrame,
    SplitPane,
    ActivityBar,
    SidePanel,
    EntityToggleList,
    type Entity,
  } from 'svelte-p5-components'

  import type { IgsP5 } from '$lib/p5/igs-p5'
  import MdHelpOutline from '~icons/mdi/help-circle-outline'
  import MdKeyboard from '~icons/mdi/keyboard'
  import Md3DRotation from '~icons/mdi/rotate-3d-variant'
  import MdRotateLeft from '~icons/mdi/rotate-left'
  import MdRotateRight from '~icons/mdi/rotate-right'
  import MdVideocam from '~icons/mdi/video'
  import MdVideocamOff from '~icons/mdi/video-off'
  import MdCheck from '~icons/mdi/check'
  import MdSettings from '~icons/mdi/cog'
  import MdFileUploadOutline from '~icons/mdi/file-upload-outline'
  import MdFilterList from '~icons/mdi/filter-variant'
  import MdSelectAll from '~icons/mdi/selection'
  import MdChat from '~icons/mdi/chat'
  import MdComment from '~icons/mdi/comment'
  import MdCommentOff from '~icons/mdi/comment-off'
  import MdFolder from '~icons/mdi/folder-open'
  import MdRoute from '~icons/mdi/routes'
  import MdMuseum from '~icons/mdi/bank'
  import MdTeacher from '~icons/mdi/human-male-board'
  import MdWalk from '~icons/mdi/walk'
  import MdSchoolDesk from '~icons/mdi/chair-school'
  import MdChild from '~icons/mdi/human-child'
  import MdBasketball from '~icons/mdi/basketball'
  import MdMagnify from '~icons/mdi/magnify'
  import MdMapMarkerPath from '~icons/mdi/map-marker-path'
  import MdMessageText from '~icons/mdi/message-text-outline'
  import MdTagOutline from '~icons/mdi/tag-outline'
  import MdFloorPlan from '~icons/mdi/floor-plan'
  import MdMapOutline from '~icons/mdi/map-outline'
  import MdPlus from '~icons/mdi/plus'
  import MdClose from '~icons/mdi/close'
  import MdAccountGroup from '~icons/mdi/account-group'
  import MdTagMultiple from '~icons/mdi/tag-multiple'
  import MdTableEye from '~icons/mdi/table-eye'

  import { nextRevision, type User } from '../models/user'
  import UserStore from '../stores/userStore'
  import { toastStore } from '../stores/toastStore'
  import P5Store from '../stores/p5Store'
  import { rotateFloorplan } from '$lib/utils/p5'
  import VideoStore, {
    toggleVisibility,
    reset as resetVideo,
    hasVideoSource,
    loadVideo,
  } from '../stores/videoStore'
  import GPSStore, { resetGPS } from '../stores/gpsStore'
  import { openModal, closeModal } from '../stores/modalStore'
  import { onVideoVisibilityChange, pause as pausePlayback } from '../stores/playbackStore'
  import VideoContainer from '$lib/components/VideoContainer.svelte'
  import SplitScreenVideo from '$lib/components/SplitScreenVideo.svelte'
  import TranscriptPanel from '$lib/components/TranscriptPanel.svelte'
  import ConversationTooltip from '$lib/components/ConversationTooltip.svelte'
  import SpaceTimeTooltip from '$lib/components/SpaceTimeTooltip.svelte'
  import AxesIndicator from '$lib/components/AxesIndicator.svelte'

  import { Core } from '$lib'
  import {
    EXAMPLE_DATASETS,
    EXAMPLE_COLLECTIONS,
    COLLECTIONS,
    VISIBLE_EXAMPLES,
    type CollectionId,
    type ExampleEntry,
  } from '$lib/core/example-datasets'
  import type { ExampleSelectEvent } from '$lib/core/types'
  import { igsSketch } from '$lib/p5/igsSketch'
  import { writable } from 'svelte/store'
  import { onMount, tick, flushSync, type Component, type Snippet } from 'svelte'
  import { SvelteSet } from 'svelte/reactivity'
  import IconButton from '$lib/components/IconButton.svelte'
  import IgsInfoModal from '$lib/components/IGSInfoModal.svelte'
  import { TimelineContainer } from '$lib/timeline'
  import DataPointTable from '$lib/components/DataPointTable.svelte'
  import ModeIndicator from '$lib/components/ModeIndicator.svelte'
  import { OnboardingTour, shouldShowTour } from '$lib/tour'
  import DataImporter from '$lib/components/import/DataImporter.svelte'
  import type { ImportContext, ImportRequest } from '$lib/import/types'
  import { sortFilesForImport, isFloorPlanFile } from '$lib/import/detect-file-kind'
  import MapStyleSelector from '$lib/components/MapStyleSelector.svelte'
  import CodesPanel from '$lib/components/CodesPanel.svelte'
  import SaveCodeDialog from '$lib/components/SaveCodeDialog.svelte'
  import CodeIntervalStore from '../stores/codeIntervalStore'
  import { generateCodesCSV, CODES_FILE_NAME } from '$lib/codes/codes-csv'
  import { downloadFile } from '$lib/utils/download'
  import TimelineControls from '$lib/timeline/components/TimelineControls.svelte'
  import { capitalizeFirstLetter, capitalizeEachWord } from '$lib/utils/string'
  import { Z_INDEX } from '$lib/styles/z-index'

  import CodeStore from '../stores/codeStore'
  import ConfigStore from '../stores/configStore'
  import type { ConfigStoreType } from '../stores/configStore'
  import { timelineV2Store } from '$lib/timeline/store'
  import { formatTime, parseTime } from '$lib/timeline/utils'
  import { initialConfig } from '../stores/configStore'
  import { setSelectorSize, setSlicerSize } from '$lib/history/config-actions'
  import {
    toggleUserVisibility as toggleUserVisibilityAction,
    toggleUserEnabled,
    toggleUserConversationEnabled,
    setUserName,
    createUserColorDrag,
  } from '$lib/history/user-actions'
  import {
    clearUsers,
    clearCodes,
    clearAllData as clearAllDataWithHistory,
  } from '$lib/history/data-actions'

  // Boolean config keys: what the toggle handlers may flip
  type ToggleKey = {
    [K in keyof ConfigStoreType]: ConfigStoreType[K] extends boolean ? K : never
  }[keyof ConfigStoreType]

  const filterToggleOptions = ['movementToggle', 'stopsToggle'] as const
  const selectToggleOptions = ['circleToggle', 'sliceToggle', 'highlightToggle'] as const
  const conversationToggleOptions = ['alignToggle'] as const
  /**
   * What the canvas is showing. The workspace holds one thing at a time — an
   * example or the user's own files — so the Data panel, the header and the
   * import dialog can all say plainly which, and loading one never silently
   * mixes into the other.
   */
  type DataSource = 'none' | 'example' | 'user'
  let dataSource = $state<DataSource>('none')
  /** Id of the example shown, when dataSource is 'example'. Keyed on id rather
   *  than label so selection cannot be confused by name changes. */
  let selectedExampleId = $state('')
  /** The user chose to add their own files on top of the example. */
  let exampleHasImports = $state(false)
  /** File name of the floor plan the user imported, '' if none. Core keeps the
   *  image on the sketch, which isn't reactive, so the panel tracks it here. */
  let floorPlanName = $state('')
  /** Example being fetched, for the row's spinner. */
  let loadingExampleId = $state('')
  /** Example the user clicked while their own data was showing; asks first. */
  let pendingExampleId = $state('')

  // Register the confirmation in the modal stack so the canvas stops redrawing
  // behind it, as it does for the other dialogs.
  $effect(() => {
    if (pendingExampleId) {
      openModal('confirmExampleSwitch')
      return () => closeModal('confirmExampleSwitch')
    }
  })

  const selectedExample = $derived(
    dataSource === 'example' ? VISIBLE_EXAMPLES.find((e) => e.id === selectedExampleId) : undefined
  )

  /** Collection icons live here, not in the dataset module, so core data stays
   *  free of UI imports. */
  const collectionIcons: Record<CollectionId, Component> = {
    sports: MdBasketball,
    timss: MdSchoolDesk,
    tau: MdTeacher,
    tours: MdWalk,
    museums: MdMuseum,
    elementary: MdChild,
  }

  let exampleFilter = $state('')
  const normalizedFilter = $derived(exampleFilter.trim().toLowerCase())

  /** Flat match list, used only while filtering. Matches on dataset name and on
   *  collection name, so typing "tau" or "tour" narrows to that collection. */
  const filteredExamples = $derived(
    normalizedFilter
      ? VISIBLE_EXAMPLES.filter((entry) => {
          const collection = COLLECTIONS.find((c) => c.id === entry.collection)
          return (
            entry.label.toLowerCase().includes(normalizedFilter) ||
            (collection?.label.toLowerCase().includes(normalizedFilter) ?? false)
          )
        })
      : []
  )

  /** Asks before an example would wipe out the user's own files. */
  function loadExample(id: string) {
    if (dataSource === 'user' && hasAnyData) {
      pendingExampleId = id
      return
    }
    void showExample(id)
  }

  async function showExample(id: string) {
    pendingExampleId = ''
    // Mark the selection up front so the panel and header switch immediately.
    dataSource = 'example'
    selectedExampleId = id
    exampleHasImports = false
    floorPlanName = ''
    loadingExampleId = id
    try {
      await updateExampleDataDropDown({ target: { value: id } })
    } finally {
      if (loadingExampleId === id) loadingExampleId = ''
    }
  }

  function collectionLabel(id: CollectionId) {
    return COLLECTIONS.find((c) => c.id === id)?.label ?? ''
  }

  /** Examples whose YouTube thumbnail failed; they fall back to the floor plan. */
  const brokenThumbnails = new SvelteSet<string>()

  /** Preview for an example: its YouTube frame when it has a video (served by
   *  YouTube, as the player itself is), else its floor plan, else for GPS
   *  tours a map icon. */
  function thumbnailFor(
    entry: ExampleEntry
  ): { kind: 'youtube' | 'floorplan'; src: string } | { kind: 'icon' } {
    if (entry.videoId && !brokenThumbnails.has(entry.id)) {
      return { kind: 'youtube', src: `https://i.ytimg.com/vi/${entry.videoId}/mqdefault.jpg` }
    }
    if (!entry.isGPS) return { kind: 'floorplan', src: `/data/${entry.id}/floorplan.png` }
    return { kind: 'icon' }
  }

  /** What is loaded right now, for the "Your data" inventory. Every count is
   *  O(users) — deliberately not walking dataTrail, which runs to tens of
   *  thousands of points on the longer datasets. */
  type DataKind = {
    key: string
    label: string
    icon: Component
    /** Human-readable summary of what is loaded, or '' when nothing is. */
    detail: string
    /** Absent where the kind can't be cleared on its own. */
    clear?: () => void
  }

  const loadedData = $derived.by<DataKind[]>(() => {
    const users = $UserStore
    const speakers = users.filter((u) => u.conversationIsLoaded).length
    // 'no codes' is the switch for uncoded points, not a loaded code.
    const codes = $CodeStore.filter((c) => c.code !== 'no codes').length
    const videoType = $VideoStore.source.type
    const isGPS = $GPSStore.isGPSMode

    return [
      {
        key: 'floorplan',
        label: isGPS ? 'Map' : 'Floor plan',
        icon: isGPS ? MdMapOutline : MdFloorPlan,
        detail: isGPS ? 'From GPS' : floorPlanName,
      },
      {
        key: 'movement',
        label: isGPS ? 'Movement (GPS)' : 'Movement',
        icon: MdRoute,
        detail: users.length ? `${users.length} ${users.length === 1 ? 'person' : 'people'}` : '',
        clear: clearMovementData,
      },
      {
        key: 'conversation',
        label: 'Conversation',
        icon: MdMessageText,
        detail: speakers ? `${speakers} ${speakers === 1 ? 'speaker' : 'speakers'}` : '',
        clear: clearConversationData,
      },
      {
        key: 'codes',
        label: 'Codes',
        icon: MdTagOutline,
        detail: codes ? `${codes} ${codes === 1 ? 'code' : 'codes'}` : '',
        clear: clearCodeData,
      },
      {
        key: 'video',
        label: 'Video',
        icon: MdVideocam,
        detail: videoType === 'youtube' ? 'YouTube' : videoType === 'file' ? 'File' : '',
        clear: resetVideo,
      },
    ]
  })

  const hasFloorPlan = $derived(floorPlanName !== '' || $GPSStore.isGPSMode)

  /** Floor plan aside: it is drawn only once there is movement to draw on it. */
  const hasAnyData = $derived(loadedData.some((d) => d.key !== 'floorplan' && d.detail !== ''))

  const importContext = $derived<ImportContext>(
    dataSource === 'example' && selectedExample
      ? { kind: 'example', label: selectedExample.label }
      : dataSource === 'user' || hasAnyData || floorPlanName
        ? {
            kind: 'user',
            hasFloorPlan,
            hasMovement: $UserStore.length > 0,
          }
        : { kind: 'none' }
  )

  let showDataPopup = $state(false)
  let showImportDialog = $state(false)
  /** Read-only view of the store. Sliders bind one-way and write via their
   *  `oninput` handlers — `bind:value` here would mutate the store's object in
   *  place, ahead of the handler, and break undo. */
  const currentConfig = $derived($ConfigStore)

  let p5Instance = $state<IgsP5 | null>(null)
  let core: Core
  let isVideoShowing = $state(false)
  let is3DMode = $state(true)
  let timelineEndTime = $state(0)
  let isTranscriptVisible = $state(false)
  let spaceTimeTooltip: SpaceTimeTooltip

  $effect(() => {
    const unsubscribe = timelineV2Store.subscribe((state) => {
      timelineEndTime = state.dataEnd
    })
    return unsubscribe
  })

  let isSplitScreen = $state(false)
  /** SplitPane sizes as percentages: [video, canvas] */
  let splitSizes = $state<[number, number]>([40, 60])
  /** SplitPane's `--split-divider-size`. */
  const SPLIT_DIVIDER_PX = 8
  /** Drives `pane-inert` and defers the sketch rebuild until the drag ends. */
  let isDraggingSplit = $state(false)
  /**
   * Bumping this remounts <Sketch> via {#key}, destroying and recreating the
   * WEBGL canvas. Used after clearing large datasets (Safari degrades when a
   * long-lived GL context accumulates big uploads). See svelte-p5's WEBGL
   * recipe: the old context is released explicitly before the remount.
   */
  let canvasEpoch = $state(0)

  $effect(() => {
    const videoState = $VideoStore
    isVideoShowing = videoState.isVisible
    isSplitScreen = videoState.isSplitScreen
  })

  $effect(() => {
    p5Instance = $P5Store
    if (p5Instance) {
      core = new Core(p5Instance)
    }
  })

  // Modal state - opens immediately for first-time visitors
  let isModalOpen = writable(false)

  type RailTab = 'data' | 'people' | 'codes' | 'talk' | 'filters' | 'select' | 'settings'
  const RAIL_LABELS: Record<RailTab | 'help', string> = {
    data: 'Data',
    people: 'People',
    codes: 'Codes',
    talk: 'Talk',
    filters: 'Filters',
    select: 'Select',
    settings: 'Settings',
    help: 'Help',
  }
  let activeTab = $state<RailTab | null>(null)
  // The panel keeps rendering this while it slides closed, so it never blanks mid-exit.
  let lastTab = $state<RailTab>('data')
  let panelWidth = $state(300)
  /** Rail plus open panel: how far the canvas is pushed right. */
  let railWidth = $state(0)
  /** Set when the tour opens a panel, so its highlight lands on the final layout. */
  let instantPanel = $state(false)

  /** Opens the Data panel, where the examples and loaded data are listed. */
  function openDataPanel() {
    instantPanel = false
    activeTab = 'data'
    lastTab = 'data'
  }

  function handleRailSelect(id: string) {
    if (id === 'help') {
      $isModalOpen = !$isModalOpen
      return
    }
    const tab = id as RailTab
    instantPanel = false
    activeTab = activeTab === tab ? null : tab
    if (activeTab) lastTab = activeTab
  }

  function isTabAvailable(tab: RailTab): boolean {
    if (tab === 'select') return !is3DMode
    return true
  }

  $effect(() => {
    if (activeTab && !isTabAvailable(activeTab)) activeTab = null
  })

  let formattedStopLength = $derived($ConfigStore.stopSliderValue.toFixed(0))

  function toggleVideo() {
    if (!hasVideoSource()) return

    const willBeVisible = !$VideoStore.isVisible
    toggleVisibility()
    onVideoVisibilityChange(willBeVisible)
  }

  function resetSettings() {
    ConfigStore.update(() => ({ ...initialConfig }))
    p5Instance?.loop()
  }

  function handleConfigChangeFromInput(e: Event, key: keyof ConfigStoreType) {
    const target = e.target as HTMLInputElement
    ConfigStore.update((value) => ({ ...value, [key]: parseFloat(target.value) }))
    p5Instance?.loop() // Trigger redraw
  }

  function handleConfigChange(
    key: keyof ConfigStoreType,
    value: ConfigStoreType[keyof ConfigStoreType]
  ) {
    ConfigStore.update((store) => ({ ...store, [key]: value }))
    p5Instance?.loop()
  }

  function toggleSelection(selection: ToggleKey, toggleOptions: readonly ToggleKey[]) {
    ConfigStore.update((store: ConfigStoreType) => {
      const updatedStore = { ...store }
      toggleOptions.forEach((key) => {
        if (key.endsWith('Toggle')) {
          updatedStore[key] = key === selection ? !updatedStore[key] : false
        }
      })
      return updatedStore
    })
    p5Instance?.loop()
  }

  async function handleImportFiles({ files, replace, youtubeId }: ImportRequest) {
    if (replace) await clearEverything()

    // Movement before conversation before codes: later kinds attach to the
    // people the movement files create.
    for (const file of await sortFilesForImport(files)) {
      await core.testFileTypeForProcessingAsync(file)
    }

    if (youtubeId) {
      resetVideo()
      pausePlayback()
      loadVideo({ type: 'youtube', videoId: youtubeId })
    }

    const plan = files.find(isFloorPlanFile)
    if (plan) floorPlanName = plan.name

    if (dataSource === 'example') {
      exampleHasImports = true
    } else {
      dataSource = 'user'
    }

    // Trigger redraw
    p5Instance?.loop()
    spaceTimeTooltip?.trigger()
  }

  async function updateExampleDataDropDown(event: ExampleSelectEvent) {
    await clearAllDataLocal()
    await core.handleExampleDropdown(event)
    p5Instance?.loop()
    spaceTimeTooltip?.trigger()
  }

  /** Resolves once the {#key}-remounted canvas has published a fresh instance. */
  function waitForCanvasRemount(prev: IgsP5 | null): Promise<IgsP5> {
    return new Promise((resolve) => {
      const unsub = P5Store.subscribe((inst) => {
        if (inst && inst !== prev) {
          queueMicrotask(() => unsub())
          resolve(inst)
        }
      })
    })
  }

  // Local version that handles UI cleanup and non-store data.
  // Async because the canvas remount it triggers is async: callers that load
  // data afterwards must await it so they talk to the fresh instance/Core.
  async function clearAllDataLocal() {
    resetVideo()

    // Use history-tracked function for store clearing
    clearAllDataWithHistory()

    core.movementData = []
    core.conversationData = []
    resetGPS()
    core.gpsMovementData = []

    ConfigStore.update((config) => ({
      ...config,
      isPathColorMode: false,
      maxStopLength: 0,
    }))

    // Remount the canvas for a fresh WebGL context (helps Safari performance).
    // Release the old GL context explicitly first — browsers cap live contexts
    // and remove() alone leaves the release to GC.
    const prev = p5Instance
    ;(prev?.drawingContext as WebGL2RenderingContext | undefined)
      ?.getExtension('WEBGL_lose_context')
      ?.loseContext()
    canvasEpoch += 1
    await waitForCanvasRemount(prev)
    await tick() // let the P5Store $effect rebuild `core` for the new instance
  }

  /** Clears everything and forgets what was showing: back to the empty state. */
  async function clearEverything() {
    dataSource = 'none'
    selectedExampleId = ''
    exampleHasImports = false
    floorPlanName = ''
    await clearAllDataLocal()
  }

  function clearMovementData() {
    clearUsers()
    core.movementData = []
    core.gpsMovementData = []
    resetGPS()
    p5Instance?.loop()
  }

  function clearConversationData() {
    UserStore.update((users) =>
      users.map((user) => {
        user.conversationIsLoaded = false
        user.dataTrail = user.dataTrail.map((dataPoint) => {
          dataPoint.speech = ''
          return dataPoint
        })
        user.revision = nextRevision()
        return user
      })
    )
    core.conversationData = []
    p5Instance?.loop()
  }

  let showSaveCode = $state(false)

  /** Opens the dialog for saving what the paths show as a code. */
  function openSaveCode() {
    if (!p5Instance?.floorPlan.getImg() || $UserStore.length === 0) {
      toastStore.info('Load a floor plan and movement data first')
      return
    }
    if (!$UserStore.some((user) => user.enabled)) {
      toastStore.info('Show at least one person’s path to save a code from it')
      return
    }
    showSaveCode = true
  }

  /** Downloads every loaded code as one file, with who each range labels. */
  function exportCodes() {
    const intervals = $CodeIntervalStore
    if (intervals.length === 0) {
      toastStore.info('There are no codes to export')
      return
    }
    downloadFile(generateCodesCSV(intervals), CODES_FILE_NAME)
    const count = new Set(intervals.map((interval) => interval.code)).size
    toastStore.success(`Exported ${count} ${count === 1 ? 'code' : 'codes'} to ${CODES_FILE_NAME}`)
  }

  function clearCodeData() {
    // Emptying the code ranges re-stamps every point, so no labels are left.
    clearCodes()

    ConfigStore.update((currentConfig) => ({
      ...currentConfig,
      isPathColorMode: false,
    }))
    p5Instance?.loop()
  }

  /**
   * Check if a user is visible (either movement or talk enabled)
   */
  function isUserVisible(user: User): boolean {
    return user.enabled || user.conversation_enabled
  }

  /**
   * Toggle both movement and talk visibility for a user
   */
  function toggleUserVisibility(user: User) {
    toggleUserVisibilityAction(user.name, isUserVisible(user))
    p5Instance?.loop()
  }

  const userEntities = $derived<Entity[]>(
    $UserStore.map((user) => ({
      id: user.name,
      label: user.name,
      color: user.color,
      visible: isUserVisible(user),
    }))
  )

  function findUser(id: string): User | undefined {
    return $UserStore.find((u) => u.name === id)
  }

  const userColorDrag = createUserColorDrag()

  function handleUserColorInput(id: string, color: string) {
    userColorDrag.input(id, color)
    p5Instance?.loop()
  }

  // Add event handlers for dropdowns
  onMount(() => {
    // Keyboard shortcut event handlers
    const handleToggle3D = () => {
      if (p5Instance?.handle3D) {
        p5Instance?.handle3D.update()
        is3DMode = p5Instance?.handle3D.getIs3DMode() ?? is3DMode
      }
    }

    const handleToggleHelp = () => {
      isModalOpen.update((value) => !value)
    }

    const handleLoadExample = (event: Event) => {
      const customEvent = event as CustomEvent<{ value: string }>
      if (customEvent.detail?.value) {
        loadExample(customEvent.detail.value)
      }
    }

    const handleOpenPanel = (event: Event) => {
      const tab = (event as CustomEvent<{ tab: RailTab | null }>).detail?.tab ?? null
      instantPanel = true
      activeTab = tab && isTabAvailable(tab) ? tab : null
      if (activeTab) lastTab = activeTab
      flushSync()
    }

    // Show welcome modal immediately for first-time visitors
    if (shouldShowTour()) {
      isModalOpen.set(true)
    }

    // Register event listeners
    window.addEventListener('igs:toggle-3d', handleToggle3D)
    window.addEventListener('igs:save-selection-code', openSaveCode)
    window.addEventListener('igs:export-codes', exportCodes)
    window.addEventListener('igs:toggle-help', handleToggleHelp)
    window.addEventListener('igs:load-example', handleLoadExample)
    window.addEventListener('igs:open-panel', handleOpenPanel)

    // Clear data event listeners (for command palette)
    window.addEventListener('igs:clear-movement', clearMovementData)
    window.addEventListener('igs:clear-conversation', clearConversationData)
    window.addEventListener('igs:clear-codes', clearCodeData)
    window.addEventListener('igs:clear-all', clearEverything)

    // Cleanup function
    return () => {
      // Remove keyboard shortcut handlers
      window.removeEventListener('igs:toggle-3d', handleToggle3D)
      window.removeEventListener('igs:save-selection-code', openSaveCode)
      window.removeEventListener('igs:export-codes', exportCodes)
      window.removeEventListener('igs:toggle-help', handleToggleHelp)
      window.removeEventListener('igs:load-example', handleLoadExample)
      window.removeEventListener('igs:open-panel', handleOpenPanel)

      // Remove clear data event listeners
      window.removeEventListener('igs:clear-movement', clearMovementData)
      window.removeEventListener('igs:clear-conversation', clearConversationData)
      window.removeEventListener('igs:clear-codes', clearCodeData)
      window.removeEventListener('igs:clear-all', clearEverything)
    }
  })
</script>

{#snippet icon(Icon: Component)}
  <div class="w-4 h-4"><Icon /></div>
{/snippet}

{#snippet check(condition: boolean)}
  <div class="w-4 h-4 mr-2">
    {#if condition}<MdCheck />{/if}
  </div>
{/snippet}

{#snippet toggleRow(label: string, on: boolean, onclick: () => void)}
  <li>
    <button {onclick} class="w-full text-left flex items-center" aria-pressed={on}>
      {@render check(on)}
      {label}
    </button>
  </li>
{/snippet}

{#snippet rangeRow(
  label: string,
  id: string,
  min: number,
  max: number,
  step: number,
  value: number,
  oninput: (e: Event & { currentTarget: HTMLInputElement }) => void
)}
  <div class="flex flex-col gap-1">
    <label for={id} class="text-xs">{label}</label>
    <input {id} type="range" {min} {max} {step} {value} class="range range-xs" {oninput} />
  </div>
{/snippet}

{#snippet exampleThumb(entry: ExampleEntry, size: string)}
  {@const thumb = thumbnailFor(entry)}
  <span
    class="igs-thumb {size} shrink-0 aspect-video rounded-md overflow-hidden border border-base-300 bg-white inline-flex items-center justify-center"
  >
    {#if thumb.kind === 'youtube'}
      <img
        src={thumb.src}
        alt=""
        loading="lazy"
        decoding="async"
        referrerpolicy="no-referrer"
        class="w-full h-full object-cover"
        onerror={() => brokenThumbnails.add(entry.id)}
        onload={(e) => {
          // A missing video still returns an image: YouTube's 120px-wide grey
          // placeholder. mqdefault is 320px wide, so anything else is real.
          if ((e.currentTarget as HTMLImageElement).naturalWidth <= 120)
            brokenThumbnails.add(entry.id)
        }}
      />
    {:else if thumb.kind === 'floorplan'}
      <img
        src={thumb.src}
        alt=""
        loading="lazy"
        decoding="async"
        class="w-full h-full object-contain"
      />
    {:else}
      <span class="h-1/2 aspect-square text-primary/70"><MdMapMarkerPath /></span>
    {/if}
  </span>
{/snippet}

{#snippet exampleRow(entry: ExampleEntry, showCollection: boolean)}
  {@const isSelected = dataSource === 'example' && selectedExampleId === entry.id}
  {@const isLoading = loadingExampleId === entry.id}
  <li>
    <button
      onclick={() => loadExample(entry.id)}
      aria-current={isSelected ? 'true' : undefined}
      class="igs-example flex items-center gap-3 w-full rounded-lg p-1.5 text-left cursor-pointer transition-colors
        {isSelected ? 'igs-example--selected' : 'hover:bg-base-200'}"
    >
      {@render exampleThumb(entry, 'w-16')}
      <span class="flex flex-col min-w-0 flex-1">
        <span class="text-sm font-medium truncate leading-snug">{entry.label}</span>
        <span class="text-xs opacity-60 truncate">
          {#if showCollection}{collectionLabel(entry.collection)} ·
          {/if}{entry.duration}
        </span>
      </span>
      {#if isLoading}
        <span class="loading loading-spinner loading-xs text-primary shrink-0"></span>
      {:else if isSelected}
        <span class="badge badge-primary badge-xs shrink-0">Showing</span>
      {:else if entry.startHere}
        <span class="badge badge-primary badge-outline badge-xs shrink-0">Start here</span>
      {/if}
    </button>
  </li>
{/snippet}

{#snippet panelSection(title: string, body: Snippet)}
  <section class="flex flex-col gap-2">
    <h3 class="text-xs font-semibold uppercase tracking-wide opacity-60">{title}</h3>
    {@render body()}
  </section>
{/snippet}

{#snippet loadOwnDataButton(label: string, style: string)}
  <button
    id="btn-import-files"
    class="btn btn-sm {style} gap-2 w-full"
    onclick={() => (showImportDialog = true)}
  >
    {@render icon(label === 'Add files' ? MdPlus : MdFileUploadOutline)}
    {label}
  </button>
{/snippet}

{#snippet nowShowing()}
  {#if dataSource === 'example' && selectedExample}
    <section class="igs-card" aria-label="Now showing">
      <div class="flex gap-3 p-3">
        {@render exampleThumb(selectedExample, 'w-24')}
        <div class="min-w-0 flex-1">
          <p class="text-[11px] font-semibold uppercase tracking-wide text-primary">
            Example{exampleHasImports ? ' + your files' : ''}
          </p>
          <p class="font-medium leading-snug">{selectedExample.label}</p>
          <p class="text-xs opacity-60 truncate">
            {collectionLabel(selectedExample.collection)} · {selectedExample.duration}
          </p>
        </div>
      </div>
      <div class="flex border-t border-base-300">
        <button class="igs-card-action" onclick={clearEverything}>
          {@render icon(MdClose)} Close example
        </button>
      </div>
    </section>
    {@render loadOwnDataButton('Load your own data', 'btn-primary')}
  {:else if dataSource === 'user' || hasAnyData || floorPlanName}
    <section class="igs-card" aria-label="Now showing">
      <div class="flex items-center justify-between gap-2 px-3 pt-3 pb-1">
        <p class="text-[11px] font-semibold uppercase tracking-wide text-primary">Your data</p>
        <button class="btn btn-ghost btn-xs text-error" onclick={clearEverything}>
          Start over
        </button>
      </div>
      <ul class="flex flex-col px-1.5 pb-1.5">
        {#each loadedData as kind (kind.key)}
          {@const loaded = kind.detail !== ''}
          <li class="flex items-center gap-2 rounded-lg px-1.5 py-1 text-sm">
            <span class="w-4 h-4 shrink-0 {loaded ? '' : 'opacity-30'}"><kind.icon /></span>
            <span class="flex-1 truncate {loaded ? '' : 'opacity-40'}">{kind.label}</span>
            <span class="text-xs truncate max-w-[45%] {loaded ? 'opacity-60' : 'opacity-35'}"
              >{loaded ? kind.detail : kind.key === 'floorplan' ? 'Needed' : 'None'}</span
            >
            {#if kind.clear}
              <button
                class="btn btn-ghost btn-xs btn-square shrink-0"
                class:invisible={!loaded}
                onclick={kind.clear}
                aria-label="Clear {kind.label.toLowerCase()}"
                title="Clear {kind.label.toLowerCase()}"
              >
                {@render icon(MdClose)}
              </button>
            {:else}
              <span class="w-6 shrink-0"></span>
            {/if}
          </li>
        {/each}
      </ul>
      {#if !hasFloorPlan && $UserStore.length > 0}
        <p class="text-xs px-3 pb-2 text-warning">Add a floor plan image to see movement paths.</p>
      {/if}
      <div class="px-3 pb-3">{@render loadOwnDataButton('Add files', 'btn-outline')}</div>
    </section>
  {:else}
    <section
      class="igs-card igs-card--empty flex flex-col items-center text-center gap-3 px-4 py-5"
    >
      <span
        class="w-10 h-10 rounded-full bg-primary/10 text-primary inline-flex items-center justify-center"
      >
        <MdFileUploadOutline class="w-6 h-6" />
      </span>
      <div>
        <p class="font-medium">Explore your own data</p>
        <p class="text-xs opacity-60 mt-1">
          A floor plan plus a movement CSV per person. Everything stays in your browser.
        </p>
      </div>
      {@render loadOwnDataButton('Load your data', 'btn-primary')}
      <p class="text-xs opacity-50">or try an example below</p>
    </section>
  {/if}
{/snippet}

{#snippet dataPanel()}
  <div class="flex flex-col gap-6 px-3 py-4">
    <div class="flex flex-col gap-3">{@render nowShowing()}</div>

    {#snippet examplesBody()}
      <label class="input input-sm input-bordered flex items-center gap-2 w-full">
        {@render icon(MdMagnify)}
        <input
          type="search"
          class="grow min-w-0"
          placeholder="Search examples"
          aria-label="Search examples"
          bind:value={exampleFilter}
        />
      </label>

      {#if normalizedFilter}
        {#if filteredExamples.length}
          <ul class="flex flex-col gap-0.5">
            {#each filteredExamples as entry (entry.id)}
              {@render exampleRow(entry, true)}
            {/each}
          </ul>
        {:else}
          <p class="text-xs opacity-60 px-2 py-3">No examples match “{exampleFilter}”.</p>
        {/if}
      {:else}
        {#each EXAMPLE_COLLECTIONS as collection (collection.id)}
          <div class="flex flex-col gap-1 mt-2">
            <div class="flex items-center gap-2 px-1.5">
              <span class="w-4 h-4 opacity-60 shrink-0">
                {@render icon(collectionIcons[collection.id])}
              </span>
              <h4 class="text-sm font-semibold flex-1 truncate">{collection.label}</h4>
            </div>
            {#if collection.description}
              <p class="text-xs opacity-55 px-1.5 -mt-0.5 mb-0.5">{collection.description}</p>
            {/if}
            <ul class="flex flex-col gap-0.5">
              {#each collection.items as entry (entry.id)}
                {@render exampleRow(entry, false)}
              {/each}
            </ul>
          </div>
        {/each}
      {/if}
    {/snippet}
    <div id="examples-list">{@render panelSection('Examples', examplesBody)}</div>
  </div>
{/snippet}

{#snippet userControls(entity: Entity)}
  {@const user = findUser(entity.id)}
  {#if user}
    <div class="flex items-center gap-1">
      <button
        class="btn btn-ghost btn-xs btn-square"
        class:opacity-40={!user.enabled}
        aria-pressed={user.enabled}
        aria-label="{user.enabled ? 'Hide' : 'Show'} movement for {user.name}"
        title="Movement"
        onclick={() => {
          toggleUserEnabled(user.name)
          p5Instance?.loop()
        }}
      >
        {@render icon(MdWalk)}
      </button>
      <button
        class="btn btn-ghost btn-xs btn-square"
        class:opacity-40={!user.conversation_enabled}
        aria-pressed={user.conversation_enabled}
        aria-label="{user.conversation_enabled ? 'Hide' : 'Show'} talk for {user.name}"
        title="Talk"
        onclick={() => {
          toggleUserConversationEnabled(user.name)
          p5Instance?.loop()
        }}
      >
        {@render icon(MdChat)}
      </button>
    </div>
  {/if}
{/snippet}

{#snippet peoplePanel()}
  <div class="flex flex-col gap-6 px-3 py-4">
    {#if userEntities.length === 0}
      <p class="text-sm opacity-70">Load an example or import data to see people here.</p>
    {:else}
      <p class="text-xs opacity-70">
        Click a name to show or hide everything for that person. The icons toggle movement and talk
        separately.
      </p>
      <EntityToggleList
        entities={userEntities}
        onToggle={(id) => {
          const user = findUser(id)
          if (user) toggleUserVisibility(user)
        }}
        onColorChange={handleUserColorInput}
        onRename={(id, next) => {
          setUserName(id, next)
          p5Instance?.loop()
        }}
        controls={userControls}
        class="igs-people"
      />
    {/if}
  </div>
{/snippet}

{#snippet talkPanel()}
  <div class="flex flex-col gap-6 px-3 py-4">
    {#snippet displayBody()}
      <ul class="menu w-full p-0">
        {@render toggleRow('Show speech bubbles', $ConfigStore.showConversationRects, () =>
          handleConfigChange('showConversationRects', !$ConfigStore.showConversationRects)
        )}
        {@render toggleRow('Align to side', $ConfigStore.alignToggle, () =>
          toggleSelection('alignToggle', conversationToggleOptions)
        )}
      </ul>
    {/snippet}
    {@render panelSection('Display', displayBody)}

    {#snippet groupedBody()}
      <ul class="menu w-full p-0">
        {@render toggleRow('Combine speakers', $ConfigStore.showSpeakerStripes, () =>
          handleConfigChange('showSpeakerStripes', !$ConfigStore.showSpeakerStripes)
        )}
      </ul>
      {@render rangeRow(
        `Group within ${$ConfigStore.clusterTimeThreshold} seconds`,
        'clusterTimeRange',
        1,
        60,
        1,
        $ConfigStore.clusterTimeThreshold,
        (e) => handleConfigChangeFromInput(e, 'clusterTimeThreshold')
      )}
      {@render rangeRow(
        `Group within ${$ConfigStore.clusterSpaceThreshold}px distance`,
        'clusterSpaceRange',
        0,
        200,
        1,
        $ConfigStore.clusterSpaceThreshold,
        (e) => handleConfigChangeFromInput(e, 'clusterSpaceThreshold')
      )}
    {/snippet}
    {@render panelSection('Grouped turns', groupedBody)}

    {#snippet individualBody()}
      {@render rangeRow(
        `Turn width: ${$ConfigStore.conversationRectWidth}px`,
        'rectWidthRange',
        1,
        30,
        1,
        $ConfigStore.conversationRectWidth,
        (e) => handleConfigChangeFromInput(e, 'conversationRectWidth')
      )}
    {/snippet}
    {@render panelSection('Individual turns', individualBody)}
  </div>
{/snippet}

{#snippet filtersPanel()}
  <div class="flex flex-col gap-6 px-3 py-4">
    {#snippet movementBody()}
      <ul class="menu w-full p-0">
        {#each filterToggleOptions as toggle (toggle)}
          {@render toggleRow(
            capitalizeFirstLetter(toggle.replace('Toggle', '')),
            $ConfigStore[toggle],
            () => toggleSelection(toggle, filterToggleOptions)
          )}
        {/each}
      </ul>
      {@render rangeRow(
        `Stop length: ${formattedStopLength} sec`,
        'stopLengthRange',
        1,
        $ConfigStore.maxStopLength,
        1,
        $ConfigStore.stopSliderValue,
        (e) => handleConfigChangeFromInput(e, 'stopSliderValue')
      )}
    {/snippet}
    {@render panelSection('Movement', movementBody)}
  </div>
{/snippet}

{#snippet selectPanel()}
  <div class="flex flex-col gap-6 px-3 py-4">
    {#snippet modeBody()}
      <ul class="menu w-full p-0">
        {#each selectToggleOptions as toggle (toggle)}
          {@render toggleRow(
            capitalizeFirstLetter(toggle.replace('Toggle', '')),
            $ConfigStore[toggle],
            () => toggleSelection(toggle, selectToggleOptions)
          )}
        {/each}
      </ul>
    {/snippet}
    {@render panelSection('Mode', modeBody)}

    {#snippet sizeBody()}
      {@render rangeRow(
        `Circle size: ${currentConfig.selectorSize}px`,
        'selectorSizeRange',
        20,
        300,
        10,
        currentConfig.selectorSize,
        (e) => setSelectorSize(parseFloat(e.currentTarget.value))
      )}
      {@render rangeRow(
        `Slicer width: ${currentConfig.slicerSize}px`,
        'slicerSizeRange',
        5,
        100,
        5,
        currentConfig.slicerSize,
        (e) => setSlicerSize(parseFloat(e.currentTarget.value))
      )}
    {/snippet}
    {@render panelSection('Size', sizeBody)}
  </div>
{/snippet}

{#snippet settingsPanel()}
  <div class="flex flex-col gap-6 px-3 py-4">
    <ul class="menu w-full p-0">
      {@render toggleRow('Preserve aspect ratio', currentConfig.preserveFloorplanAspectRatio, () =>
        handleConfigChange(
          'preserveFloorplanAspectRatio',
          !currentConfig.preserveFloorplanAspectRatio
        )
      )}
    </ul>

    {#if $GPSStore.isGPSMode}
      {#snippet mapBody()}
        <MapStyleSelector />
      {/snippet}
      {@render panelSection('Map style', mapBody)}
    {/if}

    {#snippet drawingBody()}
      {@render rangeRow(
        `Path simplification: ${currentConfig.pathSimplification}px`,
        'pathSimplification',
        0.5,
        8,
        0.5,
        currentConfig.pathSimplification,
        (e) => handleConfigChange('pathSimplification', parseFloat(e.currentTarget.value))
      )}
      {@render rangeRow(
        `Movement line weight: ${currentConfig.movementStrokeWeight}`,
        'movementStrokeWeight',
        1,
        20,
        1,
        currentConfig.movementStrokeWeight,
        (e) => handleConfigChange('movementStrokeWeight', parseInt(e.currentTarget.value))
      )}
      {@render rangeRow(
        `Stop line weight: ${currentConfig.stopStrokeWeight}`,
        'stopStrokeWeight',
        1,
        20,
        1,
        currentConfig.stopStrokeWeight,
        (e) => handleConfigChange('stopStrokeWeight', parseInt(e.currentTarget.value))
      )}
      <div class="flex flex-col gap-1">
        <label for="inputEndTime" class="text-xs">End time (h:mm:ss)</label>
        <input
          id="inputEndTime"
          type="text"
          placeholder="h:mm:ss"
          value={formatTime(timelineEndTime)}
          onchange={(e) => {
            const seconds = parseTime(e.currentTarget.value)
            if (seconds !== null) timelineV2Store.initialize(seconds, 0)
            // Normalise the display (or revert invalid input)
            e.currentTarget.value = formatTime(seconds ?? timelineEndTime)
          }}
          class="input input-bordered input-sm"
        />
      </div>
    {/snippet}
    {@render panelSection('Drawing', drawingBody)}

    {#snippet toolsBody()}
      <ul class="menu w-full p-0">
        <li>
          <button onclick={() => (showDataPopup = true)} class="flex items-center gap-2">
            {@render icon(MdTableEye)}
            Data explorer
          </button>
        </li>
        <li>
          <button
            onclick={() => window.dispatchEvent(new CustomEvent('igs:open-cheatsheet'))}
            class="flex items-center gap-2"
          >
            {@render icon(MdKeyboard)}
            Keyboard shortcuts
          </button>
        </li>
      </ul>
      <button class="btn btn-sm btn-warning self-start" onclick={resetSettings}>
        Reset settings
      </button>
    {/snippet}
    {@render panelSection('Tools', toolsBody)}
  </div>
{/snippet}

{#snippet dataIcon()}<MdFolder />{/snippet}
{#snippet peopleIcon()}<MdAccountGroup />{/snippet}
{#snippet codesIcon()}<MdTagMultiple />{/snippet}
{#snippet talkIcon()}<MdChat />{/snippet}
{#snippet filtersIcon()}<MdFilterList />{/snippet}
{#snippet selectIcon()}<MdSelectAll />{/snippet}
{#snippet settingsIcon()}<MdSettings />{/snippet}
{#snippet helpIcon()}<MdHelpOutline />{/snippet}

<svelte:head>
  <title>IGS</title>
</svelte:head>

<div class="app-frame">
  <CanvasFrame>
    {#snippet top()}
      <div class="navbar min-h-16 bg-[#ffffff] relative">
        <div class="flex-1 min-w-0 px-2 flex items-center gap-4">
          <a class="text-2xl font-bold text-black italic" href="https://interactiongeography.org"
            >IGS</a
          >
          {#if selectedExample}
            <span class="truncate text-sm opacity-70" title={selectedExample.label}>
              <span class="opacity-60">Example ·</span>
              {selectedExample.label}{exampleHasImports ? ' + your files' : ''}
            </span>
          {:else if dataSource === 'user'}
            <span class="truncate text-sm opacity-70">Your data</span>
          {/if}
        </div>
        <div class="flex-none flex items-center gap-1 px-2">
          <IconButton
            id="btn-toggle-3d"
            icon={Md3DRotation}
            label={is3DMode ? '3D' : '2D'}
            tooltip={is3DMode ? 'Switch to 2D view' : 'Switch to 3D space-time view'}
            onclick={() => {
              p5Instance?.handle3D.update()
              is3DMode = p5Instance?.handle3D.getIs3DMode() ?? is3DMode
            }}
          />
          <IconButton
            id="btn-toggle-video"
            icon={isVideoShowing ? MdVideocam : MdVideocamOff}
            label="Video"
            tooltip="Show/Hide Video"
            onclick={toggleVideo}
          />
          <IconButton
            id="btn-toggle-transcript"
            icon={isTranscriptVisible ? MdComment : MdCommentOff}
            label="Transcript"
            tooltip="Show/Hide Transcript"
            active={isTranscriptVisible}
            onclick={() => (isTranscriptVisible = !isTranscriptVisible)}
          />
        </div>
      </div>
    {/snippet}

    {#snippet leftRail()}
      <nav class="igs-left-rail" aria-label="Sidebar navigation" bind:clientWidth={railWidth}>
        <ActivityBar
          activeId={activeTab ?? undefined}
          onSelect={handleRailSelect}
          items={[
            { id: 'data', label: RAIL_LABELS.data, icon: dataIcon },
            { id: 'people', label: RAIL_LABELS.people, icon: peopleIcon },
            { id: 'codes', label: RAIL_LABELS.codes, icon: codesIcon },
            { id: 'talk', label: RAIL_LABELS.talk, icon: talkIcon },
            { id: 'filters', label: RAIL_LABELS.filters, icon: filtersIcon },
            ...(!is3DMode ? [{ id: 'select', label: RAIL_LABELS.select, icon: selectIcon }] : []),
            { id: 'settings', label: RAIL_LABELS.settings, icon: settingsIcon },
            { id: 'help', label: RAIL_LABELS.help, icon: helpIcon },
          ]}
        />
        <!-- SidePanel stays mounted; the shell animates its occupied width so the
             canvas container reflows smoothly instead of jumping. -->
        <div
          id="igs-side-panel"
          role="tabpanel"
          aria-label={`${RAIL_LABELS[lastTab]} panel`}
          class="igs-sidepanel-shell"
          class:igs-sidepanel-shell--open={activeTab !== null}
          class:igs-sidepanel-shell--instant={instantPanel}
          style:width={`${activeTab ? panelWidth : 0}px`}
          style:--igs-drawer-z={Z_INDEX.DRAWER}
          inert={activeTab === null}
        >
          <SidePanel
            open={true}
            title={RAIL_LABELS[lastTab]}
            bind:width={panelWidth}
            onClose={() => (activeTab = null)}
          >
            {#if lastTab === 'data'}
              {@render dataPanel()}
            {:else if lastTab === 'people'}
              {@render peoplePanel()}
            {:else if lastTab === 'codes'}
              <CodesPanel />
            {:else if lastTab === 'talk'}
              {@render talkPanel()}
            {:else if lastTab === 'filters'}
              {@render filtersPanel()}
            {:else if lastTab === 'select'}
              {@render selectPanel()}
            {:else if lastTab === 'settings'}
              {@render settingsPanel()}
            {/if}
          </SidePanel>
        </div>
      </nav>
    {/snippet}

    {#snippet canvas()}
      <SplitPane
        orientation="horizontal"
        bind:sizes={splitSizes}
        minSize={200}
        collapsed={!isSplitScreen}
        collapsedPanel="first"
        onresize={() => p5Instance?.loop()}
        ondragstart={() => (isDraggingSplit = true)}
        ondragend={() => {
          isDraggingSplit = false
          p5Instance?.rebuildAfterResize()
        }}
      >
        {#snippet first()}
          <!-- SplitPane collapses by width, not {#if}, so this guard is what
               keeps a second VideoPlayer from staying mounted and competing
               for every seek. -->
          <div class="split-video-pane" class:pane-inert={isDraggingSplit}>
            {#if isSplitScreen}
              <SplitScreenVideo />
            {/if}
          </div>
        {/snippet}
        {#snippet second()}
          <div
            id="p5-canvas-container"
            class:cursor-crosshair={currentConfig.highlightToggle}
            class:pane-inert={isDraggingSplit}
          >
            {#key canvasEpoch}
              <Sketch
                sketch={igsSketch}
                onResize={(p) => {
                  if (isDraggingSplit) p.loop()
                  else p.rebuildAfterResize()
                }}
              />
            {/key}
            {#if !isSplitScreen}
              <VideoContainer />
            {/if}
            <TranscriptPanel bind:isVisible={isTranscriptVisible} />
            <ConversationTooltip hideTooltip={isTranscriptVisible} />
            <SpaceTimeTooltip bind:this={spaceTimeTooltip} />
            <div class="rotate-controls join" style="z-index: {Z_INDEX.FAB}">
              <button
                class="btn btn-sm btn-square btn-ghost join-item"
                title="Rotate floor plan left (Shift+R)"
                aria-label="Rotate floor plan left"
                onclick={() => rotateFloorplan('left')}
              >
                <MdRotateLeft />
              </button>
              <button
                class="btn btn-sm btn-square btn-ghost join-item"
                title="Rotate floor plan right (R)"
                aria-label="Rotate floor plan right"
                onclick={() => rotateFloorplan('right')}
              >
                <MdRotateRight />
              </button>
            </div>
            {#if is3DMode}
              <AxesIndicator />
            {/if}
          </div>
        {/snippet}
      </SplitPane>
    {/snippet}

    {#snippet bottom()}
      <div class="btm-nav flex justify-between min-h-16 p-0">
        <!-- The bottom bar spans the window but the canvas sits right of the rail
             (and the video pane in split mode), so this width puts the timeline track
             at the canvas pane's midpoint. The sketch derives the floorplan /
             space-time boundary from `leftX - canvasLeft`; without this the
             floorplan collapses, then inverts past a ~50% split. -->
        <div
          id="timeline-controls"
          class="flex min-w-0 flex-row justify-end items-center bg-[#f6f5f3] px-2 overflow-x-auto"
          style={`flex: 0 1 calc(${railWidth}px + (100% - ${railWidth}px) * ${
            isSplitScreen ? 0.5 + splitSizes[0] / 200 : 0.5
          } + ${isSplitScreen ? SPLIT_DIVIDER_PX / 2 : 0}px)`}
          onwheel={(e) => {
            if (e.deltaY !== 0) {
              e.preventDefault()
              e.currentTarget.scrollLeft += e.deltaY
            }
          }}
        >
          <TimelineControls />
        </div>

        <!-- Right side: the track, which doubles as the 2D view's time axis -->
        <div
          id="timeline-panel"
          class="flex flex-1 items-center bg-[#f6f5f3] overflow-visible py-0.5 px-2 lg:px-4"
          style="min-width: 200px;"
        >
          <TimelineContainer height={52} showControls={false} embedded={true} />
        </div>
      </div>
    {/snippet}
  </CanvasFrame>
</div>

{#if showDataPopup}
  <div
    class="modal modal-open"
    onclick={(e) => {
      if (e.target === e.currentTarget) showDataPopup = false
    }}
    onkeydown={(e) => {
      if (e.key === 'Escape') showDataPopup = false
    }}
  >
    <div class="modal-box w-11/12 max-w-5xl">
      <div class="flex justify-between">
        <div class="flex flex-col">
          <h3 class="font-bold text-lg">Data Explorer</h3>
          <p>Here you will find detailed information on the data that you have uploaded.</p>
        </div>

        <button class="btn btn-circle btn-sm" onclick={() => (showDataPopup = false)}>
          <MdClose class="h-5 w-5" />
        </button>
      </div>

      <div class="overflow-x-auto">
        <div class="flex flex-col">
          <div class="flex-col my-4">
            <h4 class="font-bold my-2">Codes:</h4>
            <div class="grid grid-cols-5 gap-4">
              {#each $CodeStore as code (code.code)}
                <div class="badge badge-neutral">{code.code}</div>
              {/each}
            </div>
          </div>

          <h4 class="font-bold">Users:</h4>
          {#each $UserStore as user (user.name)}
            <div class="my-4">
              <div
                tabindex="0"
                class="text-primary-content bg-[#e6e4df] collapse"
                aria-controls="collapse-content-{user.name}"
                role="button"
              >
                <input type="checkbox" class="peer" />
                <div class="collapse-title font-semibold">{capitalizeEachWord(user.name)}</div>

                <div class="collapse-content">
                  <div class="flex flex-col">
                    <div class="flex">
                      <h2 class="font-medium">Color:</h2>
                      <div class="badge ml-2">{user.color}</div>
                    </div>
                    <div class="flex">
                      <h2 class="font-medium">Enabled</h2>
                      {#if user.enabled}
                        <div class="badge badge-success ml-2">{user.enabled}</div>
                      {:else}
                        <div class="badge badge-error ml-2">{user.enabled}</div>
                      {/if}
                    </div>
                  </div>
                  <h2 class="font-medium">Data Points:</h2>
                  <DataPointTable dataPoints={user.dataTrail} />
                </div>
              </div>
            </div>
          {/each}
        </div>
      </div>
      <div class="modal-action">
        <button class="btn" onclick={() => (showDataPopup = false)}>Close</button>
      </div>
    </div>
  </div>
{/if}

<IgsInfoModal
  {isModalOpen}
  onLoadData={() => (showImportDialog = true)}
  onLoadExample={(id) => {
    // Open the Data panel too, so the example is shown among the others.
    loadExample(id)
    openDataPanel()
  }}
/>

<OnboardingTour />

<ModeIndicator />

<SaveCodeDialog
  isOpen={showSaveCode}
  rangesOf={(user) => p5Instance?.selectionRanges(user) ?? []}
  onClose={() => (showSaveCode = false)}
  onSaved={() => p5Instance?.loop()}
/>

<DataImporter
  isOpen={showImportDialog}
  context={importContext}
  onClose={() => (showImportDialog = false)}
  onImport={handleImportFiles}
  onTryExample={openDataPanel}
/>

<svelte:window
  onkeydown={(e) => {
    if (pendingExampleId && e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      pendingExampleId = ''
    }
  }}
/>

{#if pendingExampleId}
  <div
    class="modal modal-open"
    style="z-index: {Z_INDEX.MODAL}"
    role="alertdialog"
    aria-modal="true"
    aria-labelledby="switch-title"
  >
    <div class="modal-box max-w-sm">
      <h3 id="switch-title" class="font-semibold text-lg">Replace your data?</h3>
      <p class="text-sm opacity-70 mt-2">
        Opening “{EXAMPLE_DATASETS[pendingExampleId]?.label}” clears the files you loaded. You can
        load them again afterwards.
      </p>
      <div class="modal-action">
        <button class="btn btn-ghost btn-sm" onclick={() => (pendingExampleId = '')}>Cancel</button>
        <button class="btn btn-primary btn-sm" onclick={() => showExample(pendingExampleId)}>
          Open example
        </button>
      </div>
    </div>
    <button class="modal-backdrop" aria-label="Cancel" onclick={() => (pendingExampleId = '')}
    ></button>
  </div>
{/if}

<style>
  /* CanvasFrame needs a bounded parent; it flexes the canvas stage between
     the navbar (top snippet) and the bottom bar (bottom snippet). */
  .app-frame {
    height: 100vh;
    /* dvh so the bottom bar isn't pushed under a mobile URL bar; nothing here
       scrolls, so it would be unreachable. */
    height: 100dvh;
  }

  .igs-left-rail {
    position: relative;
    display: flex;
    height: 100%;
    min-height: 0;
    border-right: 1px solid var(--color-base-300);
    --activity-bar-bg: var(--color-base-100);
    --activity-bar-border: var(--color-base-300);
    --activity-bar-fg: color-mix(in srgb, var(--color-base-content) 60%, transparent);
    --activity-bar-fg-hover: var(--color-base-content);
    --activity-bar-bg-hover: var(--color-base-200);
    --activity-bar-fg-active: var(--color-base-content);
    --activity-bar-bg-active: color-mix(in srgb, var(--color-primary) 15%, transparent);
    --activity-bar-accent: var(--color-primary);
    --activity-bar-focus: var(--color-primary);
    --side-panel-bg: var(--color-base-100);
    --side-panel-border: var(--color-base-300);
    --side-panel-title-fg: color-mix(in srgb, var(--color-base-content) 70%, transparent);
    --side-panel-close-fg: color-mix(in srgb, var(--color-base-content) 70%, transparent);
  }

  .igs-sidepanel-shell {
    display: flex;
    height: 100%;
    min-height: 0;
    overflow: hidden;
    transition: width 180ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  /* Below lg the panel overlays the canvas instead of squeezing it. */
  @media (max-width: 1023px) {
    .igs-sidepanel-shell {
      position: absolute;
      top: 0;
      bottom: 0;
      left: 100%;
      z-index: var(--igs-drawer-z);
    }
    .igs-sidepanel-shell--open {
      box-shadow: 4px 0 12px rgb(0 0 0 / 0.12);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .igs-sidepanel-shell {
      transition: none;
    }
  }

  .igs-sidepanel-shell--instant {
    transition: none;
  }

  :global(.igs-people .entity-toggle-list__item) {
    flex: 1 1 100%;
  }

  :global(.igs-people .entity-toggle-list__label) {
    flex: 1 1 auto;
    min-width: 0;
  }

  /* Data panel */
  .igs-card {
    border: 1px solid var(--color-base-300);
    border-radius: 0.75rem;
    background: var(--color-base-100);
    overflow: hidden;
  }
  .igs-card--empty {
    border-style: dashed;
    background: color-mix(in srgb, var(--color-base-200) 45%, transparent);
  }
  .igs-card-action {
    flex: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.375rem;
    padding: 0.5rem;
    font-size: 0.8125rem;
    opacity: 0.7;
    cursor: pointer;
  }
  .igs-card-action:hover {
    opacity: 1;
    background: var(--color-base-200);
  }
  .igs-example--selected {
    background: color-mix(in srgb, var(--color-primary) 10%, transparent);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-primary) 40%, transparent);
  }
  .split-video-pane {
    width: 100%;
    height: 100%;
    background: #000;
  }

  #p5-canvas-container {
    position: relative;
    width: 100%;
    height: 100%;
    overflow: hidden;
  }

  /* Top-left, over the floor plan they rotate. Translucent like the 3D axes
     legend so both read as canvas overlays. */
  .rotate-controls {
    position: absolute;
    top: 0.75rem;
    left: 0.75rem;
    background: rgb(255 255 255 / 0.85);
    border: 1px solid rgb(0 0 0 / 0.1);
  }

  /* Stops the YouTube iframe swallowing the pointermove/pointerup SplitPane
     listens for on `document`. */
  .pane-inert {
    pointer-events: none;
  }

  /* SplitPane's panels sum to 100% with `flex-shrink: 0` and then add an 8px
     divider, clipping the canvas pane's right edge. Let them shrink. */
  .app-frame :global(.split-pane__panel) {
    flex-shrink: 1;
  }
</style>
