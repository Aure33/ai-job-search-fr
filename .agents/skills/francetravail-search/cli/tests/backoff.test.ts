import { describe, expect, test } from "bun:test"
import { apiFetch, serialize, UnauthorizedError, sleep } from "../src/helpers.js"

/** Build a Response with a given status and optional headers. */
function res(status: number, headers: Record<string, string> = {}, body = ""): Response {
  return new Response(status === 204 ? null : body, { status, headers })
}

/** A fetch stub that replays a queued list of responses and records the calls. */
function stubFetch(queue: Array<() => Response>) {
  const calls: string[] = []
  const impl = async (url: string) => {
    calls.push(url)
    const next = queue.shift()
    if (!next) throw new Error("stub exhausted")
    return next()
  }
  return { impl, calls }
}

/** Records the delays the retry loop asked for, without actually waiting. */
function stubSleep() {
  const delays: number[] = []
  return { delays, impl: async (ms: number) => { delays.push(ms) } }
}

describe("apiFetch — retry on 429/5xx", () => {
  test("retries a 429 and returns the eventual success", async () => {
    const { impl, calls } = stubFetch([() => res(429), () => res(200, {}, "{}")])
    const s = stubSleep()
    const r = await apiFetch("https://example.test/x", "tok", {
      fetchImpl: impl,
      sleepImpl: s.impl,
    })
    expect(r.status).toBe(200)
    expect(calls.length).toBe(2)
    expect(s.delays.length).toBe(1)
  })

  test("retries 500, 502 and 503", async () => {
    for (const status of [500, 502, 503]) {
      const { impl, calls } = stubFetch([() => res(status), () => res(200, {}, "{}")])
      const s = stubSleep()
      const r = await apiFetch("https://example.test/x", "tok", {
        fetchImpl: impl,
        sleepImpl: s.impl,
      })
      expect(r.status).toBe(200)
      expect(calls.length).toBe(2)
    }
  })

  test("backs off exponentially across successive failures", async () => {
    const { impl } = stubFetch([
      () => res(503), () => res(503), () => res(503), () => res(200, {}, "{}"),
    ])
    const s = stubSleep()
    await apiFetch("https://example.test/x", "tok", {
      fetchImpl: impl,
      sleepImpl: s.impl,
      baseDelayMs: 100,
    })
    expect(s.delays.length).toBe(3)
    // Jitter is added on top of each base delay, so compare the floors.
    expect(s.delays[0]).toBeGreaterThanOrEqual(100)
    expect(s.delays[1]).toBeGreaterThanOrEqual(200)
    expect(s.delays[2]).toBeGreaterThanOrEqual(400)
  })

  test("caps the delay at maxDelayMs", async () => {
    const { impl } = stubFetch([
      () => res(503), () => res(503), () => res(503), () => res(503), () => res(200, {}, "{}"),
    ])
    const s = stubSleep()
    await apiFetch("https://example.test/x", "tok", {
      fetchImpl: impl,
      sleepImpl: s.impl,
      baseDelayMs: 1000,
      maxDelayMs: 2000,
    })
    // base delay + at most 500ms of jitter, never beyond the cap plus jitter.
    for (const d of s.delays) expect(d).toBeLessThanOrEqual(2500)
  })

  test("gives up after maxRetries and reports the status", async () => {
    const { impl, calls } = stubFetch(Array.from({ length: 4 }, () => () => res(503)))
    const s = stubSleep()
    await expect(
      apiFetch("https://example.test/x", "tok", {
        fetchImpl: impl,
        sleepImpl: s.impl,
        maxRetries: 3,
      }),
    ).rejects.toThrow(/503/)
    expect(calls.length).toBe(4) // the initial attempt plus 3 retries
  })
})

