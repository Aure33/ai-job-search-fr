// Data source: France Travail "Offres d'emploi v2" — the official, free, real-time
// public API (https://francetravail.io/data/api/offres-emploi). JSON in, JSON out,
// so there is no HTML parsing here: everything below is request shaping, the
// documented status-code quirks, and field normalisation.
//
// Verified against the official technical sheet v24.0 (last modified 2026-03-20),
// read via the portal's CMS API because the doc site itself is an Angular SPA.
// See ../../url-reference.md for the endpoint/parameter reference.

export const SEARCH_URL =
  "https://api.francetravail.io/partenaire/offresdemploi/v2/offres/search"
export const DETAIL_URL =
  "https://api.francetravail.io/partenaire/offresdemploi/v2/offres"
export const REFERENTIEL_URL =
  "https://api.francetravail.io/partenaire/offresdemploi/v2/referentiel"

/** Public candidate-facing permalink. Used as the deterministic `url` fallback. */
export const CANDIDATE_DETAIL_BASE =
  "https://candidat.francetravail.fr/offres/recherche/detail"

/**
 * A single request may return at most 150 offers (`Accept-Range: 150`), and the
 * API's own ceiling is index 3149. We stop far earlier on purpose: a scrape run
 * that reads 3000 offers is a crawl, not a job search.
 */
export const MAX_RANGE_SIZE = 150
export const MAX_WINDOW = 300

export const UA = "Mozilla/5.0 (compatible; francetravail-cli/1.0)"

export function writeError(error: string, code: string): void {
  process.stderr.write(JSON.stringify({ error, code }) + "\n")
}

/** Thrown when the API answers 401 so callers can refresh the token exactly once. */
export class UnauthorizedError extends Error {
  constructor(message = "Unauthorized") {
    super(message)
    this.name = "UnauthorizedError"
  }
}

export const sleep = (ms: number): Promise<void> =>
  new Promise((r) => setTimeout(r, ms))

// ---------------------------------------------------------------------------
// Rate limiting
// ---------------------------------------------------------------------------
//
// The quota observed on this repo owner's francetravail.io application is
// 10 calls/second. That is a per-application setting, not an API constant: the
// technical sheet only advertises `nombreAppelMax: 100`, with no unit at all.
// So every call is funnelled through one queue — requests run strictly one
// after another, never in parallel, with a floor on the gap between them.
// The 250 ms floor is 4 calls/s, under half the observed allowance; the margin
// is deliberate, since an hourly or daily quota may exist that neither the docs
// nor the response headers expose.

const MIN_INTERVAL_MS = 250
let queue: Promise<unknown> = Promise.resolve()
let lastCallAt = 0

/**
 * Run `fn` after every previously queued call has finished, and never sooner
 * than MIN_INTERVAL_MS after the previous one started. Serialised on purpose:
 * "no parallel bursts" is the whole point, so callers must not race requests.
 */
export function serialize<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const wait = MIN_INTERVAL_MS - (Date.now() - lastCallAt)
    if (wait > 0) await sleep(wait)
    lastCallAt = Date.now()
    return fn()
  })
  // Keep the chain alive even when one call rejects, otherwise a single failure
  // would poison every later request.
  queue = run.then(
    () => undefined,
    () => undefined,
  )
  return run
}

/** Test seam: lets the backoff tests drive the retry loop without real network. */
export type FetchLike = (
  url: string,
  init?: RequestInit,
) => Promise<Response>

export interface RetryOpts {
  maxRetries?: number
  baseDelayMs?: number
  maxDelayMs?: number
  fetchImpl?: FetchLike
  /** Test seam: swap out the sleep so backoff tests do not wait in real time. */
  sleepImpl?: (ms: number) => Promise<void>
}

/**
 * Parse a `Retry-After` header. The RFC allows both delta-seconds and an
 * HTTP-date; we honour both, and ignore anything we cannot make sense of so a
 * malformed header degrades to plain exponential backoff instead of throwing.
 */
