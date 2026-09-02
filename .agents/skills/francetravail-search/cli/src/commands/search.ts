import { getToken, invalidateToken, readCredentials, MissingCredentialsError } from "../auth.js"
import {
  authedGet,
  buildRange,
  formatPlain,
  formatTable,
  jobageWindow,
  MAX_WINDOW,
  normalizeOffer,
  parseContentRange,
  SEARCH_URL,
  writeError,
  type JobResult,
  type RawOffer,
} from "../helpers.js"

export interface SearchOpts {
  query?: string
  /** INSEE commune code, e.g. 33063 for Bordeaux. */
  location?: string
  departement?: string
  distance?: number
  contract?: string
  /** Exposed but empty by default — see url-reference.md for why. */
  rome?: string
  jobage?: number
  page: number
  limit: number
  sort: number
  format: "json" | "table" | "plain"
}

/**
 * Build the querystring. Only filters the user actually asked for are sent:
 * an absent flag means "no filter", never a silent default, apart from `sort`
 * (recency) and `distance` (which the API otherwise defaults to 10 km).
 */
export function buildSearchParams(opts: SearchOpts, now = new Date()): URLSearchParams {
  const p = new URLSearchParams()
  if (opts.query) p.set("motsCles", opts.query)
  if (opts.location) p.set("commune", opts.location)
  if (opts.departement) p.set("departement", opts.departement)
  // Only meaningful alongside a commune; sending it with a departement filter
  // would be ignored by the API and misleading in the logs.
  if (opts.location && opts.distance !== undefined) p.set("distance", String(opts.distance))
  if (opts.contract) p.set("typeContrat", opts.contract)
  if (opts.rome) p.set("codeROME", opts.rome)
  if (opts.jobage !== undefined) {
    const { min, max } = jobageWindow(opts.jobage, now)
    // The API requires the pair; sending one alone is a 400.
    p.set("minCreationDate", min)
    p.set("maxCreationDate", max)
  }
  p.set("sort", String(opts.sort))
  const range = buildRange(opts.page, opts.limit)
  if (range) p.set("range", range.header)
  return p
}

export async function runSearch(opts: SearchOpts): Promise<number> {
  const range = buildRange(opts.page, opts.limit)
  if (!range) {
    writeError(
      `--page ${opts.page} avec --limit ${opts.limit} démarre au-delà de la fenêtre de ` +
        `${MAX_WINDOW} résultats retenue pour un scrape (l'API plafonne à 3150, mais lire ` +
        `autant d'offres relève du crawl). Affinez la requête plutôt que de paginer.`,
      "RANGE_TOO_LARGE",
    )
    return 1
  }

  try {
    // Fail fast and loudly when the environment is not configured, before any
    // network call: no unauthenticated fallback.
    readCredentials()

    const url = `${SEARCH_URL}?${buildSearchParams(opts).toString()}`

    const response = await authedGet(url, {
      getToken: () => getToken(),
      invalidate: () => invalidateToken(readCredentials().clientId),
    })

    // 204 means "no offer matched" — a legitimate empty result, not a failure.
    let results: JobResult[] = []
    let total: number | null = null

    if (response.status !== 204) {
      if (!response.ok && response.status !== 206) {
        const body = (await response.text()).slice(0, 300)
        writeError(
          `la recherche a échoué (HTTP ${response.status} ${response.statusText}) : ${body}`,
          "SEARCH_FAILED",
        )
        return 1
      }
      // 200 when the whole result set fits in one response, 206 when it does
      // not. Both are success; only the total differs in where it comes from.
      const payload = (await response.json()) as { resultats?: RawOffer[] } | RawOffer[]
      const raw = Array.isArray(payload) ? payload : (payload?.resultats ?? [])
      results = raw.filter((o) => o && typeof o === "object").map(normalizeOffer)
      total = parseContentRange(response.headers.get("Content-Range"))?.total ?? null
    }

    if (opts.format === "table") {
      process.stdout.write(formatTable(results))
      return 0
    }
    if (opts.format === "plain") {
      process.stdout.write(formatPlain(results))
      return 0
    }

    process.stdout.write(
      JSON.stringify(
        {
          meta: {
            count: results.length,
            page: opts.page,
            // Without a Content-Range header the response held everything.
            total: total ?? results.length,
          },
          results,
        },
        null,
        2,
      ) + "\n",
    )
    return 0
  } catch (e) {
    if (e instanceof MissingCredentialsError) {
      writeError(e.message, e.code)
      return 1
    }
    writeError(e instanceof Error ? e.message : String(e), "SEARCH_FAILED")
    return 1
  }
}
