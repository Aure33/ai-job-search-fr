// The company list this skill searches.
//
// **Shipped empty on purpose.** The value of this source is entirely in *which*
// companies are on the list — the mechanism is trivial, the curation is not.
// Choosing target employers is Aurélien's call, not the tool's.
//
// Configuration lives in `boards.json` next to this file (gitignored so a
// personal target list never reaches a public repo). If the file is absent or
// empty, `search` says so and exits 0 rather than pretending to have searched.

import { existsSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import type { BoardConfig, Platform } from "./helpers.js"

const HERE = dirname(fileURLToPath(import.meta.url))
export const BOARDS_PATH = join(HERE, "..", "boards.json")

const PLATFORMS: Platform[] = ["greenhouse", "lever"]

export class BoardsConfigError extends Error {
  code = "BAD_BOARDS_CONFIG"
}

/** Validate one entry. Returns the error message, or null when it is valid. */
export function validateBoard(entry: unknown, index: number): string | null {
  if (typeof entry !== "object" || entry === null) {
    return `entry ${index} is not an object`
  }
  const e = entry as Record<string, unknown>
  if (typeof e.platform !== "string" || !PLATFORMS.includes(e.platform as Platform)) {
    return `entry ${index}: platform must be one of ${PLATFORMS.join(", ")}, got ${JSON.stringify(e.platform)}`
  }
  if (typeof e.board !== "string" || e.board.trim() === "") {
    return `entry ${index}: "board" is required (the identifier in the careers-page URL)`
  }
  // The board id goes into a URL path; anything exotic is a configuration
  // mistake rather than something to encode and hope for.
  if (!/^[A-Za-z0-9._-]+$/.test(e.board)) {
    return `entry ${index}: board ${JSON.stringify(e.board)} contains characters that are not valid in a board identifier`
  }
  return null
}

export function parseBoards(text: string): BoardConfig[] {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch (e) {
    throw new BoardsConfigError(
      `boards.json is not valid JSON: ${e instanceof Error ? e.message : String(e)}`,
    )
  }
  const list = Array.isArray(data)
    ? data
    : Array.isArray((data as { boards?: unknown })?.boards)
      ? (data as { boards: unknown[] }).boards
      : null
  if (list === null) {
    throw new BoardsConfigError(
      'boards.json must be a JSON array, or an object with a "boards" array',
    )
  }
  const errors = list.map((e, i) => validateBoard(e, i)).filter(Boolean)
  if (errors.length > 0) {
    throw new BoardsConfigError(errors.join("; "))
  }
  return list as BoardConfig[]
}

export function loadBoards(path: string = BOARDS_PATH): BoardConfig[] {
  if (!existsSync(path)) return []
  const text = readFileSync(path, "utf8").trim()
  if (text === "") return []
  return parseBoards(text)
}
