import { loadBoards } from "../boards.js"
import { fetchBoard } from "./search.js"
import { formatDetailPlain, writeError, type BoardConfig } from "../helpers.js"

export interface DetailOpts {
  id: string
  format: "json" | "plain"
  boardsPath?: string
}

/**
 * Parse `platform:board:id`, or a hosted posting URL.
 * Neither platform exposes a lookup by id alone, so the board must be known.
 */
export function parseRef(input: string): BoardConfig & { id: string } | null {
  const raw = input.trim()
  const parts = raw.split(":")
  if (parts.length === 3 && (parts[0] === "greenhouse" || parts[0] === "lever")) {
    return { platform: parts[0], board: parts[1], id: parts[2] }
  }
  let m = raw.match(/job-boards\.greenhouse\.io\/([^/]+)\/jobs\/(\d+)/)
    || raw.match(/boards\.greenhouse\.io\/([^/]+)\/jobs\/(\d+)/)
  if (m) return { platform: "greenhouse", board: m[1], id: m[2] }
  m = raw.match(/jobs\.lever\.co\/([^/]+)\/([0-9a-f-]{8,})/i)
  if (m) return { platform: "lever", board: m[1], id: m[2] }
  return null
}

export async function runDetail(opts: DetailOpts): Promise<number> {
  const ref = parseRef(opts.id)
  if (!ref) {
    writeError(
      `identifiant illisible : "${opts.id}". Attendu « plateforme:board:id » ` +
        `(ex. greenhouse:doctolib:7583949003) ou une URL d'annonce Greenhouse/Lever.`,
      "BAD_ID",
    )
    return 1
  }
  // A configured board wins: it carries the display name.
  let cfg: BoardConfig = ref
  try {
    const known = loadBoards(opts.boardsPath).find(
      (b) => b.platform === ref.platform && b.board === ref.board,
    )
    if (known) cfg = known
  } catch { /* an unreadable config must not block a direct lookup */ }

  const { jobs, error } = await fetchBoard(cfg)
  if (error) { writeError(error, "DETAIL_FAILED"); return 1 }
  const hit = jobs.find((j) => j.id === ref.id)
  if (!hit) {
    writeError(`aucune offre ${ref.id} sur ${ref.platform}/${ref.board}`, "NOT_FOUND")
    return 1
  }
  process.stdout.write(
    opts.format === "plain" ? formatDetailPlain(hit) : JSON.stringify(hit, null, 2) + "\n",
  )
  return 0
}
