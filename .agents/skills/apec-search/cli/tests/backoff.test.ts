import { describe, expect, test } from "bun:test"
import { apiPost, SEARCH_URL, type FetchLike } from "../src/helpers.js"

function responder(statuses: number[], headers: Record<string, string> = {}) {
  let i = 0
  const calls: Array<{ url: string; body: unknown }> = []
  const fetchImpl: FetchLike = async (url, init) => {
    calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : null })
    const status = statuses[Math.min(i++, statuses.length - 1)]
    return new Response("{}", { status, headers })
  }
  return { fetchImpl, calls }
}

const noSleep = async () => {}

describe("apiPost retries", () => {
  test("a 429 is retried and the eventual 200 is returned", async () => {
    const { fetchImpl, calls } = responder([429, 429, 200])
    const r = await apiPost(SEARCH_URL, { a: 1 }, { fetchImpl, sleepImpl: noSleep })
    expect(r.status).toBe(200)
    expect(calls).toHaveLength(3)
  })

  test("a 5xx is retried", async () => {
    const { fetchImpl } = responder([503, 200])
    expect((await apiPost(SEARCH_URL, {}, { fetchImpl, sleepImpl: noSleep })).status).toBe(200)
  })

  test("retries are bounded and the failure is explicit", async () => {
    const { fetchImpl, calls } = responder([429])
    await expect(
      apiPost(SEARCH_URL, {}, { fetchImpl, sleepImpl: noSleep, maxRetries: 2 }),
    ).rejects.toThrow(/3 tentatives/)
    expect(calls).toHaveLength(3)
  })

  test("Retry-After is honoured instead of the exponential delay", async () => {
    const { fetchImpl } = responder([429, 200], { "Retry-After": "7" })
    const waits: number[] = []
    await apiPost(SEARCH_URL, {}, {
      fetchImpl,
      sleepImpl: async (ms) => { waits.push(ms) },
    })
    expect(waits[0]).toBe(7000)
  })

  test("a 4xx that is not 429 is returned, not retried", async () => {
    // Retrying a 400 burns quota against a request that will never succeed.
    const { fetchImpl, calls } = responder([400])
    const r = await apiPost(SEARCH_URL, {}, { fetchImpl, sleepImpl: noSleep })
    expect(r.status).toBe(400)
    expect(calls).toHaveLength(1)
  })

  test("the request is a POST carrying JSON", async () => {
    const { fetchImpl, calls } = responder([200])
    await apiPost(SEARCH_URL, { motsCles: "dev" }, { fetchImpl, sleepImpl: noSleep })
    expect(calls[0].body).toEqual({ motsCles: "dev" })
  })
})

describe("calls are serialized, never parallel", () => {
  test("three concurrent calls execute one at a time", async () => {
    // "no parallel bursts" is the entire point of the queue: a caller that
    // races requests would defeat the rate limit without any error surfacing.
    let inFlight = 0
    let maxInFlight = 0
    const fetchImpl: FetchLike = async () => {
      inFlight++
      maxInFlight = Math.max(maxInFlight, inFlight)
      await new Promise((r) => setTimeout(r, 5))
      inFlight--
      return new Response("{}", { status: 200 })
    }
    await Promise.all([
      apiPost(SEARCH_URL, {}, { fetchImpl, sleepImpl: noSleep }),
      apiPost(SEARCH_URL, {}, { fetchImpl, sleepImpl: noSleep }),
      apiPost(SEARCH_URL, {}, { fetchImpl, sleepImpl: noSleep }),
    ])
    expect(maxInFlight).toBe(1)
  })

  test("a rejected call does not poison the queue", async () => {
    let n = 0
    const fetchImpl: FetchLike = async () => {
      if (n++ === 0) throw new Error("boom")
      return new Response("{}", { status: 200 })
    }
    await expect(apiPost(SEARCH_URL, {}, { fetchImpl, sleepImpl: noSleep })).rejects.toThrow("boom")
    expect((await apiPost(SEARCH_URL, {}, { fetchImpl, sleepImpl: noSleep })).status).toBe(200)
  })
})
