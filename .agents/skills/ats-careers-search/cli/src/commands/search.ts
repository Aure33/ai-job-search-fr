import { loadBoards, BoardsConfigError } from "../boards.js"
import {
  apiFetch, formatPlain, formatTable, listUrl, matchesLocation, matchesQuery,
  normalizeGreenhouse, normalizeLever, stripDetail, withinJobage, writeError,
  type BoardConfig, type JobDetail, type JobResult,
} from "../helpers.js"

export interface SearchOpts {
  query?: string
  location?: string
  jobage?: number
  page: number
  limit: number
  format: "json" | "table" | "plain"
  boardsPath?: string
}

/** Fetch and normalise one board. Never throws: a dead board must not kill the run. */
export async function fetchBoard(
  cfg: BoardConfig,
): Promise<{ jobs: JobDetail[]; error: string | null }> {
  try {
    const response = await apiFetch(listUrl(cfg), cfg.platform)
    if (response.status === 404) {
      return { jobs: [], error: `board not found: ${cfg.platform}/${cfg.board}` }
    }
    if (!response.ok) {
      return { jobs: [], error: `${cfg.platform}/${cfg.board}: HTTP ${response.status}` }
    }
    const payload = await response.json()
    if (cfg.platform === "greenhouse") {
      const raw = (payload as { jobs?: unknown[] })?.jobs ?? []
      return { jobs: raw.map((j) => normalizeGreenhouse(j as never, cfg)), error: null }
    }
    const raw = Array.isArray(payload) ? payload : []
    return { jobs: raw.map((j) => normalizeLever(j as never, cfg)), error: null }
  } catch (e) {
    return { jobs: [], error: `${cfg.platform}/${cfg.board}: ${e instanceof Error ? e.message : String(e)}` }
  }
}

export async function runSearch(opts: SearchOpts): Promise<number> {
  let boards
  try {
    boards = loadBoards(opts.boardsPath)
  } catch (e) {
    if (e instanceof BoardsConfigError) { writeError(e.message, e.code); return 1 }
    writeError(e instanceof Error ? e.message : String(e), "SEARCH_FAILED")
    return 1
  }

  // An empty list is a configuration state, not a failure: say so plainly and
  // exit 0 rather than reporting "0 results" as if a search had happened.
  if (boards.length === 0) {
    if (opts.format === "json") {
      process.stdout.write(
        JSON.stringify(
          { meta: { count: 0, page: opts.page, total: 0, boards: 0, configured: false }, results: [] },
          null, 2,
        ) + "\n",
      )
    } else {
      process.stdout.write(
        "Aucune entreprise configurée.\n" +
        "Renseignez .agents/skills/ats-careers-search/cli/boards.json — voir le SKILL.md.\n",
      )
    }
    return 0
  }

  const all: JobDetail[] = []
  const errors: string[] = []
  // Sequential on purpose: the rate limiter is per platform, and a burst across
  // ten boards on the same platform would breach Lever's Crawl-delay: 1.
  for (const cfg of boards) {
    const { jobs, error } = await fetchBoard(cfg)
    if (error) errors.push(error)
    all.push(...jobs)
  }

  const filtered: JobResult[] = all
    .map(stripDetail)
    .filter((j) => matchesQuery(j, opts.query))
    .filter((j) => matchesLocation(j, opts.location))
    .filter((j) => withinJobage(j, opts.jobage))
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))

  const start = (opts.page - 1) * opts.limit
  const paged = filtered.slice(start, start + opts.limit)

  if (opts.format === "table") { process.stdout.write(formatTable(paged)); }
  else if (opts.format === "plain") { process.stdout.write(formatPlain(paged)); }
  else {
    process.stdout.write(
      JSON.stringify(
        {
          meta: {
            count: paged.length, page: opts.page, total: filtered.length,
            boards: boards.length, configured: true,
            ...(errors.length ? { errors } : {}),
          },
          results: paged,
        }, null, 2,
      ) + "\n",
    )
  }
  // Board errors go to stderr even on success: a silently skipped board looks
  // exactly like a company with no openings.
  for (const e of errors) writeError(e, "BOARD_UNAVAILABLE")
  return 0
}
