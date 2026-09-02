// Data source: Adzuna's official public job-search API.
//
// Adzuna aggregates a large number of French job sites, which makes it a useful
// second opinion on top of France Travail — but also the source most likely to
// return the same posting France Travail already has. Whether it earns its place
// is a question of measured uniqueness, not of volume; see url-reference.md.
//
// Credentials are read only from ADZUNA_APP_ID / ADZUNA_APP_KEY. They are query
// parameters in Adzuna's design, which is why they must never be logged: the
// full request URL contains the key.

export const BASE_URL = "https://api.adzuna.com/v1/api/jobs"
export const DEFAULT_COUNTRY = "fr"

export const ENV_APP_ID = "ADZUNA_APP_ID"
export const ENV_APP_KEY = "ADZUNA_APP_KEY"

export const UA = "Mozilla/5.0 (compatible; adzuna-cli/1.0)"

/** Adzuna caps results per page; anything larger is rejected by the API. */
export const MAX_RESULTS_PER_PAGE = 50

export function writeError(error: string, code: string): void {
  process.stderr.write(JSON.stringify({ error, code }) + "\n")
}

export class MissingCredentialsError extends Error {
  code = "MISSING_CREDENTIALS"
  constructor(missing: string[]) {
    super(
      `identifiants Adzuna absents : ${missing.join(" et ")} ` +
        `non défini${missing.length > 1 ? "s" : ""}. Créez un compte gratuit sur ` +
        `https://developer.adzuna.com/signup — l'app_id et l'app_key s'affichent ` +
        `dans le tableau de bord juste après l'inscription. Exportez ensuite ` +
        `${ENV_APP_ID} et ${ENV_APP_KEY}. ` +
        `Aucune requête non authentifiée n'est tentée.`,
    )
    this.name = "MissingCredentialsError"
  }
}

export interface Credentials {
  appId: string
  appKey: string
}

export function readCredentials(env: NodeJS.ProcessEnv = process.env): Credentials {
  const appId = (env[ENV_APP_ID] ?? "").trim()
  const appKey = (env[ENV_APP_KEY] ?? "").trim()
  const missing: string[] = []
  if (!appId) missing.push(ENV_APP_ID)
  if (!appKey) missing.push(ENV_APP_KEY)
  if (missing.length > 0) throw new MissingCredentialsError(missing)
  return { appId, appKey }
}

/**
 * Remove the credentials from a URL before it appears in an error message.
 *
 * Adzuna passes the key as a query parameter, so any error that echoes the
 * request URL would leak it into logs, terminal scrollback and this repo's
 * transcripts. Every message that mentions a URL goes through here.
 */
export function redact(url: string): string {
  return url
    .replace(/app_id=[^&]*/g, "app_id=<redacted>")
    .replace(/app_key=[^&]*/g, "app_key=<redacted>")
}

export const sleep = (ms: number): Promise<void> =>
  new Promise((r) => setTimeout(r, ms))

// ---------------------------------------------------------------------------
// Rate limiting
// ---------------------------------------------------------------------------
//
// The free tier is documented only as "hundreds of calls per day", with no
// published per-second rate. Unknown quota, same treatment as France Travail:
// one queue, strictly sequential, with a floor between calls.
const MIN_INTERVAL_MS = 400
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

export function parseRetryAfter(value: string | null, now = Date.now()): number | null {
  if (!value) return null
  const trimmed = value.trim()
  if (/^\d+$/.test(trimmed)) return parseInt(trimmed, 10) * 1000
  const at = Date.parse(trimmed)
  if (Number.isNaN(at)) return null
  return Math.max(0, at - now)
}

