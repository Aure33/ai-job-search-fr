// Data source: the APEC's own search backend, the JSON endpoint the apec.fr
// search page calls. JSON in, JSON out — no HTML parsing anywhere below.
//
// Legal basis, checked 2026-09-03:
//   - https://www.apec.fr/robots.txt — `User-agent: *` and ZERO `Disallow`
//     lines. The file lists sitemaps only, including
//     sitemap_offres_search_engine.xml.gz, i.e. the offers are meant to be
//     crawled.
//   - https://corporate.apec.fr/home/informations-legales-et-conditio.html —
//     "Informations légales et conditions générales d'utilisation du site".
//     No clause on automated access, robots, crawling, extraction, database
//     producer rights, or strictly-personal use. The one restriction is on
//     "représentation, reproduction ou diffusion" of the site without prior
//     authorisation — a REPUBLICATION clause, not a consultation one.
//
// Hence the regime this client runs under, identical to linkedin-search:
// personal use, low volume, no redistribution of posting content.

export const SEARCH_URL = "https://www.apec.fr/cms/webservices/rechercheOffre"

/** Public offer page. Server-rendered? No — see DETAIL_IS_UNAVAILABLE below. */
export const OFFER_PAGE_BASE =
  "https://www.apec.fr/candidat/recherche-emploi.html/emploi/detail-offre"

/**
 * There is deliberately no `detail` command.
 *
 * `GET /cms/webservices/offre/<id>` answers **401**: the full posting text is
 * behind an APEC account. The public offer page is an Angular shell (12 KB, no
 * JSON-LD, no body text) so it cannot be read either. This repo does not work
 * around authentication walls, so the description stays truncated and the user
 * opens the URL themselves. Verified 2026-09-03.
 */
export const DETAIL_IS_UNAVAILABLE =
  "l'APEC n'expose pas le détail d'une offre sans compte : " +
  "GET /cms/webservices/offre/<id> répond 401 et la page publique est une coquille " +
  "Angular sans texte. La recherche renvoie un extrait de description " +
  "(`descriptionExcerpt`, tronqué par l'APEC elle-même) et l'URL publique — " +
  "ouvre-la pour lire l'annonce complète. Contourner l'authentification est exclu."

/**
 * Volume ceilings, deliberately tighter than francetravail-search.
 *
 * France Travail is an official API used with credentials the repo owner owns,
 * under a published reuse licence. This is an undocumented internal endpoint on
 * a site that merely does not forbid us. Same reasoning as the LinkedIn client:
 * when permission is inferred rather than granted, keep the footprint small.
 */
export const MAX_RANGE_SIZE = 100
export const MAX_WINDOW = 200

/** One second between calls. France Travail runs at 250 ms; see above. */
export const MIN_INTERVAL_MS = 1000

export const UA = "Mozilla/5.0 (compatible; apec-cli/1.0)"

export function writeError(error: string, code: string): void {
  process.stderr.write(JSON.stringify({ error, code }) + "\n")
}

export const sleep = (ms: number): Promise<void> =>
  new Promise((r) => setTimeout(r, ms))

// ---------------------------------------------------------------------------
// Contract types
// ---------------------------------------------------------------------------

/**
 * Contract codes, and why this is an ALLOWLIST rather than a pass-through.
 *
 * Measured 2026-09-03 on `motsCles=développeur, lieux=["33"]`:
 *   - no filter          -> totalCount 102
 *   - typesContrat 101888 -> 100, every result with contractDuration 0   => CDI
 *   - typesContrat 101887 ->   2, durations of 7 and 12 months           => CDD
 *   - typesContrat 999999 -> **102** — an unknown code is IGNORED
 *
 * That last line is the reason for the allowlist. A bad code does not error: it
 * silently returns the unfiltered result set, so `--contract cdi` typo'd into a
 * junk value would hand back CDDs and interim while looking like it worked.
 * Only codes verified above are ever sent.
 *
 * The labels are inferred from contractDuration, not read from a published
 * referential — the APEC does not expose one without an account. The inference
 * is strong (100/100 vs 2/2) but it is an inference, and it is recorded as such.
 */
export const CONTRACT_CODES: Record<string, number> = {
  cdi: 101888,
  cdd: 101887,
}

export function contractLabel(code: number | null | undefined): string | null {
  if (code === CONTRACT_CODES.cdi) return "CDI"
  if (code === CONTRACT_CODES.cdd) return "CDD"
  return null
}

// ---------------------------------------------------------------------------
// Rate limiting — one serialized queue, no parallel bursts
// ---------------------------------------------------------------------------

