import { getToken, invalidateToken, readCredentials, MissingCredentialsError } from "../auth.js"
import {
  authedGet,
  DETAIL_URL,
  extractOfferId,
  formatDetailPlain,
  normalizeDetail,
  writeError,
  type RawOffer,
} from "../helpers.js"

export interface DetailOpts {
  /** Either a bare offer id or any France Travail URL carrying one. */
  id: string
  format: "json" | "plain"
}

export async function runDetail(opts: DetailOpts): Promise<number> {
  const id = extractOfferId(opts.id)
  if (!id) {
    writeError(
      `identifiant d'offre illisible : "${opts.id}". Attendu un id (ex. 196MVXR) ` +
        `ou une URL France Travail contenant /detail/<id>.`,
      "BAD_ID",
    )
    return 1
  }

  try {
    readCredentials()

    const url = `${DETAIL_URL}/${encodeURIComponent(id)}`

    const response = await authedGet(url, {
      getToken: () => getToken(),
      invalidate: () => invalidateToken(readCredentials().clientId),
    })

    // Documented behaviour: an id matching no offer answers 204, not 404.
    if (response.status === 204 || response.status === 404) {
      writeError(`aucune offre ne correspond à l'identifiant ${id}`, "NOT_FOUND")
      return 1
    }

    if (!response.ok && response.status !== 206) {
      const body = (await response.text()).slice(0, 300)
      writeError(
        `la consultation de l'offre a échoué (HTTP ${response.status} ${response.statusText}) : ${body}`,
        "DETAIL_FAILED",
      )
      return 1
    }

    const raw = (await response.json()) as RawOffer
    // The API omits `id` from some detail payloads; keep the requested one so
    // the URL fallback in normalizeDetail never produces a dangling link.
    const detail = normalizeDetail({ ...raw, id: raw?.id ?? id })

    if (opts.format === "plain") {
      process.stdout.write(formatDetailPlain(detail))
      return 0
    }
    process.stdout.write(JSON.stringify(detail, null, 2) + "\n")
    return 0
  } catch (e) {
    if (e instanceof MissingCredentialsError) {
      writeError(e.message, e.code)
      return 1
    }
    writeError(e instanceof Error ? e.message : String(e), "DETAIL_FAILED")
    return 1
  }
}