export function parseRetryAfter(value: string | null, now = Date.now()): number | null {
  if (!value) return null
  const trimmed = value.trim()
  if (/^\d+$/.test(trimmed)) return parseInt(trimmed, 10) * 1000
  const at = Date.parse(trimmed)
  if (Number.isNaN(at)) return null
  return Math.max(0, at - now)
}

/**
 * GET with exponential backoff + jitter on 429/5xx, honouring `Retry-After`
 * when the server sends one. Returns the raw Response so callers can read the
 * status (200 vs 206 vs 204) and the `Content-Range` header themselves.
 */
export async function apiFetch(
  url: string,
  token: string,
  opts: RetryOpts = {},
): Promise<Response> {
  const maxRetries = opts.maxRetries ?? 6
  const maxDelay = opts.maxDelayMs ?? 8000
  const doFetch = opts.fetchImpl ?? (fetch as FetchLike)
  const doSleep = opts.sleepImpl ?? sleep
  let delay = opts.baseDelayMs ?? 500

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const response = await serialize(() =>
      doFetch(url, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
          "User-Agent": UA,
        },
        signal: AbortSignal.timeout(20000),
      }),
    )

    if (response.status === 429 || response.status >= 500) {
      if (attempt === maxRetries) {
        throw new Error(
          `Request failed after ${maxRetries + 1} attempts: ${response.status} ${response.statusText}`,
        )
      }
      const retryAfter = parseRetryAfter(response.headers.get("Retry-After"))
      const jitter = Math.floor(Math.random() * 500)
      await doSleep(retryAfter ?? delay + jitter)
      delay = Math.min(delay * 2, maxDelay)
      continue
    }

    if (response.status === 401) throw new UnauthorizedError()
    return response
  }
  throw new Error("Request failed after max retries")
}

// ---------------------------------------------------------------------------
// Authenticated request with exactly one token refresh
// ---------------------------------------------------------------------------

export interface AuthedGetDeps {
  /** Returns a bearer token, from cache when valid. */
  getToken: () => Promise<string>
  /** Drops the cached token so the next getToken() re-authenticates. */
  invalidate: () => void
  retry?: RetryOpts
}

/**
 * GET an authenticated endpoint, refreshing the token **at most once** on a 401.
 *
 * A cached token can expire mid-run or be revoked, so one refresh is worth it.
 * A second 401 is fatal on purpose: the server is rejecting a freshly minted
 * credential, so retrying again would loop against a wall while burning quota.
 * apiFetch never retries a 401 itself, so this function is the only place that
 * can re-authenticate — exactly once, by construction.
 */
export async function authedGet(url: string, deps: AuthedGetDeps): Promise<Response> {
  const token = await deps.getToken()
  try {
    return await apiFetch(url, token, deps.retry)
  } catch (e) {
    if (!(e instanceof UnauthorizedError)) throw e
    deps.invalidate()
    const fresh = await deps.getToken()
    try {
      return await apiFetch(url, fresh, deps.retry)
    } catch (e2) {
      if (e2 instanceof UnauthorizedError) {
        throw new Error(
          "authentification refusée (HTTP 401) même après renouvellement du jeton. " +
            "Vérifiez que l'API « Offres d'emploi v2 » est bien associée à votre " +
            "application sur francetravail.io et que la clé secrète est à jour.",
        )
      }
      throw e2
    }
  }
}

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

/**
 * The API wants ISO-8601 as `YYYY-MM-DDTHH:MM:SSZ`. `toISOString()` emits
 * milliseconds (`...T10:00:00.000Z`), which the API rejects, so they are cut.
 */
export function isoStamp(d: Date): string {
  return d.toISOString().replace(/\.\d{3}Z$/, "Z")
}

/**
 * Convert `--jobage <days>` into the `minCreationDate`/`maxCreationDate` pair.
 * The API requires both or neither. This is the *only* freshness path: the
 * discrete `publieeDepuis` parameter (1/3/7/14/31) would need rounding plus a
 * client-side re-filter, i.e. a second code path for no gain — see
 * url-reference.md.
 */
