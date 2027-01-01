<script lang="ts">
  import { onMount, onDestroy, type Component } from 'svelte'
  import { SvelteMap, SvelteSet } from 'svelte/reactivity'
  import { Z_INDEX } from '#lib/styles/z-index.ts'
  import { formatFileSize, getFileSizeLimit } from '#lib/validation/rules.ts'
  import {
    SUPPORTED_EXTENSIONS,
    ACCEPT_STRING,
    getFileExtension,
  } from '#lib/validation/file-types.ts'
  import { detectFileKind, type ImportKind } from '#lib/import/detect-file-kind.ts'
  import { isZipFile, readZip, ZipImportError } from '#lib/import/zip.ts'
  import type { ImportContext, ImportRequest } from '#lib/import/types.ts'
  import { toastStore } from '../../../stores/toastStore'
  import { openModal, closeModal } from '../../../stores/modalStore'
  import { parseYouTubeUrl } from '#lib/video/video-service.ts'

  import MdClose from '~icons/mdi/close'
  import MdUpload from '~icons/mdi/tray-arrow-up'
  import MdFloorPlan from '~icons/mdi/floor-plan'
  import MdRoute from '~icons/mdi/routes'
  import MdMapMarkerPath from '~icons/mdi/map-marker-path'
  import MdMessageText from '~icons/mdi/message-text-outline'
  import MdTagOutline from '~icons/mdi/tag-outline'
  import MdVideo from '~icons/mdi/video-outline'
  import MdHelp from '~icons/mdi/file-question-outline'
  import MdCheckCircle from '~icons/mdi/check-circle'
  import MdCircleOutline from '~icons/mdi/circle-outline'
  import MdAlert from '~icons/mdi/alert-outline'
  import MdYoutube from '~icons/mdi/youtube'

  interface Props {
    isOpen: boolean
    context: ImportContext
    onClose: () => void
    onImport: (request: ImportRequest) => void | Promise<void>
    /** Shows the examples instead, for someone without data of their own yet. */
    onTryExample: () => void
  }

  let { isOpen = false, context, onClose, onImport, onTryExample }: Props = $props()

  // Track modal open state in the modal stack for p5 loop prevention
  $effect(() => {
    if (isOpen) {
      openModal('fileImport')
    } else {
      closeModal('fileImport')
    }
  })

  let files = $state<File[]>([])
  /** Detected kind per file name; filled in asynchronously as files are added. */
  const kinds = new SvelteMap<string, ImportKind>()
  let isDragOver = $state(false)
  let isImporting = $state(false)
  let replace = $state(true)
  let youtubeUrl = $state('')
  let fileInput = $state<HTMLInputElement>()

  // Each time the dialog opens: an example is replaced, your own data is added to.
  $effect(() => {
    if (isOpen) replace = context.kind !== 'user'
  })

  const youtubeId = $derived(youtubeUrl.trim() ? parseYouTubeUrl(youtubeUrl.trim()) : null)
  const youtubeInvalid = $derived(youtubeUrl.trim() !== '' && !youtubeId)

  const KIND_INFO: Record<ImportKind, { label: string; icon: Component }> = {
    floorplan: { label: 'Floor plan', icon: MdFloorPlan },
    movement: { label: 'Movement', icon: MdRoute },
    gps: { label: 'GPS movement', icon: MdMapMarkerPath },
    conversation: { label: 'Conversation', icon: MdMessageText },
    codes: { label: 'Codes', icon: MdTagOutline },
    video: { label: 'Video', icon: MdVideo },
    unknown: { label: 'Not recognised', icon: MdHelp },
  }

  function countOf(...wanted: ImportKind[]) {
    return files.filter((f) => wanted.includes(kinds.get(f.name) ?? 'unknown')).length
  }

  /** Whether the canvas keeps what it shows now. */
  const keeping = $derived(!replace && context.kind !== 'none')
  const keepsFloorPlan = $derived(
    keeping && (context.kind === 'example' || (context.kind === 'user' && context.hasFloorPlan))
  )
  const keepsMovement = $derived(
    keeping && (context.kind === 'example' || (context.kind === 'user' && context.hasMovement))
  )

  type ChecklistRow = {
    key: string
    label: string
    icon: Component
    hint: string
    required: boolean
    /** What satisfies the row, or '' when nothing does yet. */
    status: string
  }

  const checklist = $derived.by<ChecklistRow[]>(() => {
    const gps = countOf('gps')
    const plans = countOf('floorplan')
    const movement = countOf('movement')
    const talk = countOf('conversation')
    const codes = countOf('codes')
    const videos = countOf('video')
    const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

    return [
      {
        key: 'floorplan',
        label: 'Floor plan',
        icon: MdFloorPlan,
        hint: 'PNG or JPG image of the space',
        required: true,
        status: plans
          ? plural(plans, 'image')
          : gps
            ? 'Map from GPS'
            : keepsFloorPlan
              ? 'Keeping current'
              : '',
      },
      {
        key: 'movement',
        label: 'Movement',
        icon: MdRoute,
        hint: 'CSV per person: time, x, y',
        required: true,
        status:
          movement + gps
            ? plural(movement + gps, 'person', 'people')
            : keepsMovement
              ? 'Keeping current'
              : '',
      },
      {
        key: 'conversation',
        label: 'Conversation',
        icon: MdMessageText,
        hint: 'CSV: time, speaker, talk',
        required: false,
        status: talk ? plural(talk, 'file') : '',
      },
      {
        key: 'codes',
        label: 'Codes',
        icon: MdTagOutline,
        hint: 'CSV: start, end (and optional code)',
        required: false,
        status: codes ? plural(codes, 'file') : '',
      },
      {
        key: 'video',
        label: 'Video',
        icon: MdVideo,
        hint: 'MP4 file or YouTube link',
        required: false,
        status: videos ? 'MP4' : youtubeId ? 'YouTube' : '',
      },
    ]
  })

  const missingRequired = $derived(checklist.filter((r) => r.required && !r.status))
  const unknownCount = $derived(countOf('unknown'))
  const canImport = $derived(
    !isImporting && !youtubeInvalid && (files.length > 0 || youtubeId !== null)
  )

  /**
   * Replaces each ZIP with the files inside it, so they are listed, classified
   * and loaded like files picked one by one. A ZIP that can't be used is
   * reported and left out; the other files still go ahead.
   */
  async function unpackZips(picked: File[]): Promise<File[]> {
    const out: File[] = []
    for (const file of picked) {
      if (!isZipFile(file)) {
        out.push(file)
        continue
      }
      try {
        const { files: inside, unsupported, oversized } = await readZip(file)
        // Oversized files get their own message below, so this is only for a ZIP
        // with nothing IGS reads at all.
        if (inside.length === 0 && oversized.length === 0) {
          toastStore.error(`${file.name} has no files IGS can load`)
        } else if (unsupported.length > 0) {
          const n = unsupported.length
          toastStore.info(`${n} file${n > 1 ? 's' : ''} in ${file.name} skipped (unsupported type)`)
        }
        if (oversized.length > 0) {
          toastStore.error(`Too large, in ${file.name}: ${oversized.join(', ')}`, {
            duration: 5000,
          })
        }
        out.push(...inside)
      } catch (error) {
        if (error instanceof ZipImportError) {
          toastStore.error(error.message, { duration: 7000 })
        } else {
          console.error(`Couldn't open ${file.name}:`, error)
          toastStore.error(`Couldn't open ${file.name}`)
        }
      }
    }
    return out
  }

  async function addFiles(picked: File[]) {
    const supported = picked.filter((f) => SUPPORTED_EXTENSIONS.includes(getFileExtension(f.name)))
    const unsupported = picked.length - supported.length
    if (unsupported > 0) {
      toastStore.error(
        `${unsupported} file${unsupported > 1 ? 's' : ''} skipped (unsupported type)`
      )
    }
    const newFiles = await unpackZips(supported)

    // Still needed after readZip's own checks, for the files that were not in a ZIP.
    const oversized = newFiles.filter((f) => f.size > getFileSizeLimit(f.name))
    if (oversized.length > 0) {
      const list = oversized
        .map(
          (f) =>
            `${f.name} (${formatFileSize(f.size)} exceeds ${formatFileSize(getFileSizeLimit(f.name))})`
        )
        .join(', ')
      toastStore.error(`Too large: ${list}`, { duration: 5000 })
    }

    // Names key the file list and `kinds`, so each may appear once. Unpacking
    // makes repeats common within one pick: two Mondrian exports both hold
    // floor-plan.png, and a ZIP's files are named without their folders.
    const taken = new SvelteSet(files.map((f) => f.name))
    const fresh: File[] = []
    const duplicates: string[] = []
    for (const f of newFiles) {
      if (oversized.includes(f)) continue
      if (taken.has(f.name)) {
        duplicates.push(f.name)
        continue
      }
      taken.add(f.name)
      fresh.push(f)
    }
    if (duplicates.length > 0) {
      toastStore.warning(
        `Skipped, a file with the same name is already added: ${[...new Set(duplicates)].join(', ')}`,
        { duration: 5000 }
      )
    }
    if (fresh.length === 0) return

    files = [...files, ...fresh]
    await Promise.all(
      fresh.map(async (f) => {
        kinds.set(f.name, await detectFileKind(f))
      })
    )
  }

  async function handleDrop(event: DragEvent) {
    event.preventDefault()
    isDragOver = false
    const dropped = event.dataTransfer?.files
    if (dropped) await addFiles(Array.from(dropped))
  }

  async function handleFileInput(event: Event) {
    const input = event.target as HTMLInputElement
    if (input.files) await addFiles(Array.from(input.files))
    // Reset so the same file can be picked again after removing it
    input.value = ''
  }

  function removeFile(file: File) {
    files = files.filter((f) => f !== file)
    kinds.delete(file.name)
  }

  async function handleImport() {
    if (!canImport) return
    isImporting = true
    try {
      await onImport({
        files,
        replace,
        youtubeId: youtubeId ?? undefined,
      })
      handleClose()
    } catch (error) {
      console.error('Import error:', error)
      toastStore.error(error instanceof Error ? error.message : 'Failed to import files')
    } finally {
      isImporting = false
    }
  }

  function handleClose() {
    files = []
    kinds.clear()
    isDragOver = false
    youtubeUrl = ''
    onClose()
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (isOpen && event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      handleClose()
    }
  }

  onMount(() => window.addEventListener('keydown', handleKeyDown))
  onDestroy(() => {
    if (typeof window !== 'undefined') window.removeEventListener('keydown', handleKeyDown)
    // Ensure modal is unregistered if component is destroyed while open
    closeModal('fileImport')
  })
