<script lang="ts">
  import { writable, type Writable } from 'svelte/store'
  import { EXAMPLE_DATASETS } from '#lib/core/example-datasets.ts'
  import { onMount, onDestroy } from 'svelte'
  import MdRoute from '~icons/mdi/routes'
  import MdChat from '~icons/mdi/chat-outline'
  import MdVideo from '~icons/mdi/video-outline'
  import MdCube from '~icons/mdi/cube-outline'
  import MdPlayCircle from '~icons/mdi/play-circle-outline'
  import MdFileDocument from '~icons/mdi/file-document-outline'
  import MdCompass from '~icons/mdi/compass-outline'
  import MdMessage from '~icons/mdi/message-outline'
  import MdShieldLock from '~icons/mdi/shield-lock-outline'
  import MdGithub from '~icons/mdi/github'
  import MdCite from '~icons/mdi/school-outline'
  import MdUpload from '~icons/mdi/tray-arrow-up'
  import MdArrowDown from '~icons/mdi/arrow-down'

  const CITATION =
    'Shapiro, B. R., Silvis, D., & Hall, R. (2025). Visualization as theory and experience: interactive qualitative data visualization for the learning sciences. Journal of the Learning Sciences, 34(5), 840–871.'

  interface Props {
    isModalOpen?: Writable<boolean>
    /** Opens the file import dialog. */
    onLoadData: () => void
    onLoadExample: (id: string) => void
  }

  let { isModalOpen = writable(false), onLoadData, onLoadExample }: Props = $props()

  /** Thumbnails are specific to this modal, as is `title` where a dataset
   *  label reads as ambiguous without the collection heading the example
   *  picker gives it; otherwise the label comes from EXAMPLE_DATASETS. */
  const cards: { id: string; image: string; title?: string }[] = [
    { id: 'example-1', image: '/images/1-example-jordan.webp' },
    {
      id: 'example-2',
      image: '/images/2-example-museum.webp',
      title: 'Museum Gallery Visit',
    },
    { id: 'example-3', image: '/images/3-example-timss.webp', title: '8th Grade Science Lesson' },
    { id: 'example-12', image: '/images/4-example-tour.webp' },
  ]
  const examples = cards.map(({ id, image, title }) => ({
    id,
    image,
    title: title ?? EXAMPLE_DATASETS[id]?.label ?? id,
  }))

  function loadExample(exampleId: string) {
    closeModal()
    onLoadExample(exampleId)
  }

  function closeModal() {
    $isModalOpen = false
  }

  function handleKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape' && $isModalOpen) {
      e.preventDefault()
      e.stopPropagation()
      closeModal()
    }
  }

  onMount(() => {
    document.addEventListener('keydown', handleKeyDown)
  })

  onDestroy(() => {
    if (typeof document !== 'undefined') {
      document.removeEventListener('keydown', handleKeyDown)
    }
  })
</script>

