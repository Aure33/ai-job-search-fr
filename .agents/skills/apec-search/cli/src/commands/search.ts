import {
  SEARCH_URL, MAX_RANGE_SIZE, MAX_WINDOW, CONTRACT_CODES,
  apiPost, normalizeOffer, formatTable, formatPlain, writeError,
  type JobResult, type RawOffer, type RetryOpts,
} from "../helpers.js"

export interface SearchOpts {
  query?: string
  departement?: string
  contract?: string
  minSalary?: number
  page: number
  limit: number
  sort: "date" | "pertinence"
  format: "json" | "table" | "plain"
  retry?: RetryOpts
}

interface SearchResponse {
  resultats?: RawOffer[] | null
  totalCount?: number
}

/** Body shape the apec.fr search page itself posts. */
export function buildBody(opts: SearchOpts): Record<string, unknown> {
  const size = Math.min(opts.limit, MAX_RANGE_SIZE)
  const startIndex = (opts.page - 1) * size
  const typesContrat = opts.contract
    ? opts.contract
        .split(",")
        .map((c) => CONTRACT_CODES[c.trim().toLowerCase()])
        .filter((c): c is number => typeof c === "number")
    : []
  return {
    motsCles: opts.query ?? "",
    lieux: opts.departement ? [opts.departement] : [],
    typesContrat,
    typeClient: "CADRE",
    sorts: [
      opts.sort === "date"
        ? { type: "DATE", direction: "DESCENDING" }
        : { type: "SCORE", direction: "DESCENDING" },
    ],
    pagination: { range: size, startIndex },
    activeFiltre: true,
  }
}

/**
 * Apply the salary floor client-side.
 *
 * An offer whose salary the employer did not state is **kept**, not dropped: a
 * missing figure is not a low one, and silently discarding every "A négocier"
 * posting would hide a large slice of the market while looking like a filter
 * working correctly. Only an offer whose stated MAXIMUM is below the floor is
 * excluded — that is the only case where the posting itself rules the job out.
 */
export function applySalaryFloor(results: JobResult[], floor: number | undefined): JobResult[] {
  if (floor === undefined) return results
  return results.filter((r) => r.salaryMax === null || r.salaryMax >= floor)
}

export async function runSearch(opts: SearchOpts): Promise<number> {
  const size = Math.min(opts.limit, MAX_RANGE_SIZE)
  if ((opts.page - 1) * size >= MAX_WINDOW) {
    writeError(
      `pagination au-delà de ${MAX_WINDOW} offres : ce client est volontairement plafonné ` +
        `(usage personnel, faible volume). Affine la recherche plutôt que de paginer.`,
      "RANGE_TOO_FAR",
    )
    return 1
  }

  let response: Response
  try {
    response = await apiPost(SEARCH_URL, buildBody(opts), opts.retry)
  } catch (e) {
    writeError(e instanceof Error ? e.message : String(e), "NETWORK_ERROR")
    return 1
  }

  if (!response.ok) {
    writeError(
      `l'APEC a répondu ${response.status} ${response.statusText}`,
      "HTTP_ERROR",
    )
    return 1
  }

  let payload: SearchResponse
  try {
    payload = (await response.json()) as SearchResponse
  } catch {
    writeError("réponse illisible : l'APEC n'a pas renvoyé du JSON", "BAD_RESPONSE")
    return 1
  }

  const raw = Array.isArray(payload.resultats) ? payload.resultats : []
  const results = applySalaryFloor(raw.map(normalizeOffer), opts.minSalary)

  if (opts.format === "table") {
    process.stdout.write(formatTable(results))
  } else if (opts.format === "plain") {
    process.stdout.write(formatPlain(results))
  } else {
    process.stdout.write(
      JSON.stringify(
        {
          source: "apec",
          count: results.length,
          // The API's own total, BEFORE the client-side salary floor. Reporting
          // the post-filter count as the total would hide how much was cut.
          totalAvailable: typeof payload.totalCount === "number" ? payload.totalCount : null,
          filteredOutBySalary: raw.length - results.length,
          results,
        },
        null,
        2,
      ) + "\n",
    )
  }
  return 0
}
