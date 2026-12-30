// The naming rule that ties a code file to one person.
//
// A multi-code file named `<person>-codes.csv` labels only that person's points.
// It is the name Mondrian Transcription gives each path's code file
// (`Teacher-codes.csv`, or `Teacher-2-codes.csv` when two paths share a name), so
// its exports load per person as they are. Anything may follow `-codes-`: Mondrian
// puts a number there when a file name is taken, and IGS's own export puts what was
// selected there (`teacher-codes-stops-circle.csv`).
//
// Any other code file labels everyone, as does a `-codes` file whose person isn't
// loaded: see rangeLabelsPerson.

/** `teacher` from `teacher-codes`, `teacher-2-codes`, `teacher-codes-stops`. */
const PERSON_CODE_FILE = /^(.+?)-codes(?:-.*)?$/

/** The ` (1)` a browser adds when a file of the same name is already downloaded. */
const BROWSER_COPY_SUFFIX = /\s*\(\d+\)$/

/**
 * The person a code file is for, lowercased to match how people are named, or
 * undefined if the name doesn't follow the rule. Takes the name with or without
 * its `.csv`.
 */
export function personFromCodeFileName(fileName: string): string | undefined {
  const name = fileName
    .trim()
    .replace(/\.csv$/i, '')
    .replace(BROWSER_COPY_SUFFIX, '')
    .toLowerCase()
  return PERSON_CODE_FILE.exec(name)?.[1].trim() || undefined
}

/** The file name for one person's exported code, e.g. `teacher-codes-stops-circle.csv`. */
export function personCodeFileName(person: string, selection: string): string {
  return `${person}-codes-${selection}.csv`
}
