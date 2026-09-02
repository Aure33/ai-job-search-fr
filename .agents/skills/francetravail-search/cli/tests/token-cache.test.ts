import { afterEach, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { cachePath, readTokenCache, writeTokenCache } from "../src/auth.js"
import { authedGet, UnauthorizedError } from "../src/helpers.js"

const dirs: string[] = []
function scratch(): string {
  const d = mkdtempSync(join(tmpdir(), "ft-cache-test-"))
  dirs.push(d)
  return d
}
afterEach(() => {
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true })
})

function res(status: number, body = ""): Response {
  return new Response(status === 204 ? null : body, { status })
}

describe("cache location — outside the repository, keyed by client id", () => {
  test("XDG_CACHE_HOME wins over the home directory", () => {
    const p = cachePath("id", { XDG_CACHE_HOME: "/xdg/cache" } as NodeJS.ProcessEnv)
    expect(p).toBe("/xdg/cache/francetravail-search/" + p.split("/").pop())
    expect(p).toStartWith("/xdg/cache/francetravail-search/token-")
  })

  test("falls back to ~/.cache when XDG_CACHE_HOME is unset", () => {
    const p = cachePath("id", {} as NodeJS.ProcessEnv)
    expect(p).toContain("/.cache/francetravail-search/")
  })

  // The whole point: a bearer credential must never land inside a git repo.
  test("never resolves inside the working tree", () => {
    const p = cachePath("id", { XDG_CACHE_HOME: "/xdg/cache" } as NodeJS.ProcessEnv)
    expect(p).not.toContain("ai-job-search")
    expect(p).not.toContain(".agents")
    expect(p).not.toContain(process.cwd())
  })

  test("two client ids never share a cache file", () => {
    const env = { XDG_CACHE_HOME: "/xdg/cache" } as NodeJS.ProcessEnv
    const a = cachePath("application-alpha", env)
    const b = cachePath("application-beta", env)
    expect(a).not.toBe(b)
  })

  test("the same client id is stable across calls", () => {
    const env = { XDG_CACHE_HOME: "/xdg/cache" } as NodeJS.ProcessEnv
    expect(cachePath("same", env)).toBe(cachePath("same", env))
  })

  test("the client id is not recoverable from the filename", () => {
    const p = cachePath("very-secret-client-id", { XDG_CACHE_HOME: "/x" } as NodeJS.ProcessEnv)
    expect(p).not.toContain("very-secret-client-id")
    expect(p).toMatch(/token-[0-9a-f]{16}\.json$/)
  })
})

describe("cache file permissions", () => {
  // The file holds a bearer token valid ~25 minutes. On a shared machine a
  // world-readable cache is a credential leak.
  test("is written 0600 — owner read/write only", () => {
    const path = join(scratch(), "nested", "token.json")
    writeTokenCache(path, { access_token: "secret", expires_at: Date.now() + 600_000 })
    const mode = statSync(path).mode & 0o777
    expect(mode).toBe(0o600)
  })

  test("the parent directory is created 0700", () => {
    const dir = join(scratch(), "nested")
    writeTokenCache(join(dir, "token.json"), {
      access_token: "s",
      expires_at: Date.now() + 600_000,
    })
    expect(statSync(dir).mode & 0o777).toBe(0o700)
  })
})

describe("cache read semantics", () => {
  test("round-trips a valid token", () => {
    const path = join(scratch(), "token.json")
    const expires_at = Date.now() + 600_000
    writeTokenCache(path, { access_token: "abc", expires_at })
    expect(readTokenCache(path)?.access_token).toBe("abc")
  })

  test("returns null for a missing file", () => {
    expect(readTokenCache(join(scratch(), "absent.json"))).toBeNull()
  })

  test("returns null rather than throwing on a corrupt file", () => {
    const path = join(scratch(), "token.json")
    writeFileSync(path, "{ not json")
    expect(readTokenCache(path)).toBeNull()
  })

  test("returns null on a well-formed file with the wrong shape", () => {
    const path = join(scratch(), "token.json")
    writeFileSync(path, JSON.stringify({ token: "x" }))
    expect(readTokenCache(path)).toBeNull()
  })

  test("treats an expired token as absent", () => {
    const path = join(scratch(), "token.json")
    writeTokenCache(path, { access_token: "old", expires_at: Date.now() - 1000 })
    expect(readTokenCache(path)).toBeNull()
  })

  // 60s skew: a token expiring in 30s must not be handed to a call that will
  // still be in flight when it dies.
  test("refuses a token inside the 60s expiry skew", () => {
    const path = join(scratch(), "token.json")
    const now = Date.now()
    writeTokenCache(path, { access_token: "soon", expires_at: now + 30_000 })
    expect(readTokenCache(path, now)).toBeNull()
  })

  test("accepts a token comfortably outside the skew", () => {
    const path = join(scratch(), "token.json")
    const now = Date.now()
    writeTokenCache(path, { access_token: "fine", expires_at: now + 120_000 })
    expect(readTokenCache(path, now)?.access_token).toBe("fine")
  })
})

