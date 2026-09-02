# Adzuna API — reference

Endpoint and policy reference for `adzuna-search`.

**No secrets here, and none may ever be added.** Credentials live only in the
environment (`ADZUNA_APP_ID`, `ADZUNA_APP_KEY`).

**Status: documented, never called.** Everything below comes from Adzuna's public
documentation, cross-checked against a direct probe of the endpoint (which
returned a generic error page without a key, as expected). **No response body has
been observed.** Field names and shapes are from the documentation, not from a
verified payload — the first real call may correct them.

## Endpoint

```
GET https://api.adzuna.com/v1/api/jobs/{country}/search/{page}
      ?app_id=…&app_key=…&what=…&where=…&results_per_page=…
```

- `{country}` — two-letter code. **`fr`** for France; ~20 markets exist.
- `{page}` — 1-indexed, **in the path**, not the query string.
- `results_per_page` — **max 50**.

Useful parameters: `what`, `where`, `distance`, `max_days_old`, `sort_by=date`,
`permanent=1`, `contract=1`, `salary_min`, `full_time=1`.

`permanent` and `contract` are **boolean flags, not a value**: there is no
`contract_type=CDI`. The CLI maps `--contract cdi` to `permanent=1`.

## Credentials

| Variable | Where to get it |
|---|---|
| `ADZUNA_APP_ID` | <https://developer.adzuna.com/signup> |
| `ADZUNA_APP_KEY` | same dashboard, shown immediately after signup |

Free, instant, nothing to tick. Quota documented only as "hundreds of calls per
day"; Adzuna says it will raise limits where there is mutual commercial benefit,
which does not apply to personal use.

> ### The request URL is a secret
>
> Unlike France Travail's bearer token, Adzuna's credentials travel as **query
> parameters**. The full URL is therefore as sensitive as the key itself, and it
> is exactly the kind of value that ends up in an error message, a log line or a
> terminal transcript without anyone deciding to put it there.
>
> `redact()` in `helpers.ts` replaces both values with `<redacted>`, and every
> error path that mentions a URL goes through it. **Any new code path that
> touches a URL must do the same.**

## robots.txt

`api.adzuna.com/robots.txt` is:

```
User-agent: *
Disallow: /
```

**This is not a prohibition on using the API.** `robots.txt` governs crawling by
indexing robots; it says the API's responses should not be indexed. Using a key
that Adzuna issues, through a documented endpoint, on a developer portal they run
with a signup form, is the channel they opened deliberately. The API's terms of
service (<https://developer.adzuna.com/docs/terms_of_service>) are what govern
this use, and they should be read before switching the skill on.

**It is recorded here rather than passed over in silence**, because a future
reader checking only the `robots.txt` would reasonably conclude the opposite.

## Response fields

| Field | Notes |
|---|---|
| `id` | numeric string |
| `title`, `description` | description is present in **search** results, which is why `detail` needs no second call |
| `company.display_name` | frequently absent on anonymised postings |
| `location.display_name`, `location.area[]` | `area` is a hierarchy, e.g. `["France","Nouvelle-Aquitaine","Gironde"]` |
| `created` | ISO-8601 |
| `redirect_url` | Adzuna's tracked link to the original posting |
| `contract_type` | `permanent` / `contract` |
| `contract_time` | `full_time` / `part_time` |
| `salary_min`, `salary_max` | **see below** |
| `salary_is_predicted` | **`"1"` when Adzuna estimated the figure** |
| `category.label` | e.g. `IT Jobs` |

### `salary_is_predicted` — the field that can do real damage

Adzuna fills in a salary when the posting does not state one. The value is a
model's estimate presented in the same fields as a real one, distinguished only
by this flag.

Consumed naively, that silently turns the 33 000 € floor into a filter on invented
numbers: a genuine posting whose employer never mentioned pay gets excluded
because a model guessed low, and nothing in the output says so.

The CLI therefore labels it in `salaire` (`(estimation Adzuna)`) **and** exposes
`salaryPredicted` as a boolean. Anything downstream that acts on salary must read
the flag.

Observed shapes for the flag across Adzuna's responses and documentation: `"1"`,
`1`, `true`. All three are handled; the test pins all three.

## `detail`

**There is no lookup-by-id endpoint.** The API is search-only. `detail` searches
for the id and picks the matching result out of the page — workable because
search responses carry the full description. An expired posting yields
`NOT_FOUND` with that explanation rather than a bare 404.
