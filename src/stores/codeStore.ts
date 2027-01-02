import { writable } from 'svelte/store'
import { USER_COLORS } from '../lib/constants/index.js'

export interface CodeEntry {
  enabled: boolean
  code: string
  color: string
}

export type CodeStoreState = CodeEntry[]

const CodeStore = writable<CodeStoreState>([])

export default CodeStore

/**
 * Adds the codes not already listed, each enabled with the next colour, and
 * the 'no codes' entry first if it is missing. Codes already listed keep their
 * colour and on/off state.
 */
export function addCodeEntries(codes: readonly string[]): void {
  CodeStore.update((current) => {
    const entries = current.some((entry) => entry.code === 'no codes')
      ? [...current]
      : [{ code: 'no codes', color: '#808080', enabled: true }, ...current]

    for (const code of codes) {
      if (entries.some((entry) => entry.code === code)) continue
      entries.push({
        code,
        color: USER_COLORS[entries.length % USER_COLORS.length],
        enabled: true,
      })
    }
    return entries
  })
}
