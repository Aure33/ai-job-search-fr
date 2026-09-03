import {
  apiFetch, BASE_URL, DEFAULT_COUNTRY, formatPlain, formatTable,
  MAX_RESULTS_PER_PAGE, MissingCredentialsError, normalizeJob, readCredentials,
  redact, stripDetail, writeError, type JobResult, type RawAdzunaJob,
} from "../helpers.js"

export interface SearchOpts {
  query?: string
  location?: string
  distance?: number
  contract?: string
  jobage?: number
  page: number
  limit: number
  country: string
  format: "json" | "table" | "plain"
}

/** Build the request URL. Credentials are appended last, so redact() finds them. */
export function buildSearchUrl(opts: SearchOpts, creds: { appId: string; appKey: string }): string {
  const p = new URLSearchParams()
  p.set("app_id", creds.appId)
  p.set("app_key", creds.appKey)
  p.set("results_per_page", String(Math.min(opts.limit, MAX_RESULTS_PER_PAGE)))
  if (opts.query) p.set("what", opts.query)
  if (opts.location) p.set("where", opts.location)
  // distance is only meaningful with a `where`; sending it alone is ignored by
  // the API and misleading in a log.
  if (opts.location && opts.distance !== undefined) p.set("distance", String(opts.distance))
  if (opts.contract) {
    // Adzuna models contract type as two boolean flags rather than a value.
    const c = opts.contract.toLowerCase()
    if (c === "permanent" || c === "cdi") p.set("permanent", "1")
    if (c === "contract" || c === "cdd") p.set("contract", "1")
  }
  if (opts.jobage !== undefined) p.set("max_days_old", String(opts.jobage))
  p.set("sort_by", "date")
  return `${BASE_URL}/${encodeURIComponent(opts.country)}/search/${opts.page}?${p.toString()}`
}

export async function runSearch(opts: SearchOpts): Promise<number> {
  try {
    const creds = readCredentials()
    const url = buildSearchUrl(opts, creds)
    const response = await apiFetch(url)

    if (response.status === 401 || response.status === 403) {
      writeError(
        `Adzuna a refusé les identifiants (HTTP ${response.status}). Vérifiez ` +
          `ADZUNA_APP_ID et ADZUNA_APP_KEY sur https://developer.adzuna.com/`,
        "BAD_CREDENTIALS",
      )
      return 1
    }
    if (!response.ok) {
      const body = (await response.text()).slice(0, 300)
      writeError(
        `la recherche a échoué (HTTP ${response.status} ${response.statusText}) sur ` +
          `${redact(url)} : ${body}`,
        "SEARCH_FAILED",
      )
      return 1
    }

    const payload = (await response.json()) as { results?: RawAdzunaJob[]; count?: number }
    const results: JobResult[] = (payload.results ?? [])
      .filter((j) => j && typeof j === "object")
      .map((j) => stripDetail(normalizeJob(j)))

    if (opts.format === "table") { process.stdout.write(formatTable(results)); return 0 }
    if (opts.format === "plain") { process.stdout.write(formatPlain(results)); return 0 }

    process.stdout.write(
      JSON.stringify(
        {
          meta: {
            count: results.length,
            page: opts.page,
            total: typeof payload.count === "number" ? payload.count : results.length,
          },
          results,
        }, null, 2,
      ) + "\n",
    )
    return 0
  } catch (e) {
    if (e instanceof MissingCredentialsError) { writeError(e.message, e.code); return 1 }
    // redact() again: a thrown fetch error can embed the request URL.
    writeError(redact(e instanceof Error ? e.message : String(e)), "SEARCH_FAILED")
    return 1
  }
}
