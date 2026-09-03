// Data source: the **public job-board APIs of ATS platforms** — the endpoints a
// company's own careers page calls to render itself. No key, no scraping: these
// are documented board endpoints serving already-public listings.
//
// This is the least crowded channel in the whole toolchain. A posting appears on
// the employer's careers page before it reaches any aggregator, and far fewer
// candidates look there.
//
// Two platforms are supported, and the third that was evaluated is excluded on
// purpose — see url-reference.md.

export const UA = "Mozilla/5.0 (compatible; ats-careers-cli/1.0)"

export type Platform = "greenhouse" | "lever"

export interface BoardConfig {
  platform: Platform
  /** The board identifier in the platform's URL, e.g. "doctolib". */
  board: string
  /** Display name. Falls back to the board id. */
  name?: string
  notes?: string
}

export function writeError(error: string, code: string): void {
  process.stderr.write(JSON.stringify({ error, code }) + "\n")
}

export const sleep = (ms: number): Promise<void> =>
  new Promise((r) => setTimeout(r, ms))

// ---------------------------------------------------------------------------
// Rate limiting
// ---------------------------------------------------------------------------
//
// **Lever's robots.txt sets `Crawl-delay: 1`.** That is an explicit, published
// request for at most one request per second, and it is honoured here rather
// than treated as advisory — a per-platform floor, not one global number.
// Greenhouse publishes no crawl-delay; 300 ms is a self-imposed courtesy floor.
const MIN_INTERVAL_MS: Record<Platform, number> = {
  lever: 1000,
  greenhouse: 300,
}

let queue: Promise<unknown> = Promise.resolve()
const lastCallAt: Record<string, number> = {}

