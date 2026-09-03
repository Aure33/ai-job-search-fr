import { describe, expect, test } from "bun:test"
import { NO_CREDENTIALS, runCLI } from "./helpers.js"
import {
  cachePath,
  ENV_CLIENT_ID,
  ENV_CLIENT_SECRET,
  MissingCredentialsError,
  readCredentials,
  SCOPES,
  TOKEN_URL,
} from "../src/auth.js"

describe("readCredentials", () => {
  test("returns both values when configured", () => {
    const c = readCredentials({ [ENV_CLIENT_ID]: "id", [ENV_CLIENT_SECRET]: "secret" } as NodeJS.ProcessEnv)
    expect(c.clientId).toBe("id")
    expect(c.clientSecret).toBe("secret")
  })

  test("throws naming both variables when neither is set", () => {
    try {
      readCredentials({} as NodeJS.ProcessEnv)
      throw new Error("expected readCredentials to throw")
    } catch (e) {
      expect(e).toBeInstanceOf(MissingCredentialsError)
      const err = e as MissingCredentialsError
      expect(err.code).toBe("MISSING_CREDENTIALS")
      expect(err.message).toContain(ENV_CLIENT_ID)
      expect(err.message).toContain(ENV_CLIENT_SECRET)
    }
  })

  test("throws when only one of the two is set", () => {
    expect(() => readCredentials({ [ENV_CLIENT_ID]: "id" } as NodeJS.ProcessEnv)).toThrow(
      MissingCredentialsError,
    )
    expect(() => readCredentials({ [ENV_CLIENT_SECRET]: "s" } as NodeJS.ProcessEnv)).toThrow(
      MissingCredentialsError,
    )
  })

  test("treats a whitespace-only value as absent", () => {
    expect(() =>
      readCredentials({ [ENV_CLIENT_ID]: "   ", [ENV_CLIENT_SECRET]: "s" } as NodeJS.ProcessEnv),
    ).toThrow(MissingCredentialsError)
  })
})

describe("token endpoint constants", () => {
  // Verified live against the official documentation: a wrong realm answers
  // {"code":400,"message":"Invalid realm"}, so this is load-bearing.
  test("targets the partner realm, URL-encoded", () => {
    expect(TOKEN_URL).toContain("realm=%2Fpartenaire")
    expect(TOKEN_URL).toStartWith("https://entreprise.francetravail.fr/connexion/oauth2/access_token")
  })

  test("requests both required scopes", () => {
    expect(SCOPES).toBe("api_offresdemploiv2 o2dsoffre")
  })
})

describe("token cache location", () => {
  const env = { XDG_CACHE_HOME: "/home/someone/.cache" } as NodeJS.ProcessEnv

  test("lives outside the repository", () => {
    const p = cachePath("my-client-id", env)
    expect(p).toStartWith("/home/someone/.cache/francetravail-search/")
    expect(p).not.toContain("ai-job-search")
  })

  test("does not leak the client id into the filename", () => {
    const p = cachePath("my-client-id", env)
    expect(p).not.toContain("my-client-id")
  })

  test("different credentials get different cache files", () => {
    expect(cachePath("a", env)).not.toBe(cachePath("b", env))
  })

  test("an explicit override wins", () => {
    const p = cachePath("id", { FRANCETRAVAIL_TOKEN_CACHE_DIR: "/tmp/ft" } as NodeJS.ProcessEnv)
    expect(p).toStartWith("/tmp/ft/francetravail-search/")
  })
})

describe("CLI without credentials", () => {
  test("search exits 1 with MISSING_CREDENTIALS on stderr", async () => {
    const r = await runCLI(["search", "-q", "développeur", "-l", "33063"], NO_CREDENTIALS)
    expect(r.exitCode).toBe(1)
    const err = JSON.parse(r.stderr)
    expect(err.code).toBe("MISSING_CREDENTIALS")
  })

  test("the error names both variables the user must define", async () => {
    const r = await runCLI(["search", "-q", "test"], NO_CREDENTIALS)
    const err = JSON.parse(r.stderr)
    expect(err.error).toContain("FRANCETRAVAIL_CLIENT_ID")
    expect(err.error).toContain("FRANCETRAVAIL_CLIENT_SECRET")
  })

  test("nothing is written to stdout — errors go to stderr only", async () => {
    const r = await runCLI(["search", "-q", "test"], NO_CREDENTIALS)
    expect(r.stdout).toBe("")
  })

  test("detail behaves the same way", async () => {
    const r = await runCLI(["detail", "196MVXR"], NO_CREDENTIALS)
    expect(r.exitCode).toBe(1)
    expect(r.stdout).toBe("")
    expect(JSON.parse(r.stderr).code).toBe("MISSING_CREDENTIALS")
  })

  // No unauthenticated fallback: the CLI must refuse rather than fire a request
  // that would fail later with a confusing 401.
  test("no request is attempted — the failure is immediate", async () => {
    const started = Date.now()
    const r = await runCLI(["search", "-q", "test", "-l", "33063"], NO_CREDENTIALS)
    expect(r.exitCode).toBe(1)
    expect(Date.now() - started).toBeLessThan(10_000)
  })
})