describe("apiFetch — Retry-After", () => {
  test("honours a delta-seconds Retry-After instead of its own backoff", async () => {
    const { impl } = stubFetch([
      () => res(429, { "Retry-After": "7" }),
      () => res(200, {}, "{}"),
    ])
    const s = stubSleep()
    await apiFetch("https://example.test/x", "tok", {
      fetchImpl: impl,
      sleepImpl: s.impl,
      baseDelayMs: 100,
    })
    expect(s.delays).toEqual([7000])
  })

  test("falls back to exponential backoff when Retry-After is junk", async () => {
    const { impl } = stubFetch([
      () => res(429, { "Retry-After": "later" }),
      () => res(200, {}, "{}"),
    ])
    const s = stubSleep()
    await apiFetch("https://example.test/x", "tok", {
      fetchImpl: impl,
      sleepImpl: s.impl,
      baseDelayMs: 100,
    })
    expect(s.delays.length).toBe(1)
    expect(s.delays[0]).toBeGreaterThanOrEqual(100)
    expect(s.delays[0]).toBeLessThan(7000)
  })
})

describe("apiFetch — non-retryable statuses", () => {
  test("401 surfaces as UnauthorizedError so the caller can refresh once", async () => {
    const { impl, calls } = stubFetch([() => res(401)])
    await expect(
      apiFetch("https://example.test/x", "tok", { fetchImpl: impl, sleepImpl: async () => {} }),
    ).rejects.toBeInstanceOf(UnauthorizedError)
    expect(calls.length).toBe(1) // never retried
  })

  test("204 is returned as-is — zero results is not an error", async () => {
    const { impl } = stubFetch([() => res(204)])
    const r = await apiFetch("https://example.test/x", "tok", { fetchImpl: impl })
    expect(r.status).toBe(204)
  })

  test("206 is returned as-is — partial content is a success", async () => {
    const { impl } = stubFetch([
      () => res(206, { "Content-Range": "offres 0-49/1234" }, "{}"),
    ])
    const r = await apiFetch("https://example.test/x", "tok", { fetchImpl: impl })
    expect(r.status).toBe(206)
    expect(r.headers.get("Content-Range")).toBe("offres 0-49/1234")
  })

  test("400 is returned without retrying — the request itself is wrong", async () => {
    const { impl, calls } = stubFetch([() => res(400, {}, "bad")])
    const r = await apiFetch("https://example.test/x", "tok", { fetchImpl: impl })
    expect(r.status).toBe(400)
    expect(calls.length).toBe(1)
  })

  test("sends the bearer token and an honest User-Agent", async () => {
    let seen: RequestInit | undefined
    const impl = async (_u: string, init?: RequestInit) => {
      seen = init
      return res(200, {}, "{}")
    }
    await apiFetch("https://example.test/x", "my-token", { fetchImpl: impl })
    const headers = seen?.headers as Record<string, string>
    expect(headers.Authorization).toBe("Bearer my-token")
    expect(headers["User-Agent"]).toContain("francetravail-cli")
    // No browser impersonation: the UA must not claim to be a real browser build.
    expect(headers["User-Agent"]).not.toMatch(/Chrome\/|Safari\/|Firefox\//)
  })
})

describe("serialize — no parallel bursts", () => {
  // The observed quota is 10 calls/s on this account, but the API only documents
  // `nombreAppelMax: 100` with no unit, so requests are funnelled through one
  // queue rather than fired concurrently.
  test("runs queued calls strictly one after another", async () => {
    const events: string[] = []
    const task = (name: string) => async () => {
      events.push(`${name}:start`)
      await sleep(5)
      events.push(`${name}:end`)
      return name
    }
    await Promise.all([serialize(task("a")), serialize(task("b")), serialize(task("c"))])
    // No start may appear between another call's start and its end.
    expect(events).toEqual([
      "a:start", "a:end", "b:start", "b:end", "c:start", "c:end",
    ])
  })

  test("a rejected call does not poison the queue", async () => {
    const failing = serialize(async () => {
      throw new Error("boom")
    })
    await expect(failing).rejects.toThrow("boom")
    await expect(serialize(async () => "still works")).resolves.toBe("still works")
  })

  test("spaces successive calls apart", async () => {
    const started: number[] = []
    const mark = async () => {
      started.push(Date.now())
      return null
    }
    await Promise.all([serialize(mark), serialize(mark)])
    expect(started[1] - started[0]).toBeGreaterThanOrEqual(200)
  })
})