let queue: Promise<unknown> = Promise.resolve()
let lastCallAt = 0

export function serialize<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const wait = MIN_INTERVAL_MS - (Date.now() - lastCallAt)
    if (wait > 0) await sleep(wait)
    lastCallAt = Date.now()
    return fn()
  })
  queue = run.then(
    () => undefined,
    () => undefined,
  )
  return run
}

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>

export interface RetryOpts {
  maxRetries?: number
  baseDelayMs?: number
  maxDelayMs?: number
  fetchImpl?: FetchLike
  sleepImpl?: (ms: number) => Promise<void>
}

/** RFC-compliant `Retry-After`: delta-seconds or HTTP-date, both honoured. */
export function parseRetryAfter(value: string | null, now = Date.now()): number | null {
  if (!value) return null
  const trimmed = value.trim()
  if (/^\d+$/.test(trimmed)) return parseInt(trimmed, 10) * 1000
  const at = Date.parse(trimmed)
  if (Number.isNaN(at)) return null
  return Math.max(0, at - now)
}

/** POST with exponential backoff + jitter on 429/5xx, honouring `Retry-After`. */
export async function apiPost(
  url: string,
  body: unknown,
  opts: RetryOpts = {},
): Promise<Response> {
  const maxRetries = opts.maxRetries ?? 5
  const maxDelay = opts.maxDelayMs ?? 8000
  const doFetch = opts.fetchImpl ?? (fetch as FetchLike)
  const doSleep = opts.sleepImpl ?? sleep
  let delay = opts.baseDelayMs ?? 1000

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const response = await serialize(() =>
      doFetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "User-Agent": UA,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(20000),
      }),
    )

    if (response.status === 429 || response.status >= 500) {
      if (attempt === maxRetries) {
        throw new Error(
          `échec après ${maxRetries + 1} tentatives : ${response.status} ${response.statusText}`,
        )
      }
      const retryAfter = parseRetryAfter(response.headers.get("Retry-After"))
      const jitter = Math.floor(Math.random() * 500)
      await doSleep(retryAfter ?? delay + jitter)
      delay = Math.min(delay * 2, maxDelay)
      continue
    }
    return response
  }
  throw new Error("échec après le nombre maximum de tentatives")
}

// ---------------------------------------------------------------------------
// Salary — the reason this source exists
// ---------------------------------------------------------------------------

/**
 * Parse `salaireTexte` into euros.
 *
 * This field is why the APEC is worth having: it is present **in the search
 * results**, so a salary floor can be applied before opening a single posting.
 * France Travail leaves salary empty on most offers, and Adzuna fills the gap
 * with a MODEL ESTIMATE served in the same field as a real one.
 *
 * The APEC value is the employer's own declaration, never an estimate — which
 * is why `salaryEstimated` is hardcoded `false` on every result rather than
 * omitted. A consumer must be able to tell "no estimate involved" from
 * "estimate flag missing", and a silently absent flag reads as the former.
 *
 * Formats seen live: "31 - 41 k€ brut annuel", "42 - 70 k€ brut annuel",
 * "45 k€ brut annuel", "A négocier". Thin spaces (U+202F) and non-breaking
 * spaces (U+00A0) appear inside numbers and must not break the parse.
 */
export interface SalaryRange {
  min: number | null
  max: number | null
}

export function parseSalary(text: string | null | undefined): SalaryRange {
  if (typeof text !== "string") return { min: null, max: null }
  const clean = text.replace(/[   ]/g, " ")
  if (!/k\s*€/i.test(clean)) return { min: null, max: null }

  const nums = clean
    .match(/\d+(?:[.,]\d+)?/g)
    ?.map((n) => Math.round(parseFloat(n.replace(",", ".")) * 1000))
  if (!nums || nums.length === 0) return { min: null, max: null }
  if (nums.length >= 2) {
    return { min: Math.min(nums[0], nums[1]), max: Math.max(nums[0], nums[1]) }
  }

  // A single figure is a BOUND, not a point, and which bound matters. Reading
  // "A partir de 33 k€" as max = 33000 would let a salary floor of 33 000 €
  // reject an offer that is open-ended upwards - the filter would discard the
  // very postings it exists to find. Seen live on apec.fr.
  //   `\b` does not anchor against an accented letter in JavaScript regexes
  //   without the /u flag, so "À partir de" silently failed to match while
  //   "A partir de" matched - the two spellings behaved differently. Matched on
  //   plain substrings instead, which cannot drift that way.
  const lower = clean.toLowerCase()
  if (/(a|à) partir de|minimum|au moins/.test(lower)) {
    return { min: nums[0], max: null }
  }
  if (/jusqu'?(a|à)|maximum/.test(lower)) {
    return { min: null, max: nums[0] }
  }
  return { min: nums[0], max: nums[0] }
}

