# ATS job-board APIs — reference

Endpoint and policy reference for `ats-careers-search`. **No secrets here, and
none are needed: every endpoint below is public and keyless.**

Verified 2026-09-03 by direct call.

## Supported

### Greenhouse

```
GET https://boards-api.greenhouse.io/v1/boards/{board}/jobs?content=true
```

- **`robots.txt`**: `User-agent: *` / `Disallow: /embed/` only. `/v1/boards/` is
  **not** disallowed.
- No key. No crawl-delay published; this client self-imposes 300 ms.
- `content=true` returns the full description in the list call, so `detail`
  needs no second request.
- Verified: `doctolib` → 126 postings, `dataiku` → 24.

**Fields:** `id`, `title`, `absolute_url`, `location.name`, `first_published`,
`updated_at`, `content` (HTML), `metadata[]` (name/value pairs, where
`Employment Type` lives), `departments[]`.

> **Use `first_published`, not `updated_at`.** `updated_at` moves on every edit,
> so an old posting re-saved yesterday would look new and jump to the top of a
> date-sorted list.

> **`content` is double-escaped.** It arrives as `&lt;p&gt;` for the tags *and*
> `&amp;amp;` for an ampersand in the text, so entities must be decoded twice —
> once to recover the HTML, once on the text left after tag stripping. A single
> pass leaves a visible `&amp;` in the description. Covered by a test.

### Lever

```
GET https://api.lever.co/v0/postings/{board}?mode=json
```

- **`robots.txt`**: `User-agent: *` / `Allow: /` / **`Crawl-delay: 1`**.
- No key.
- **The crawl-delay is honoured literally: one request per second maximum.** It
  is a published request, not a suggestion, and it is the reason the rate
  limiter is per-platform rather than one global floor.
- Verified: `swile` → 23 postings.

**Fields:** `id` (uuid), `text` (title), `hostedUrl`, `applyUrl`, `createdAt`
(epoch ms), `descriptionPlain`, `description` (HTML), `categories.location`,
`categories.team`, `categories.commitment`.

`descriptionPlain` is used when present — it is already text, so no stripping.

## Evaluated and rejected

### Ashby — **excluded by robots.txt**

```
POST https://jobs.ashbyhq.com/api/non-user-graphql?op=ApiJobBoardWithTeams
```

**The endpoint works.** It returns clean, structured postings; I called it
successfully during reconnaissance. It is excluded anyway because
`jobs.ashbyhq.com/robots.txt` contains:

```
User-Agent: *
Disallow: /meeting/
Disallow: /b/
Disallow: /api/
```

The endpoint is under `/api/`. **This is recorded explicitly because it is
exactly the case where it would be easy not to look** — a working endpoint,
useful data, and a prohibition three lines long in a file nobody opens.

## Not verified

These use the same pattern and are documented for later. Each returned a 404 or
406 against invented board ids during reconnaissance, which proves nothing
either way — a real board id is needed.

| Platform | Endpoint shape |
|---|---|
| Teamtailor | `https://api.teamtailor.com/v1/jobs` (returned 406 without a key; likely needs one) |
| Recruitee | `https://{board}.recruitee.com/api/offers/` |
| Workable | `https://apply.workable.com/api/v1/widget/accounts/{board}?details=true` |

Before adding any of them, check its `robots.txt` first — Ashby is the reason.

## Configuration

`cli/boards.json`, **gitignored**. Ships empty. See `SKILL.md`.

Board ids are validated against `^[A-Za-z0-9._-]+$` before being interpolated
into a URL path: a board id containing `/` or `..` is a configuration mistake,
and rejecting it is cheaper than encoding it and hoping.

## Legal

All endpoints above are public, keyless, and serve listings the companies
publish deliberately. Nothing here bypasses authentication or a bot protection,
and each platform's `robots.txt` was read before use — which is what excluded
Ashby.