/** Run `fn` after everything already queued, spaced per platform. */
export function serialize<T>(platform: Platform, fn: () => Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const floor = MIN_INTERVAL_MS[platform]
    const wait = floor - (Date.now() - (lastCallAt[platform] ?? 0))
    if (wait > 0) await sleep(wait)
    lastCallAt[platform] = Date.now()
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

/** GET with exponential backoff + jitter on 429/5xx, honouring `Retry-After`. */
export async function apiFetch(
  url: string,
  platform: Platform,
  opts: RetryOpts = {},
): Promise<Response> {
  const maxRetries = opts.maxRetries ?? 5
  const maxDelay = opts.maxDelayMs ?? 8000
  const doFetch = opts.fetchImpl ?? (fetch as FetchLike)
  const doSleep = opts.sleepImpl ?? sleep
  let delay = opts.baseDelayMs ?? 500

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const response = await serialize(platform, () =>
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
// Endpoints
// ---------------------------------------------------------------------------

export function listUrl(cfg: BoardConfig): string {
  const board = encodeURIComponent(cfg.board)
  switch (cfg.platform) {
    case "greenhouse":
      // content=true returns the full HTML description in the same call, which
      // saves one request per posting for `detail`.
      return `https://boards-api.greenhouse.io/v1/boards/${board}/jobs?content=true`
    case "lever":
      return `https://api.lever.co/v0/postings/${board}?mode=json`
  }
}

// ---------------------------------------------------------------------------
// Normalisation
// ---------------------------------------------------------------------------

export interface JobResult {
  id: string
  title: string | null
  company: string | null
  location: string | null
  date: string | null
  url: string
  contractType: string | null
  team: string | null
  platform: Platform
  board: string
}

export interface JobDetail extends JobResult {
  description: string | null
  applyUrl: string | null
}

const str = (v: unknown): string | null => {
  if (typeof v !== "string") return null
  const t = v.trim()
  return t.length > 0 ? t : null
}

/**
 * Strip HTML to readable text.
 *
 * Greenhouse **double-escapes**: its `content` field arrives as `&lt;p&gt;` for
 * the tags *and* `&amp;amp;` for an ampersand inside the text. So entities are
 * decoded twice — once to recover the HTML, once more on the text that survives
 * tag stripping. A single pass leaves a visible `&amp;` in the description.
 */
function decodeEntities(text: string): string {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    // &amp; last: decoding it first would turn "&amp;lt;" into "<".
    .replace(/&amp;/g, "&")
}

export function htmlToText(html: string | null | undefined): string | null {
  if (!html) return null
  const withBreaks = decodeEntities(html)
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/(p|li|ul|ol|div|h\d)>/gi, "\n")
  const text = decodeEntities(
    withBreaks
      .replace(/<[^>]+>/g, " ")
      // Tag removal leaves a space where the opening tag was, which shows up as
      // an indent on every line once the block ends became newlines.
      .replace(/[ \t]+/g, " ")
      .replace(/[ \t]*\n[ \t]*/g, "\n")
      .replace(/\n{3,}/g, "\n\n"),
  ).trim()
  return text.length > 0 ? text : null
}

interface RawGreenhouse {
  id?: number
  title?: string
  absolute_url?: string
  updated_at?: string
  first_published?: string
  location?: { name?: string } | null
  content?: string
  metadata?: Array<{ name?: string; value?: unknown }> | null
  departments?: Array<{ name?: string }> | null
}

interface RawLever {
  id?: string
  text?: string
  hostedUrl?: string
  applyUrl?: string
  createdAt?: number
  descriptionPlain?: string
  description?: string
  categories?: { location?: string; team?: string; commitment?: string } | null
}

function metaValue(raw: RawGreenhouse, name: string): string | null {
  const hit = (raw.metadata ?? []).find(
    (m) => (m?.name ?? "").toLowerCase() === name.toLowerCase(),
  )
  return typeof hit?.value === "string" ? str(hit.value) : null
}

export function normalizeGreenhouse(raw: RawGreenhouse, cfg: BoardConfig): JobDetail {
  const id = raw.id != null ? String(raw.id) : ""
  return {
    id,
    title: str(raw.title),
    company: cfg.name ?? cfg.board,
    location: str(raw.location?.name),
    // first_published is when the posting went live; updated_at moves on every
    // edit and would make an old posting look new.
    date: str(raw.first_published) ?? str(raw.updated_at),
    url: str(raw.absolute_url) ?? `https://job-boards.greenhouse.io/${cfg.board}/jobs/${id}`,
    contractType: metaValue(raw, "Employment Type"),
    team: str((raw.departments ?? [])[0]?.name),
    platform: "greenhouse",
    board: cfg.board,
    description: htmlToText(raw.content),
    applyUrl: str(raw.absolute_url),
  }
}

export function normalizeLever(raw: RawLever, cfg: BoardConfig): JobDetail {
  const id = str(raw.id) ?? ""
  return {
    id,
    title: str(raw.text),
    company: cfg.name ?? cfg.board,
    location: str(raw.categories?.location),
    date:
      typeof raw.createdAt === "number"
        ? new Date(raw.createdAt).toISOString()
        : null,
    url: str(raw.hostedUrl) ?? `https://jobs.lever.co/${cfg.board}/${id}`,
    contractType: str(raw.categories?.commitment),
    team: str(raw.categories?.team),
    platform: "lever",
    board: cfg.board,
    description: str(raw.descriptionPlain) ?? htmlToText(raw.description),
    applyUrl: str(raw.applyUrl) ?? str(raw.hostedUrl),
  }
}

export function stripDetail(d: JobDetail): JobResult {
  const { description, applyUrl, ...rest } = d
  void description
  void applyUrl
  return rest
}

// ---------------------------------------------------------------------------
// Client-side filtering
// ---------------------------------------------------------------------------
//
// Neither platform offers server-side search: a board API returns that
// company's whole list. Filtering therefore happens here, which is fine because
// a board is tens of postings, not thousands.

export function matchesQuery(job: JobResult, query: string | undefined): boolean {
  if (!query) return true
  const terms = query.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean)
  if (terms.length === 0) return true
  const hay = [job.title, job.team, job.location].filter(Boolean).join(" ").toLowerCase()
  // Comma-separated terms are ANDed, matching francetravail-search's contract.
  return terms.every((t) => hay.includes(t))
}

export function matchesLocation(job: JobResult, location: string | undefined): boolean {
  if (!location) return true
  const hay = (job.location ?? "").toLowerCase()
  return location
    .split(",")
    .map((l) => l.trim().toLowerCase())
    .filter(Boolean)
    .some((l) => hay.includes(l))
}

export function withinJobage(job: JobResult, days: number | undefined, now = new Date()): boolean {
  if (days === undefined) return true
  if (!job.date) return false // an undated posting cannot be proven recent
  const posted = new Date(job.date)
  if (Number.isNaN(posted.getTime())) return false
  return (now.getTime() - posted.getTime()) / 86_400_000 <= days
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
  const head =
    pad("ENTREPRISE", 22) + pad("INTITULÉ", 46) + pad("LIEU", 26) + "DATE"
  const lines = results.map(
    (r) =>
      pad(r.company ?? "—", 22) +
      pad(r.title ?? "—", 46) +
      pad(r.location ?? "—", 26) +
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
          `  Équipe   : ${r.team ?? "—"}`,
          `  Contrat  : ${r.contractType ?? "—"}`,
          `  Publiée  : ${r.date ? r.date.slice(0, 10) : "—"}`,
          `  Source   : ${r.platform} / ${r.board}`,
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
      `Équipe   : ${d.team ?? "—"}`,
      `Contrat  : ${d.contractType ?? "—"}`,
      `Publiée  : ${d.date ? d.date.slice(0, 10) : "—"}`,
      `Source   : ${d.platform} / ${d.board}`,
      `URL      : ${d.url}`,
      "",
      d.description ?? "(aucune description)",
    ].join("\n") + "\n"
  )
}