// ---------------------------------------------------------------------------
// Normalisation
// ---------------------------------------------------------------------------

export interface RawOffer {
  id?: number
  numeroOffre?: string
  intitule?: string
  nomCommercial?: string
  lieuTexte?: string
  salaireTexte?: string
  texteOffre?: string
  datePublication?: string
  dateValidation?: string
  typeContrat?: number
  contractDuration?: number
  offreConfidentielle?: boolean
  latitude?: string
  longitude?: string
  [k: string]: unknown
}

export interface JobResult {
  id: string
  title: string | null
  company: string | null
  location: string | null
  date: string | null
  url: string
  contractType: string | null
  contractDurationMonths: number | null
  salary: string | null
  salaryMin: number | null
  salaryMax: number | null
  /** Always false here: the APEC publishes the employer's own figure. */
  salaryEstimated: boolean
  descriptionExcerpt: string | null
  /** Always true: the APEC truncates `texteOffre` itself. */
  descriptionTruncated: boolean
  confidential: boolean | null
}

const str = (v: unknown): string | null => {
  if (typeof v !== "string") return null
  const t = v.trim()
  return t.length > 0 ? t : null
}

/**
 * Build the posting URL. **Never null**, same rule as francetravail-search:
 * `/apply` and `/rank` both read this field and a single null breaks the chain.
 */
export function offerUrl(offer: RawOffer): string {
  const ref = str(offer.numeroOffre) ?? (typeof offer.id === "number" ? String(offer.id) : "")
  return `${OFFER_PAGE_BASE}/${ref}`
}

export function normalizeOffer(offer: RawOffer): JobResult {
  const salary = str(offer.salaireTexte)
  const { min, max } = parseSalary(salary)
  const duration = typeof offer.contractDuration === "number" ? offer.contractDuration : null
  return {
    id: str(offer.numeroOffre) ?? (typeof offer.id === "number" ? String(offer.id) : ""),
    title: str(offer.intitule),
    company: str(offer.nomCommercial),
    location: str(offer.lieuTexte),
    date: str(offer.datePublication) ?? str(offer.dateValidation),
    url: offerUrl(offer),
    contractType: contractLabel(offer.typeContrat),
    // 0 means "no term", i.e. a CDI - reporting it as a 0-month contract would
    // be actively misleading.
    contractDurationMonths: duration && duration > 0 ? duration : null,
    salary,
    salaryMin: min,
    salaryMax: max,
    salaryEstimated: false,
    descriptionExcerpt: str(offer.texteOffre),
    descriptionTruncated: true,
    confidential: typeof offer.offreConfidentielle === "boolean" ? offer.offreConfidentielle : null,
  }
}

// ---------------------------------------------------------------------------
// Output formatting
// ---------------------------------------------------------------------------

/** Truncate to n-1 and always leave one trailing space, so a full-width cell
 *  cannot run into the next column. */
function pad(s: string, n: number): string {
  const clean = s.replace(/\s+/g, " ")
  const cut = clean.length > n - 1 ? clean.slice(0, n - 2) + "…" : clean
  return cut.padEnd(n)
}

export function formatTable(results: JobResult[]): string {
  if (results.length === 0) return "Aucune offre trouvée.\n"
  const head =
    pad("RÉF", 12) + pad("INTITULÉ", 40) + pad("ENTREPRISE", 24) + pad("SALAIRE", 22) + "DATE"
  const lines = results.map(
    (r) =>
      pad(r.id, 12) +
      pad(r.title ?? "—", 40) +
      pad(r.company ?? "—", 24) +
      pad(r.salary ?? "—", 22) +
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
          `  Contrat  : ${r.contractType ?? "—"}${r.contractDurationMonths ? ` (${r.contractDurationMonths} mois)` : ""}`,
          `  Salaire  : ${r.salary ?? "—"}`,
          `  Publiée  : ${r.date ? r.date.slice(0, 10) : "—"}`,
          `  URL      : ${r.url}`,
          `  Extrait  : ${(r.descriptionExcerpt ?? "—").replace(/\s+/g, " ").slice(0, 160)}…`,
        ].join("\n"),
      )
      .join("\n\n") + "\n"
  )
}
