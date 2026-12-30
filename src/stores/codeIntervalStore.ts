import { get, writable, type Readable } from 'svelte/store'
import type { CodeInterval } from '../lib/core/types'
import { stampPeople } from '../lib/codes/stamp-codes'
import { nextRevision, type User } from '../models/user'
import UserStore from './userStore'

/**
 * Every code time range loaded, in load order: the single source of truth for
 * which points carry which codes.
 *
 * Each point's `codes` is derived from this list and is never edited anywhere
 * else. The store is read-only from outside; the only ways to change it are
 * the functions below, so every change is paired with the right re-stamp.
 * Core.finalizeUserData also stamps from it whenever trails change.
 *
 * It lives in a module, not on Core, because Core is rebuilt every time the
 * canvas remounts and the ranges must outlive that.
 *
 * The code names, colours and on/off state live separately, in CodeStore.
 */
const store = writable<CodeInterval[]>([])

const CodeIntervalStore: Readable<CodeInterval[]> = { subscribe: store.subscribe }
export default CodeIntervalStore

/**
 * Replaces every range and re-stamps every user, bumping each revision so the
 * drawing caches rebuild. Used to clear codes, reset for a new dataset, and
 * undo or redo either.
 */
export function setCodeIntervals(intervals: CodeInterval[]): void {
  store.set(intervals)
  if (get(UserStore).length === 0) return
  UserStore.update((users) => {
    stampUsers(users)
    return users
  })
}

/**
 * Re-stamps the given users from the current ranges, bumping each revision so
 * the drawing caches rebuild. Pass every loaded user: a range for one person
 * labels everyone when that person isn't among them (see stampPeople).
 *
 * Used whenever trails or ranges change, and for putting users back from a
 * history snapshot: their labels date from when the snapshot was taken, and the
 * ranges may have changed since.
 */
export function stampUsers(users: readonly User[]): void {
  stampPeople(users, get(store))
  for (const user of users) user.revision = nextRevision()
}

/**
 * Appends ranges from a code file without re-stamping. Only for Core's code
 * importers: every file load ends in Core.finalizeUserData, which stamps every
 * user from this store, so stamping here as well would do the work twice.
 */
export function addCodeIntervals(intervals: CodeInterval[]): void {
  if (intervals.length === 0) return
  store.update((current) => [...current, ...intervals])
}