export function jobageWindow(days: number, now = new Date()): { min: string; max: string } {
  const min = new Date(now.getTime() - days * 86400_000)
  return { min: isoStamp(min), max: isoStamp(now) }
}

// ---------------------------------------------------------------------------
// Pagination
// ---------------------------------------------------------------------------

export interface RangeSpec {
  debut: number
  fin: number
  header: string
}

/**
 * Build the `range=debut-fin` parameter for a 1-indexed page and a page size.
 * Returns null when the requested page starts past MAX_WINDOW — the caller
 * turns that into a CLI error rather than silently returning an empty page.
 */
export function buildRange(page: number, limit: number): RangeSpec | null {
  const size = Math.min(limit, MAX_RANGE_SIZE)
  const debut = (page - 1) * size
  if (debut >= MAX_WINDOW) return null
  const fin = Math.min(debut + size - 1, MAX_WINDOW - 1)
  return { debut, fin, header: `${debut}-${fin}` }
}

/**
 * Read the real total out of `Content-Range: offres p-d/t`. Returns null when
 * the header is absent (a plain 200 that fitted in one page) or unparseable.
 */
export function parseContentRange(value: string | null): { first: number; last: number; total: number } | null {
  if (!value) return null
  const m = value.match(/(\d+)\s*-\s*(\d+)\s*\/\s*(\d+)/)
  if (!m) return null
  return { first: parseInt(m[1], 10), last: parseInt(m[2], 10), total: parseInt(m[3], 10) }
}

// ---------------------------------------------------------------------------
// Normalisation
// ---------------------------------------------------------------------------

/** The raw shape the API returns. Every field is optional except `id`. */
export interface RawOffer {
  id?: string
  intitule?: string
  description?: string
  dateCreation?: string
  dateActualisation?: string
  lieuTravail?: { libelle?: string; commune?: string; codePostal?: string; codepostal?: string } | null
  entreprise?: { nom?: string; description?: string; url?: string } | null
  typeContrat?: string
  typeContratLibelle?: string
  natureContrat?: string
  origineOffre?: {
    origine?: string
    urlOrigine?: string
    partenaires?: Array<{ nom?: string; url?: string; logo?: string }> | null
  } | null
  experienceExige?: string
  experienceLibelle?: string
  salaire?: { libelle?: string; commentaire?: string; complement1?: string; complement2?: string } | null
  dureeTravailLibelle?: string
  dureeTravailLibelleConverti?: string
  alternance?: boolean
  romeCode?: string
  romeLibelle?: string
  appellationlibelle?: string
  appellationLibelle?: string
  secteurActiviteLibelle?: string
  qualificationLibelle?: string
  nombrePostes?: number
  accessibleTH?: boolean
  langues?: Array<{ libelle?: string; exigence?: string }> | null
  competences?: Array<{ libelle?: string; exigence?: string }> | null
  contact?: { nom?: string; courriel?: string; urlPostulation?: string; urlRecruteur?: string } | null
  [k: string]: unknown
}

/** The normalised search result. Every key is always present; missing = null. */
export interface JobResult {
  id: string
  title: string | null
  company: string | null
  location: string | null
  date: string | null
  url: string
  partnerName: string | null
  partnerUrl: string | null
  contractType: string | null
  experienceExige: string | null
  experienceLibelle: string | null
  tempsPlein: boolean | null
  salaire: string | null
  alternance: boolean | null
  romeCode: string | null
  romeLibelle: string | null
}

export interface JobDetail extends JobResult {
  description: string | null
  dateActualisation: string | null
  dureeTravailLibelle: string | null
  secteurActiviteLibelle: string | null
  qualificationLibelle: string | null
  nombrePostes: number | null
  accessibleTH: boolean | null
  langues: Array<{ libelle: string | null; exigence: string | null }> | null
  competences: Array<{ libelle: string | null; exigence: string | null }> | null
  applyUrl: string | null
  companyDescription: string | null
  companyUrl: string | null
}

const str = (v: unknown): string | null => {
  if (typeof v !== "string") return null
  const t = v.trim()
  return t.length > 0 ? t : null
}

