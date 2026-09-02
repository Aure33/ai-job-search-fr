import {
  apiFetch, BASE_URL, formatDetailPlain, MissingCredentialsError, normalizeJob,
  readCredentials, redact, writeError, type RawAdzunaJob,
} from "../helpers.js"

export interface DetailOpts {
  id: string
  country: string
  format: "json" | "plain"
}

/** Accept a bare Adzuna id, or any Adzuna URL carrying one. */
export function extractId(input: string): string | null {
  const raw = input.trim()
  if (/^\d{6,}$/.test(raw)) return raw
  const m = raw.match(/\/details\/(\d{6,})/) || raw.match(/[?&]adref=.*?(\d{8,})/)
  return m ? m[1] : null
}

/**
 * Adzuna exposes **no lookup-by-id endpoint**: the API is search-only.
 * `detail` therefore searches for the id and returns the matching result — which
 * works because the search response already carries the full description.
 */
export async function runDetail(opts: DetailOpts): Promise<number> {
  const id = extractId(opts.id)
  if (!id) {
    writeError(
      `identifiant Adzuna illisible : "${opts.id}". Attendu un identifiant ` +
        `numérique ou une URL Adzuna le contenant.`,
      "BAD_ID",
    )
    return 1
  }
  try {
    const creds = readCredentials()
    const p = new URLSearchParams({
      app_id: creds.appId, app_key: creds.appKey, results_per_page: "50", what: id,
    })
    const url = `${BASE_URL}/${encodeURIComponent(opts.country)}/search/1?${p.toString()}`
    const response = await apiFetch(url)
    if (!response.ok) {
      writeError(
        `la consultation a échoué (HTTP ${response.status}) sur ${redact(url)}`,
        "DETAIL_FAILED",
      )
      return 1
    }
    const payload = (await response.json()) as { results?: RawAdzunaJob[] }
    const hit = (payload.results ?? []).find((j) => String(j?.id ?? "") === id)
    if (!hit) {
      writeError(
        `aucune offre ${id} — l'API Adzuna n'a pas de consultation par identifiant, ` +
          `la recherche est le seul chemin et l'annonce a pu expirer.`,
        "NOT_FOUND",
      )
      return 1
    }
    const detail = normalizeJob(hit)
    process.stdout.write(
      opts.format === "plain" ? formatDetailPlain(detail) : JSON.stringify(detail, null, 2) + "\n",
    )
    return 0
  } catch (e) {
    if (e instanceof MissingCredentialsError) { writeError(e.message, e.code); return 1 }
    writeError(redact(e instanceof Error ? e.message : String(e)), "DETAIL_FAILED")
    return 1
  }
}