</script>

{#snippet glyph(Icon: Component, cls = 'w-4 h-4')}
  <span class="{cls} shrink-0 inline-flex"><Icon /></span>
{/snippet}

{#if isOpen}
  <div
    class="modal modal-open"
    style="z-index: {Z_INDEX.MODAL}"
    onclick={(e) => e.target === e.currentTarget && handleClose()}
    role="dialog"
    aria-modal="true"
    aria-labelledby="import-title"
    tabindex="-1"
  >
    <div class="modal-box w-11/12 max-w-3xl p-0 overflow-hidden">
      <!-- Header -->
      <div class="flex items-start justify-between gap-4 px-6 pt-5 pb-4 border-b border-base-300">
        <div>
          <h3 id="import-title" class="font-semibold text-lg">Load your data</h3>
          <p class="text-sm opacity-60 mt-0.5">
            Files are read in your browser and never uploaded.
            <a href="/guide" target="_blank" class="link link-hover text-primary">
              Data format guide
            </a>
          </p>
        </div>
        <button class="btn btn-circle btn-sm btn-ghost" onclick={handleClose} aria-label="Close">
          {@render glyph(MdClose, 'w-5 h-5')}
        </button>
      </div>

      <div class="grid md:grid-cols-[1fr_15rem] max-h-[70vh] overflow-y-auto">
        <!-- Left: drop zone + files -->
        <div class="flex flex-col gap-4 p-6 min-w-0">
          <button
            type="button"
            class="igs-dropzone flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors cursor-pointer
              {isDragOver
              ? 'border-primary bg-primary/10'
              : 'border-base-300 hover:border-primary/60 hover:bg-base-200/50'}"
            ondrop={handleDrop}
            ondragover={(e) => {
              e.preventDefault()
              isDragOver = true
            }}
            ondragleave={() => (isDragOver = false)}
            onclick={() => fileInput?.click()}
          >
            <span
              class="w-10 h-10 rounded-full bg-primary/10 text-primary inline-flex items-center justify-center"
            >
              <MdUpload class="w-6 h-6" />
            </span>
            <span class="font-medium">
              {isDragOver ? 'Drop to add' : 'Drop files here or click to browse'}
            </span>
            <span class="text-xs opacity-60">
              CSV, PNG, JPG, GPX, KML, MP4, or a ZIP of them — select several at once
            </span>
          </button>
          <input
            bind:this={fileInput}
            type="file"
            multiple
            accept={ACCEPT_STRING}
            onchange={handleFileInput}
            class="hidden"
          />

          {#if files.length > 0}
            <ul class="flex flex-col divide-y divide-base-300 rounded-xl border border-base-300">
              {#each files as file (file.name)}
                {@const kind = kinds.get(file.name)}
                {@const info = kind ? KIND_INFO[kind] : null}
                <li class="flex items-center gap-3 px-3 py-2">
                  <span
                    class="w-8 h-8 rounded-lg inline-flex items-center justify-center shrink-0 {kind ===
                    'unknown'
                      ? 'bg-warning/15 text-warning'
                      : 'bg-base-200'}"
                  >
                    {#if info}<info.icon class="w-5 h-5" />{/if}
                  </span>
                  <div class="min-w-0 flex-1">
                    <p class="truncate text-sm font-medium">{file.name}</p>
                    <p class="text-xs opacity-60">
                      {info ? info.label : 'Checking…'} · {formatFileSize(file.size)}
                    </p>
                  </div>
                  <button
                    class="btn btn-ghost btn-xs btn-square"
                    onclick={() => removeFile(file)}
                    aria-label="Remove {file.name}"
                  >
                    {@render glyph(MdClose)}
                  </button>
                </li>
              {/each}
            </ul>
            {#if unknownCount > 0}
              <p class="text-xs text-warning flex items-start gap-1.5">
                {@render glyph(MdAlert, 'w-4 h-4 mt-px')}
                {unknownCount === 1 ? "One CSV's" : `${unknownCount} CSVs'`} column headers weren't recognised.
                Check them against the format guide.
              </p>
            {/if}
          {/if}

          <div class="flex flex-col gap-1.5">
            <p id="youtube-label" class="text-sm font-medium">
              Video from YouTube <span class="text-xs font-normal opacity-50">optional</span>
            </p>
            <label
              class="input input-bordered input-sm flex items-center gap-2 w-full {youtubeInvalid
                ? 'input-error'
                : ''}"
            >
              {@render glyph(MdYoutube, 'w-4 h-4 text-error/80')}
              <input
                type="url"
                class="grow min-w-0"
                placeholder="Paste a YouTube link"
                aria-labelledby="youtube-label"
                bind:value={youtubeUrl}
              />
            </label>
            {#if youtubeInvalid}
              <p class="text-error text-xs">That doesn't look like a YouTube link.</p>
            {/if}
          </div>
        </div>

        <!-- Right: what's needed -->
        <aside
          class="bg-base-200/60 p-5 flex flex-col gap-3 border-t md:border-t-0 md:border-l border-base-300"
        >
          <h4 class="text-xs font-semibold uppercase tracking-wide opacity-60">What to include</h4>
          <ul class="flex flex-col gap-3">
            {#each checklist as row (row.key)}
              {@const done = row.status !== ''}
              <li class="flex items-start gap-2.5">
                <span
                  class="w-4 h-4 mt-0.5 shrink-0 inline-flex {done
                    ? 'text-success'
                    : row.required
                      ? 'opacity-50'
                      : 'opacity-25'}"
                >
                  {#if done}<MdCheckCircle />{:else}<MdCircleOutline />{/if}
                </span>
                <div class="min-w-0 flex-1">
                  <p class="text-sm font-medium flex items-baseline gap-1.5">
                    {row.label}
                    {#if !row.required}<span class="text-[11px] font-normal opacity-50">
                        optional
                      </span>{/if}
                  </p>
                  <p class="text-xs {done ? 'text-success' : 'opacity-60'}">
                    {done ? row.status : row.hint}
                  </p>
                </div>
              </li>
            {/each}
          </ul>
          <p class="text-[11px] leading-snug opacity-55 mt-1">
            Outdoors? A GPX, KML or CSV with time, lat, lng draws on a map instead of a floor plan.
          </p>
        </aside>
      </div>

      <!-- Footer -->
      <div class="flex flex-col gap-3 px-6 py-4 border-t border-base-300 bg-base-100">
        {#if context.kind === 'example'}
          <label class="flex items-start gap-2.5 cursor-pointer text-sm">
            <input type="checkbox" class="checkbox checkbox-sm mt-0.5" bind:checked={replace} />
            <span>
              Replace the example <span class="font-medium">“{context.label}”</span>
              <span class="block text-xs opacity-60">
                {replace
                  ? 'Only your files will be shown.'
                  : 'Your files will be drawn on top of the example.'}
              </span>
            </span>
          </label>
        {:else if context.kind === 'user'}
          <label class="flex items-start gap-2.5 cursor-pointer text-sm">
            <input type="checkbox" class="checkbox checkbox-sm mt-0.5" bind:checked={replace} />
            <span>
              Start over
              <span class="block text-xs opacity-60">
                {replace
                  ? 'Your current data will be cleared first.'
                  : 'These files will be added to the data already loaded.'}
              </span>
            </span>
          </label>
        {/if}

        <div class="flex items-center justify-end gap-3">
          {#if (files.length > 0 || youtubeId) && missingRequired.length > 0}
            <p class="text-xs opacity-70 mr-auto flex items-center gap-1.5">
              {@render glyph(MdAlert, 'w-4 h-4 text-warning')}
              Add {missingRequired.map((r) => r.label.toLowerCase()).join(' and ')} to see paths.
            </p>
          {:else if context.kind !== 'user' && files.length === 0 && !youtubeId}
            <p class="text-xs opacity-70 mr-auto">
              Don't have data yet?
              <button
                class="link link-hover text-primary"
                onclick={() => {
                  handleClose()
                  onTryExample()
                }}
              >
                Try an example
              </button>
            </p>
          {/if}
          <button class="btn btn-ghost btn-sm" onclick={handleClose}>Cancel</button>
          <button
            class="btn btn-primary btn-sm min-w-28"
            onclick={handleImport}
            disabled={!canImport}
          >
            {#if isImporting}
              <span class="loading loading-spinner loading-xs"></span> Loading…
            {:else}
              Load {files.length > 0
                ? `${files.length} file${files.length !== 1 ? 's' : ''}`
                : youtubeId
                  ? 'video'
                  : ''}
            {/if}
          </button>
        </div>
      </div>
    </div>
  </div>
{/if}