describe("authedGet — the token is fetched once and reused", () => {
  test("two consecutive calls trigger only one authentication", async () => {
    // Stands in for getToken(): the first call authenticates, the second is
    // served from the cache. Counting authentications separately from token
    // requests is exactly what the on-disk cache buys.
    let authCount = 0
    let cached: string | null = null
    const deps = {
      getToken: async () => {
        if (cached) return cached
        authCount++
        cached = "tok"
        return cached
      },
      invalidate: () => {
        cached = null
      },
      retry: { fetchImpl: async () => res(200, "{}"), sleepImpl: async () => {} },
    }

    await authedGet("https://example.test/a", deps)
    await authedGet("https://example.test/b", deps)

    expect(authCount).toBe(1)
  })

  test("an expired cache re-authenticates on the next call", async () => {
    let authCount = 0
    let cached: string | null = null
    const deps = {
      getToken: async () => {
        if (cached) return cached
        authCount++
        cached = "tok"
        return cached
      },
      invalidate: () => {
        cached = null
      },
      retry: { fetchImpl: async () => res(200, "{}"), sleepImpl: async () => {} },
    }

    await authedGet("https://example.test/a", deps)
    cached = null // the 25-minute token lapsed between runs
    await authedGet("https://example.test/b", deps)

    expect(authCount).toBe(2)
  })
})

describe("authedGet — exactly one re-authentication on 401", () => {
  test("a 401 triggers one invalidation and one retry, then succeeds", async () => {
    let tokens = 0
    let invalidations = 0
    let calls = 0
    const r = await authedGet("https://example.test/x", {
      getToken: async () => {
        tokens++
        return `tok-${tokens}`
      },
      invalidate: () => {
        invalidations++
      },
      retry: {
        sleepImpl: async () => {},
        fetchImpl: async () => {
          calls++
          return calls === 1 ? res(401) : res(200, "{}")
        },
      },
    })
    expect(r.status).toBe(200)
    expect(invalidations).toBe(1)
    expect(tokens).toBe(2) // the original, then exactly one refresh
    expect(calls).toBe(2)
  })

  test("the retry uses the refreshed token, not the stale one", async () => {
    let n = 0
    const seen: string[] = []
    await authedGet("https://example.test/x", {
      getToken: async () => `tok-${++n}`,
      invalidate: () => {},
      retry: {
        sleepImpl: async () => {},
        fetchImpl: async (_u, init) => {
          seen.push((init?.headers as Record<string, string>).Authorization)
          return seen.length === 1 ? res(401) : res(200, "{}")
        },
      },
    })
    expect(seen).toEqual(["Bearer tok-1", "Bearer tok-2"])
  })

  // The loop guard: a second 401 must stop, not keep re-authenticating against
  // a credential the server is refusing.
  test("a second 401 is fatal — no loop, no third authentication", async () => {
    let tokens = 0
    let calls = 0
    await expect(
      authedGet("https://example.test/x", {
        getToken: async () => {
          tokens++
          return "tok"
        },
        invalidate: () => {},
        retry: {
          sleepImpl: async () => {},
          fetchImpl: async () => {
            calls++
            return res(401)
          },
        },
      }),
    ).rejects.toThrow(/401.*renouvellement du jeton/s)
    expect(calls).toBe(2) // never a third attempt
    expect(tokens).toBe(2) // never a third authentication
  })

  test("a successful first call never re-authenticates", async () => {
    let tokens = 0
    let invalidations = 0
    await authedGet("https://example.test/x", {
      getToken: async () => {
        tokens++
        return "tok"
      },
      invalidate: () => {
        invalidations++
      },
      retry: { fetchImpl: async () => res(200, "{}"), sleepImpl: async () => {} },
    })
    expect(tokens).toBe(1)
    expect(invalidations).toBe(0)
  })

  test("a non-401 failure is not treated as an auth problem", async () => {
    let invalidations = 0
    const r = await authedGet("https://example.test/x", {
      getToken: async () => "tok",
      invalidate: () => {
        invalidations++
      },
      retry: { fetchImpl: async () => res(400, "bad"), sleepImpl: async () => {} },
    })
    expect(r.status).toBe(400)
    expect(invalidations).toBe(0)
  })

  test("apiFetch never retries a 401 on its own — only authedGet may", async () => {
    let calls = 0
    await expect(
      authedGet("https://example.test/x", {
        getToken: async () => "tok",
        invalidate: () => {},
        retry: {
          sleepImpl: async () => {},
          maxRetries: 6,
          fetchImpl: async () => {
            calls++
            return res(401)
          },
        },
      }),
    ).rejects.toThrow()
    // 2 = one per authedGet attempt. If apiFetch retried 401s this would be 14.
    expect(calls).toBe(2)
  })

  test("UnauthorizedError does not escape authedGet to the CLI", async () => {
    try {
      await authedGet("https://example.test/x", {
        getToken: async () => "tok",
        invalidate: () => {},
        retry: { sleepImpl: async () => {}, fetchImpl: async () => res(401) },
      })
      throw new Error("expected a rejection")
    } catch (e) {
      // The user gets an actionable French message, not a bare "Unauthorized".
      expect(e).not.toBeInstanceOf(UnauthorizedError)
      expect((e as Error).message).toContain("francetravail.io")
    }
  })
})
