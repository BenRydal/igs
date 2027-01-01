import { describe, expect, it } from 'vitest'
import { personCodeFileName, personFromCodeFileName } from './code-file-name'

describe('personFromCodeFileName', () => {
  it("reads Mondrian's per-path code files", () => {
    expect(personFromCodeFileName('Teacher-codes.csv')).toBe('teacher')
    expect(personFromCodeFileName('Teacher-2-codes.csv')).toBe('teacher-2')
    expect(personFromCodeFileName('Teacher-codes-2.csv')).toBe('teacher')
  })

  it("reads IGS's own exports", () => {
    expect(personFromCodeFileName('teacher-codes-stops-circle.csv')).toBe('teacher')
  })

  it('takes names already stripped of .csv, as Core passes them', () => {
    expect(personFromCodeFileName('teacher-codes')).toBe('teacher')
  })

  it('ignores the number a browser adds to a repeat download', () => {
    expect(personFromCodeFileName('teacher-codes (1).csv')).toBe('teacher')
    expect(personFromCodeFileName('teacher-codes-stops (2).csv')).toBe('teacher')
  })

  it('keeps spaces in a name', () => {
    expect(personFromCodeFileName('Mr Smith-codes.csv')).toBe('mr smith')
  })

  it('finds no person in other code files', () => {
    expect(personFromCodeFileName('codes.csv')).toBeUndefined()
    expect(personFromCodeFileName('lesson plan.csv')).toBeUndefined()
    expect(personFromCodeFileName('teachercodes.csv')).toBeUndefined()
    expect(personFromCodeFileName('-codes.csv')).toBeUndefined()
  })

  it('round-trips the export name', () => {
    expect(personFromCodeFileName(personCodeFileName('student 1', 'stops'))).toBe('student 1')
  })
})
