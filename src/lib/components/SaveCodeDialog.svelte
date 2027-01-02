<script lang="ts">
  import { untrack } from 'svelte'
  import UserStore from '../../stores/userStore'
  import CodeStore from '../../stores/codeStore'
  import ConfigStore from '../../stores/configStore'
  import { toastStore } from '../../stores/toastStore'
  import { openModal, closeModal } from '../../stores/modalStore'
  import { Z_INDEX } from '$lib/styles/z-index'
  import { addCode } from '$lib/history/data-actions'
  import {
    describeFiltersInWords,
    normalizeCodeName,
    scopeUsesPerson,
    selectionIntervals,
    selectionRanges,
    suggestScopeCodeName,
    summarizeIntervals,
    uniqueCodeName,
    type CodeScope,
    type TimeRange,
  } from '$lib/codes/selection-export'
  import type { User } from '../../models/user'

  // Saves what the movement drawing shows now as a code, straight into the code
  // list. Whose times it covers and whom it labels is the scope the user picks,
  // each scope written out as a sentence from the current filters.
  //
  // With one person loaded every scope codes the same points, so the dialog
  // drops the choice and saves the code as theirs: if more people load later,
  // it stays on that person's path.

  interface Props {
    isOpen: boolean
    /** A person's times under the current filters; see IgsP5.selectionRanges. */
    rangesOf: (user: User) => TimeRange[]
    onClose: () => void
    /** Called after the code is added, to redraw. */
    onSaved: () => void
  }

  let { isOpen, rangesOf, onClose, onSaved }: Props = $props()

  $effect(() => {
    if (isOpen) {
      openModal('saveCode', { onClose })
      return () => closeModal('saveCode')
    }
  })

  /** The people the drawing shows: whose times the code can come from. */
  const people = $derived($UserStore.filter((user) => user.enabled))
  /**
   * Only one person is loaded, so there is nothing to choose. Counts everyone
   * loaded, not only those shown: coding everyone would also code hidden people.
   */
  const onePerson = $derived($UserStore.length === 1)

  let scope = $state<CodeScope>('person')
  let personName = $state('')
  /** What the user typed, or null while the name follows the suggestion. */
  let typedName = $state<string | null>(null)

  // Each time the dialog opens, start from the first person shown and the
  // suggested name.
  $effect(() => {
    if (!isOpen) return
    scope = 'person'
    personName = untrack(() => people[0]?.name ?? '')
    typedName = null
  })

  const person = $derived(people.find((user) => user.name === personName))
  const takenNames = $derived([...new Set(['no codes', ...$CodeStore.map((entry) => entry.code)])])
  const suggestedName = $derived(
    uniqueCodeName(suggestScopeCodeName(scope, personName, $ConfigStore), takenNames)
  )
  const codeName = $derived(normalizeCodeName(typedName ?? suggestedName))

  const nameError = $derived(
    !codeName
      ? 'Give the code a name'
      : takenNames.includes(codeName)
        ? `A code called “${codeName}” already exists`
        : ''
  )

  /**
   * The times Save would code. Filters can't change while the dialog is open.
   * Kept apart from the code name, so typing a name doesn't filter the paths
   * again.
   */
  const ranges = $derived.by(() => {
    if (!isOpen) return []
    if (scopeUsesPerson(scope) && !person) return []
    return selectionRanges({
      scope,
      person: personName,
      people: people.map((user) => user.name),
      rangesOf: (name) => {
        const user = people.find((candidate) => candidate.name === name)
        return user ? rangesOf(user) : []
      },
    })
  })

  const summary = $derived(summarizeIntervals(ranges))

  const canSave = $derived(!nameError && ranges.length > 0)

  /** e.g. 'stopped in the circle', finishing "while Teacher is …". */
  const filterWords = $derived(describeFiltersInWords($ConfigStore))

  function save() {
    if (!canSave) return
    addCode(codeName, selectionIntervals(ranges, { scope, code: codeName, person: personName }))
    toastStore.success(`Saved code “${codeName}”: ${summary}.`)
    onSaved()
    onClose()
  }