const bool = (v: unknown): boolean | null => (typeof v === "boolean" ? v : null)

/**
 * Build the posting URL. **Never null.**
 *
 * Measured against live data (100 offers sampled in Gironde, 2026-09-02):
 * `origineOffre.urlOrigine` was present on every single one, native and partner
 * alike, and in every case it was the France Travail permalink rather than an
 * external link. The fallback below is therefore defensive rather than routinely
 * exercised — but it stays, because `/apply` and `/rank` both fetch this field
 * and a single null would break the chain downstream.
 *
 * Note the domain: the API docs still spell the permalink with the retired
 * `candidat.pole-emploi.fr` host, which 308-redirects to
 * `candidat.francetravail.fr`. We emit the post-redirect host directly.
 */
export function offerUrl(offer: RawOffer): string {
  return str(offer.origineOffre?.urlOrigine) ?? `${CANDIDATE_DETAIL_BASE}/${offer.id ?? ""}`
}

/**
 * The employer's or job board's **own** posting URL, for offers relayed by a
 * partner (`origineOffre.origine === "2"`).
 *
 * This matters because `url` above is always the France Travail permalink, and
 * `/apply` explicitly prefers the employer's own posting over an aggregator
 * listing — aggregators routinely drop the requisition id and the seniority
 * level. Present on every partner offer sampled (50/50), absent on native
 * France Travail offers (0/50), so `null` is the normal case, not a defect.
 */
export function partnerUrl(offer: RawOffer): string | null {
  return str(offer.origineOffre?.partenaires?.[0]?.url)
}

/** Name of the relaying partner (METEOJOB, LECLERC, TALENTPLUG, ...). */
export function partnerName(offer: RawOffer): string | null {
  return str(offer.origineOffre?.partenaires?.[0]?.nom)
}

/** "Temps plein" / "Temps partiel" is a label, not a boolean, in the API. */
export function tempsPlein(offer: RawOffer): boolean | null {
  const label = str(offer.dureeTravailLibelleConverti)
  if (!label) return null
  const l = label.toLowerCase()
  if (l.includes("temps plein")) return true
  if (l.includes("temps partiel")) return false
  return null
}

export function normalizeOffer(offer: RawOffer): JobResult {
  return {
    id: str(offer.id) ?? "",
    title: str(offer.intitule),
    company: str(offer.entreprise?.nom),
    location: str(offer.lieuTravail?.libelle),
    date: str(offer.dateCreation),
    url: offerUrl(offer),
    partnerName: partnerName(offer),
    partnerUrl: partnerUrl(offer),
    contractType: str(offer.typeContratLibelle) ?? str(offer.typeContrat),
    experienceExige: str(offer.experienceExige),
    experienceLibelle: str(offer.experienceLibelle),
    tempsPlein: tempsPlein(offer),
    salaire: str(offer.salaire?.libelle),
    alternance: bool(offer.alternance),
    romeCode: str(offer.romeCode),
    romeLibelle: str(offer.romeLibelle),
  }
}

const mapList = (
  v: Array<{ libelle?: string; exigence?: string }> | null | undefined,
): Array<{ libelle: string | null; exigence: string | null }> | null =>
  Array.isArray(v) && v.length > 0
    ? v.map((x) => ({ libelle: str(x?.libelle), exigence: str(x?.exigence) }))
    : null

export function normalizeDetail(offer: RawOffer): JobDetail {
  return {
    ...normalizeOffer(offer),
    description: str(offer.description),
    dateActualisation: str(offer.dateActualisation),
    dureeTravailLibelle: str(offer.dureeTravailLibelle),
    secteurActiviteLibelle: str(offer.secteurActiviteLibelle),
    qualificationLibelle: str(offer.qualificationLibelle),
    nombrePostes: typeof offer.nombrePostes === "number" ? offer.nombrePostes : null,
    accessibleTH: bool(offer.accessibleTH),
    langues: mapList(offer.langues),
    competences: mapList(offer.competences),
    applyUrl: str(offer.contact?.urlPostulation) ?? str(offer.contact?.urlRecruteur),
    companyDescription: str(offer.entreprise?.description),
    companyUrl: str(offer.entreprise?.url),
  }
}

