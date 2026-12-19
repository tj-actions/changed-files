// The legacy ESLint resolver does not follow package subpath exports.
// eslint-disable-next-line import/no-unresolved
import {patchCoordinates} from '@mattbusel/throng-review/coordinates'

type Range = [number, number]
type Patch = {
  patch?: string
  additions: number
  deletions: number
  previous_filename?: string
}
export type FilePatches = Map<string, Patch>

function append(ranges: Range[], line: number): void {
  const last = ranges[ranges.length - 1]
  if (last && last[1] + 1 === line) last[1] = line
  else ranges.push([line, line])
}

// Keep the preview small relative to the runner's job output budget. A
// partial response must never be mistaken for proof a line didn't change.
export function changedLineRanges(
  files: string[],
  patches: FilePatches
): string {
  const entries: string[] = []
  let remaining = 32000
  let truncated = false
  for (const matched of files) {
    // Glob filtering normalizes to platform separators. The API always
    // returns repository-relative paths with forward slashes.
    const path =
      process.platform === 'win32' && !patches.has(matched)
        ? matched.split('\\').join('/')
        : matched
    const file = patches.get(path)
    const added: Range[] = []
    const removed: Range[] = []
    let additions = 0
    let deletions = 0
    if (file?.patch) {
      for (const row of patchCoordinates(file.patch)) {
        if (row.type === 'added') {
          append(added, row.newLine)
          additions++
        } else if (row.type === 'removed') {
          append(removed, row.oldLine)
          deletions++
        }
        if (added.length + removed.length >= 256) break
      }
    }
    const complete = Boolean(
      file?.patch &&
      additions === file.additions &&
      deletions === file.deletions
    )
    const entry = JSON.stringify({
      path,
      previousPath: file?.previous_filename,
      added,
      removed,
      complete
    })
    remaining -= entry.length + 1
    if (remaining < 0) {
      truncated = true
      break
    }
    entries.push(entry)
  }
  return `{"truncated":${truncated},"files":[${entries.join(',')}]}`
}