</script>

<!-- The person whose times the code covers, shared by the first two sentences.
     Plain text when there is only one person to choose. -->
{#snippet personMenu()}
  {#if people.length > 1}
    <select
      class="select select-bordered select-xs font-normal w-auto"
      aria-label="Person"
      bind:value={personName}
    >
      {#each people as user (user.name)}
        <option value={user.name}>{user.name}</option>
      {/each}
    </select>
  {:else}
    {personName}
  {/if}
{/snippet}

{#if isOpen}
  <div
    class="modal modal-open"
    style="z-index: {Z_INDEX.MODAL}"
    role="dialog"
    aria-modal="true"
    aria-labelledby="save-code-title"
    tabindex="-1"
  >
    <form
      class="modal-box max-w-md flex flex-col gap-4"
      onsubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      <div>
        <h3 id="save-code-title" class="font-semibold text-lg">Save selection as code</h3>
        <p class="text-sm opacity-60 mt-0.5">Codes the times the paths show with your filters.</p>
      </div>

      {#if onePerson}
        <p class="text-sm">
          <span class="font-semibold">Code {personName}</span><br />
          <span class="opacity-70">while {personName} is {filterWords}</span>
        </p>
      {:else}
        <fieldset class="flex flex-col gap-3">
          <legend class="sr-only">Who gets the code, and when</legend>

          <label class="flex items-start gap-2 cursor-pointer">
            <input
              type="radio"
              class="radio radio-sm mt-0.5"
              name="code-scope"
              value="person"
              bind:group={scope}
            />
            <span class="text-sm">
              <span class="font-semibold"
                >Code {#if scope === 'person'}{@render personMenu()}{:else}{personName}{/if}</span
              ><br />
              <span class="opacity-70">while {personName} is {filterWords}</span>
            </span>
          </label>

          <label class="flex items-start gap-2 cursor-pointer">
            <input
              type="radio"
              class="radio radio-sm mt-0.5"
              name="code-scope"
              value="everyone-while-person"
              bind:group={scope}
            />
            <span class="text-sm">
              <span class="font-semibold">Code everyone</span><br />
              <span class="opacity-70">while</span>
              {#if scope === 'everyone-while-person'}{@render personMenu()}{:else}<span
                  class="opacity-70">{personName}</span
                >{/if}
              <span class="opacity-70">is {filterWords}</span>
            </span>
          </label>

          <label class="flex items-start gap-2 cursor-pointer">
            <input
              type="radio"
              class="radio radio-sm mt-0.5"
              name="code-scope"
              value="everyone-while-anyone"
              bind:group={scope}
            />
            <span class="text-sm">
              <span class="font-semibold">Code everyone</span><br />
              <span class="opacity-70">while anyone is {filterWords}</span>
            </span>
          </label>
        </fieldset>
      {/if}

      <label class="flex flex-col gap-1">
        <span class="text-xs font-semibold uppercase tracking-wide opacity-60">Code name</span>
        <input
          type="text"
          class="input input-bordered input-sm"
          class:input-error={nameError}
          value={typedName ?? suggestedName}
          oninput={(e) => (typedName = e.currentTarget.value)}
          aria-invalid={nameError ? 'true' : undefined}
          aria-describedby="save-code-status"
        />
      </label>

      <p id="save-code-status" class="text-sm" class:text-error={nameError}>
        {#if nameError}
          {nameError}
        {:else if ranges.length === 0}
          <span class="opacity-70">Nothing matches the current filters.</span>
        {:else}
          <span class="opacity-70">Covers {summary}.</span>
        {/if}
      </p>

      <div class="modal-action mt-0">
        <button type="button" class="btn btn-ghost btn-sm" onclick={onClose}>Cancel</button>
        <button type="submit" class="btn btn-primary btn-sm" disabled={!canSave}>Save code</button>
      </div>
    </form>
    <button type="button" class="modal-backdrop" aria-label="Cancel" onclick={onClose}></button>
  </div>
{/if}