/**
 * Accept either a bare offer id (`196MVXR`) or any France Travail URL that
 * carries one, so `detail` can be fed straight from a search result's `url`.
 * Offer ids are 7 characters in the documented format `NNNXXXX`.
 */
export function extractOfferId(input: string): string | null {
  const raw = input.trim()
  if (/^[0-9A-Z]{6,8}$/i.test(raw)) return raw.toUpperCase()
  const m = raw.match(/\/detail\/([0-9A-Z]{6,8})/i) || raw.match(/[?&]offre=([0-9A-Z]{6,8})/i)
  return m ? m[1].toUpperCase() : null
}

// ---------------------------------------------------------------------------
// Output formatting
// ---------------------------------------------------------------------------

function pad(s: string, n: number): string {
  const clean = s.replace(/\s+/g, " ")
  return clean.length > n ? clean.slice(0, n - 1) + "…" : clean.padEnd(n)
}

export function formatTable(results: JobResult[]): string {
  if (results.length === 0) return "Aucune offre trouvée.\n"
  const head =
    pad("ID", 9) + pad("INTITULÉ", 44) + pad("ENTREPRISE", 26) + pad("LIEU", 24) + "DATE"
  const lines = results.map(
    (r) =>
      pad(r.id, 9) +
      pad(r.title ?? "—", 44) +
      pad(r.company ?? "—", 26) +
      pad(r.location ?? "—", 24) +
      (r.date ? r.date.slice(0, 10) : "—"),
  )
  return [head, "-".repeat(head.length), ...lines].join("\n") + "\n"
}

export function formatPlain(results: JobResult[]): string {
  if (results.length === 0) return "Aucune offre trouvée.\n"
  return (
    results
      .map((r) =>
        [
          `${r.title ?? "—"} — ${r.company ?? "—"}`,
          `  Lieu     : ${r.location ?? "—"}`,
          `  Contrat  : ${r.contractType ?? "—"}`,
          `  Publiée  : ${r.date ? r.date.slice(0, 10) : "—"}`,
          `  Salaire  : ${r.salaire ?? "—"}`,
          `  URL      : ${r.url}`,
          ...(r.partnerUrl ? [`  Source   : ${r.partnerName ?? "partenaire"} — ${r.partnerUrl}`] : []),
        ].join("\n"),
      )
      .join("\n\n") + "\n"
  )
}

export function formatDetailPlain(d: JobDetail): string {
  const lines = [
    `${d.title ?? "—"} — ${d.company ?? "—"}`,
    `Lieu        : ${d.location ?? "—"}`,
    `Contrat     : ${d.contractType ?? "—"}`,
    `Temps plein : ${d.tempsPlein === null ? "—" : d.tempsPlein ? "oui" : "non"}`,
    `Alternance  : ${d.alternance === null ? "—" : d.alternance ? "oui" : "non"}`,
    `Expérience  : ${d.experienceLibelle ?? "—"}${d.experienceExige ? ` (${d.experienceExige})` : ""}`,
    `Salaire     : ${d.salaire ?? "—"}`,
    `Publiée     : ${d.date ? d.date.slice(0, 10) : "—"}`,
    `ROME        : ${d.romeCode ?? "—"} ${d.romeLibelle ?? ""}`.trimEnd(),
    `URL         : ${d.url}`,
  ]
  if (d.partnerUrl) {
    lines.push(`Source      : ${d.partnerName ?? "partenaire"} — ${d.partnerUrl}`)
  }
  if (d.langues && d.langues.length > 0) {
    lines.push(
      `Langues     : ${d.langues.map((l) => `${l.libelle ?? "—"}${l.exigence ? ` (${l.exigence})` : ""}`).join(", ")}`,
    )
  }
  lines.push("", d.description ?? "(aucune description)")
  return lines.join("\n") + "\n"
}
