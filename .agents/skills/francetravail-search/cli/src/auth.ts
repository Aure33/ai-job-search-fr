// OAuth2 client_credentials against France Travail's partner authentication
// server, plus an on-disk token cache.
//
// The token lives ~25 minutes (`expires_in: 1499`), so re-authenticating on
// every CLI invocation would mean one wasted round-trip per call in a scrape
// run that issues several. The cache file therefore lives **outside the repo**
// (never committed, never in .env) with owner-only permissions.

import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { homedir, tmpdir } from "node:os"
import { join } from "node:path"
import { serialize, UA } from "./helpers.js"

export const TOKEN_URL =
  "https://entreprise.francetravail.fr/connexion/oauth2/access_token?realm=%2Fpartenaire"

/** Both scopes are required; the API rejects a token holding only one. */
export const SCOPES = "api_offresdemploiv2 o2dsoffre"

export const ENV_CLIENT_ID = "FRANCETRAVAIL_CLIENT_ID"
export const ENV_CLIENT_SECRET = "FRANCETRAVAIL_CLIENT_SECRET"

/** Refresh this many ms before real expiry, so a call cannot race the clock. */
const EXPIRY_SKEW_MS = 60_000

export class MissingCredentialsError extends Error {
  code = "MISSING_CREDENTIALS"
  constructor(missing: string[]) {
    super(
      `identifiants France Travail absents : ${missing.join(" et ")} ` +
        `non défini${missing.length > 1 ? "s" : ""}. Créez une application sur ` +
        `https://francetravail.io (API « Offres d'emploi v2 »), puis exportez ` +
        `${ENV_CLIENT_ID} et ${ENV_CLIENT_SECRET}. ` +
        `Aucune requête non authentifiée n'est tentée.`,
    )
    this.name = "MissingCredentialsError"
  }
}

export interface Credentials {
  clientId: string
  clientSecret: string
}

/**
 * Read both credentials from the environment. Throws naming *both* variables
 * rather than falling through to an unauthenticated request that would fail
 * later with a confusing 401.
 */
export function readCredentials(env: NodeJS.ProcessEnv = process.env): Credentials {
  const clientId = (env[ENV_CLIENT_ID] ?? "").trim()
  const clientSecret = (env[ENV_CLIENT_SECRET] ?? "").trim()
  const missing: string[] = []
  if (!clientId) missing.push(ENV_CLIENT_ID)
  if (!clientSecret) missing.push(ENV_CLIENT_SECRET)
  if (missing.length > 0) throw new MissingCredentialsError(missing)
  return { clientId, clientSecret }
}

export interface CachedToken {
  access_token: string
  expires_at: number
}

/**
 * Where the cached token lives. Outside the repo, always: XDG_CACHE_HOME when
 * set, else ~/.cache, else the OS temp dir. Keyed by a hash of the client id so
 * two different applications never share a token file, and so the id itself is
 * not readable from the filename.
 */
export function cachePath(clientId: string, env: NodeJS.ProcessEnv = process.env): string {
  const base =
    (env.FRANCETRAVAIL_TOKEN_CACHE_DIR ?? "").trim() ||
    (env.XDG_CACHE_HOME ?? "").trim() ||
    (homedir() ? join(homedir(), ".cache") : tmpdir())
  const key = createHash("sha256").update(clientId).digest("hex").slice(0, 16)
  return join(base, "francetravail-search", `token-${key}.json`)
}

/** Exported for tests: reading a cache must never throw, only return null. */
export function readTokenCache(path: string, now = Date.now()): CachedToken | null {
  try {
    if (!existsSync(path)) return null
    const parsed = JSON.parse(readFileSync(path, "utf8")) as CachedToken
    if (typeof parsed?.access_token !== "string" || typeof parsed?.expires_at !== "number") {
      return null
    }
    if (now >= parsed.expires_at - EXPIRY_SKEW_MS) return null
    return parsed
  } catch {
    // A corrupt or unreadable cache is never fatal — just re-authenticate.
    return null
  }
}

/** Exported for tests: the on-disk token must land as 0600, never wider. */
export function writeTokenCache(path: string, token: CachedToken): void {
  try {
    mkdirSync(join(path, ".."), { recursive: true, mode: 0o700 })
    // 0600: the file holds a live bearer credential and the cache directory
    // may be shared with other users on the machine.
    writeFileSync(path, JSON.stringify(token), { encoding: "utf8", mode: 0o600 })
  } catch {
    // Losing the cache costs one extra round-trip; it must never break a search.
  }
}

/** Drop the cached token so the next call re-authenticates. Used on a 401. */
export function invalidateToken(clientId: string, env: NodeJS.ProcessEnv = process.env): void {
  try {
    rmSync(cachePath(clientId, env), { force: true })
  } catch {
    /* best effort */
  }
}

async function requestToken(creds: Credentials): Promise<CachedToken> {
  const body = new URLSearchParams({
    grant_type: "client_credentials",
    client_id: creds.clientId,
    client_secret: creds.clientSecret,
    scope: SCOPES,
  })

  const response = await serialize(() =>
    fetch(TOKEN_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
        "User-Agent": UA,
      },
      body: body.toString(),
      signal: AbortSignal.timeout(20000),
    }),
  )

  const text = await response.text()
  if (!response.ok) {
    let detail = text.slice(0, 300)
    try {
      const parsed = JSON.parse(text) as { error?: string; error_description?: string }
      if (parsed.error_description || parsed.error) {
        detail = `${parsed.error ?? ""} ${parsed.error_description ?? ""}`.trim()
      }
    } catch {
      /* keep the raw body */
    }
    throw new Error(
      `authentification France Travail échouée (HTTP ${response.status}) : ${detail}. ` +
        `Vérifiez ${ENV_CLIENT_ID} / ${ENV_CLIENT_SECRET} et que l'API « Offres d'emploi v2 » ` +
        `est bien associée à votre application sur francetravail.io.`,
    )
  }

  const parsed = JSON.parse(text) as { access_token?: string; expires_in?: number }
  if (!parsed.access_token) {
    throw new Error("réponse d'authentification sans access_token")
  }
  const ttl = typeof parsed.expires_in === "number" ? parsed.expires_in : 1499
  return { access_token: parsed.access_token, expires_at: Date.now() + ttl * 1000 }
}

/**
 * Return a usable bearer token, from cache when still valid, otherwise fresh.
 * Throws MissingCredentialsError when the environment is not configured.
 */
export async function getToken(env: NodeJS.ProcessEnv = process.env): Promise<string> {
  const creds = readCredentials(env)
  const path = cachePath(creds.clientId, env)

  const cached = readTokenCache(path)
  if (cached) return cached.access_token

  const fresh = await requestToken(creds)
  writeTokenCache(path, fresh)
  return fresh.access_token
}