{#if $isModalOpen}
  <div class="modal modal-open">
    <div class="modal-box max-w-5xl p-8 relative">
      <!-- Close button -->
      <button
        onclick={closeModal}
        class="absolute top-4 right-4 text-gray-400 hover:text-gray-600 text-2xl leading-none cursor-pointer"
        aria-label="Close"
      >
        &times;
      </button>

      <!-- Header -->
      <div class="text-center mb-6">
        <h1 class="text-4xl font-bold text-gray-800">Interaction Geography Slicer</h1>
        <p class="text-xl text-gray-500 mt-3">
          Dynamically visualize how people move and interact over space and time
        </p>

        <!-- Feature strip -->
        <div
          class="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 mt-4 text-base text-gray-500"
        >
          <span class="flex items-center gap-1.5"><MdRoute /> Movement over time</span>
          <span class="flex items-center gap-1.5"><MdChat /> Conversation in space</span>
          <span class="flex items-center gap-1.5"><MdVideo /> Synced video</span>
          <span class="flex items-center gap-1.5"><MdCube /> 2D & 3D views</span>
        </div>
      </div>

      <!-- Example cards -->
      <h2 class="flex items-center justify-center gap-2 text-lg font-semibold text-green-700 mb-5">
        <MdArrowDown class="text-xl" /> Start slicing with an example
      </h2>
      <div class="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        {#each examples as example (example.id)}
          <button
            onclick={() => loadExample(example.id)}
            class="group flex flex-col rounded-lg border border-base-300 overflow-hidden hover:border-green-700 hover:shadow-md transition-all cursor-pointer"
          >
            <div class="aspect-[4/3] bg-base-200 relative overflow-hidden">
              <img
                src={example.image}
                alt={example.title}
                class="w-full h-full object-cover group-hover:scale-105 transition-transform"
              />
            </div>
            <div class="p-2.5 text-center">
              <p class="font-medium text-base leading-tight text-balance">{example.title}</p>
            </div>
          </button>
        {/each}
      </div>

      <!-- Or load your own data -->
      <div class="flex flex-col items-center mb-4">
        <div
          class="flex items-center gap-3 w-64 mb-3 text-sm text-gray-400 uppercase tracking-wide"
        >
          <span class="flex-1 h-px bg-base-300"></span>
          <span>or</span>
          <span class="flex-1 h-px bg-base-300"></span>
        </div>
        <div class="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
          <button
            onclick={() => {
              closeModal()
              onLoadData()
            }}
            class="btn btn-primary btn-soft btn-lg gap-2 text-green-700"
          >
            <MdUpload class="text-xl" /> Load Your Data
          </button>
          <a
            href="/guide"
            target="_blank"
            class="flex items-center gap-1 text-sm text-gray-500 hover:text-green-700 hover:underline"
          >
            <MdFileDocument /> Data format guide
          </a>
        </div>
      </div>

      <!-- Secondary actions -->
      <div class="flex flex-wrap justify-center gap-3 mb-6">
        <button
          onclick={() => {
            closeModal()
            window.dispatchEvent(new Event('restart-tour'))
          }}
          class="btn btn-ghost gap-1.5 font-normal text-gray-600"
        >
          <MdCompass class="text-lg" /> Take a Tour
        </button>
        <a
          href="https://www.youtube.com/watch?v=smoxv9AspHA"
          target="_blank"
          class="btn btn-ghost gap-1.5 font-normal text-gray-600"
        >
          <MdPlayCircle class="text-lg" /> Watch Demo
        </a>
        <a
          href="https://forms.gle/M1gvdgSvdH9yXAABA"
          target="_blank"
          class="btn btn-ghost gap-1.5 font-normal text-gray-600"
        >
          <MdMessage class="text-lg" /> Feedback
        </a>
      </div>

      <!-- Footer -->
      <div class="text-sm text-gray-500 border-t border-base-300 pt-6">
        <div class="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
          <span class="flex items-center gap-1.5" title="Your data never leaves your device">
            <MdShieldLock class="text-base text-emerald-600" /> 100% private, runs in your browser
          </span>
          <span aria-hidden="true">•</span>
          <a
            href="https://github.com/BenRydal/igs"
            target="_blank"
            title="GPL v3"
            class="flex items-center gap-1.5 hover:underline"
          >
            <MdGithub class="text-base" /> Open source
          </a>
          <span aria-hidden="true">•</span>
          <a
            href="https://doi.org/10.1080/10508406.2025.2537945"
            target="_blank"
            title={CITATION}
            class="flex items-center gap-1.5 hover:underline"
          >
            <MdCite class="text-base" /> Cite
          </a>
        </div>
        <p class="text-center mt-3">
          Designed by
          <a href="https://www.benrydal.com" target="_blank" class="hover:underline">
            Ben Rydal Shapiro
          </a>
          and
          <a href="https://www.edwinzhao.com" target="_blank" class="hover:underline">Edwin Zhao</a>
        </p>
      </div>
    </div>
  </div>
{/if}