export async function apiFetch(url: string, opts: RetryOpts = {}): Promise<Response> {
  const maxRetries = opts.maxRetries ?? 5
  const maxDelay = opts.maxDelayMs ?? 8000
  const doFetch = opts.fetchImpl ?? (fetch as FetchLike)
  const doSleep = opts.sleepImpl ?? sleep
  let delay = opts.baseDelayMs ?? 500

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const response = await serialize(() =>
      doFetch(url, {
        headers: { Accept: "application/json", "User-Agent": UA },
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
      await doSleep(retryAfter ?? delay + Math.floor(Math.random() * 500))
      delay = Math.min(delay * 2, maxDelay)
      continue
    }
    return response
  }
  throw new Error("Request failed after max retries")
}

// ---------------------------------------------------------------------------
// Normalisation
// ---------------------------------------------------------------------------

export interface RawAdzunaJob {
  id?: string
  title?: string
  description?: string
  created?: string
  redirect_url?: string
  company?: { display_name?: string } | null
  location?: { display_name?: string; area?: string[] } | null
  category?: { label?: string; tag?: string } | null
  contract_type?: string
  contract_time?: string
  salary_min?: number
  salary_max?: number
  salary_is_predicted?: string | number | boolean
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
  contractTime: string | null
  salaire: string | null
  /** True when Adzuna *estimated* the salary rather than reading it. */
  salaryPredicted: boolean
  category: string | null
}

export interface JobDetail extends JobResult {
  description: string | null
}

const str = (v: unknown): string | null => {
  if (typeof v !== "string") return null
  const t = v.trim()
  return t.length > 0 ? t : null
}

/**
 * Format the salary range for display.
 *
 * **Adzuna predicts a salary when the posting does not state one**, flagged by
 * `salary_is_predicted`. A predicted figure is a model output, not something the
 * employer said, so it is labelled — feeding an estimate into a salary-floor
 * decision as if it were a stated range would filter real postings on invented
 * numbers.
 */
export function formatSalary(raw: RawAdzunaJob): string | null {
  const min = typeof raw.salary_min === "number" ? raw.salary_min : null
  const max = typeof raw.salary_max === "number" ? raw.salary_max : null
  if (min === null && max === null) return null
  const predicted = isPredicted(raw)
  const round = (n: number) => Math.round(n).toLocaleString("fr-FR")
  const body =
    min !== null && max !== null && min !== max
      ? `${round(min)} - ${round(max)} €`
      : `${round((min ?? max) as number)} €`
  return predicted ? `${body} (estimation Adzuna)` : body
}

export function isPredicted(raw: RawAdzunaJob): boolean {
  const v = raw.salary_is_predicted
  return v === "1" || v === 1 || v === true
}

export function normalizeJob(raw: RawAdzunaJob): JobDetail {
  const id = str(raw.id) ?? ""
  return {
    id,
    title: str(raw.title),
    company: str(raw.company?.display_name),
    location: str(raw.location?.display_name),
    date: str(raw.created),
    // redirect_url is Adzuna's tracked link to the original posting. It is
    // always present in practice; the fallback keeps the contract's promise
    // that url is never null.
    url: str(raw.redirect_url) ?? `https://www.adzuna.fr/details/${id}`,
    contractType: str(raw.contract_type),
    contractTime: str(raw.contract_time),
    salaire: formatSalary(raw),
    salaryPredicted: isPredicted(raw),
    category: str(raw.category?.label),
    description: str(raw.description),
  }
}

export function stripDetail(d: JobDetail): JobResult {
  const { description, ...rest } = d
  void description
  return rest
}

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------

function pad(s: string, n: number): string {
  const clean = s.replace(/\s+/g, " ")
  return clean.length > n ? clean.slice(0, n - 1) + "…" : clean.padEnd(n)
}

export function formatTable(results: JobResult[]): string {
  if (results.length === 0) return "Aucune offre trouvée.\n"
  const head = pad("INTITULÉ", 44) + pad("ENTREPRISE", 24) + pad("LIEU", 24) + "DATE"
  const lines = results.map(
    (r) =>
      pad(r.title ?? "—", 44) +
      pad(r.company ?? "—", 24) +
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
          `  Contrat  : ${r.contractType ?? "—"}${r.contractTime ? ` / ${r.contractTime}` : ""}`,
          `  Salaire  : ${r.salaire ?? "—"}`,
          `  Publiée  : ${r.date ? r.date.slice(0, 10) : "—"}`,
          `  URL      : ${r.url}`,
        ].join("\n"),
      )
      .join("\n\n") + "\n"
  )
}

export function formatDetailPlain(d: JobDetail): string {
  return (
    [
      `${d.title ?? "—"} — ${d.company ?? "—"}`,
      `Lieu     : ${d.location ?? "—"}`,
      `Contrat  : ${d.contractType ?? "—"}${d.contractTime ? ` / ${d.contractTime}` : ""}`,
      `Salaire  : ${d.salaire ?? "—"}`,
      `Catégorie: ${d.category ?? "—"}`,
      `Publiée  : ${d.date ? d.date.slice(0, 10) : "—"}`,
      `URL      : ${d.url}`,
      "",
      d.description ?? "(aucune description)",
    ].join("\n") + "\n"
  )
}
