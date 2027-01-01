/** What the canvas shows while the import dialog is open. Decides whether
 *  imported files replace it or are added to it by default. */
export type ImportContext =
  | { kind: 'none' }
  | { kind: 'example'; label: string }
  | { kind: 'user'; hasFloorPlan: boolean; hasMovement: boolean }

export interface ImportRequest {
  files: File[]
  /** Clear everything currently loaded before loading these. */
  replace: boolean
  youtubeId?: string
}
