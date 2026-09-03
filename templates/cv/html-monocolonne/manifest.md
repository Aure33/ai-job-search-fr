> # ⛔ DÉSACTIVÉ — PLAN B, NE PAS UTILISER
>
> Le template de CV actif est **`html-aurelien`** (`templates/cv/html-aurelien/`), qui est le
> CV d'Aurélien lui-même avec des points d'insertion. Celui-ci a été construit sur la
> conviction que sa mise en page à deux colonnes était irrécupérable. C'était faux : une
> seule déclaration CSS (`position:relative` sur `ul.duties li`) causait le désordre
> d'extraction, et la corriger coûte 0,0031 % de pixels. Reconstruire un document neuf au
> lieu de réparer celui qui était fourni a fait perdre son identité visuelle pour rien.
>
> Conservé pour un seul cas : un ATS précis qui se révélerait incapable de lire la mise en
> page d'origine. **L'activer est une décision délibérée, soumise à l'accord d'Aurélien**,
> pas un repli automatique.

# Template: html-monocolonne (CV)

- **Type:** CV
- **Source extension:** `.html`
- **Engine/toolchain:** Chromium headless via Playwright (`tools/render_pdf.py`)
- **Registered:** 2026-09-03
- **Language:** French (section headings are French and stay French)

## Compile command

    .venv/bin/python tools/render_pdf.py <file>.html <file>.pdf --pages 2

Use `--pages 1` when the target is a single page (the usual case for this
profile — see "Page limit" below). The renderer exits non-zero on a page-count
mismatch, so the compile step is also the length check.

Add `--screenshot <file>.png` to produce a full-page image for visual review.

**There is no fallback renderer, deliberately.** WeasyPrint was considered and
rejected: its flexbox/grid support is partial, so a silent fallback would lay
the page out differently from the browser the template was designed in — a
two-page CV could quietly become three with nothing saying why. If Chromium is
missing, `render_pdf.py` exits **2** and prints the install command. Install it;
do not work around it.

    pip install playwright && python -m playwright install chromium

## The one structural rule: single column

**Non-negotiable.** The DOM order is the reading order, and that is exactly the
order an ATS extracts. The previous two-column CV extracted scrambled — "PROFIL
/ FORMATION / EXPÉRIENCE PROFESSIONNELLE" ran together, then the contents
interleaved — because the sidebar carried information.

Never introduce: `position: absolute`, floats, a two-column grid or flex for
content, or a sidebar. Contact details, skills and languages live in the main
flow.

The one `display: flex` in the template (`.entry-head`) only puts a job title
and its dates on a single line. That is not a two-column layout: the DOM order
(title, then dates) is still the extraction order.

## Fonts

System stack only — `"Source Sans Pro", "Segoe UI", "Helvetica Neue", Arial,
sans-serif`. No `@font-face`, no external request, so the file is genuinely
self-contained and renders identically offline.

## Style rules

- Section headings in **French**: `Profil`, `Expérience professionnelle`,
  `Compétences`, `Projets`, `Formation`, `Langues`. Verify at every generation.
- Email and phone are printed as **literal text** in the contact line. Never
  carry a contact detail by an icon or a hyperlink alone — an ATS cannot read
  either.
- `break-inside: avoid` on `.entry` keeps a job title with its bullets. This is
  the HTML equivalent of the old LaTeX `\needspace{5\baselineskip}`.
- `break-after: avoid` on `h2` stops a section heading being stranded at the
  foot of a page.

## Density knobs — adjust these before cutting content

In order of leverage, all in the `body` rule and the two below it:

| Knob | Default | Readable floor |
|---|---|---|
| `body font-size` | `10pt` | `9.6pt` |
| `body line-height` | `1.25` | `1.2` |
| `section margin-top` | `9px` | `7px` |
| `.entry margin-bottom` | `6px` | `5px` |

Together these move roughly a full page of content. Below the floors, **cut
content instead of shrinking type** — use the relevance-weighted cut rule in
`05-cv-templates.md` (drop bullets from older roles unrelated to the posting
first).

Measured reference: the demo fill (3 roles, 4 skill lines, 1 project, 3 degrees,
2 languages) lands at exactly 1009px against a 1009px A4 text block — one page,
zero overflow. Real tailored content sits close to that, so expect to use the
knobs.

## Page limit

**2 pages maximum**, and **1 page is the target** for this profile — a candidate
with three roles and no publications does not need two.

**Never ship a page 2 that is nearly empty.** An early draft produced a second
page holding 170 characters, which reads as a mistake. If page 2 is less than
roughly a third full, either tighten with the knobs above or cut content.

## Placeholders

`[FULL_NAME]`, `[JOB_TITLE]`, `[CITY]`, `[PHONE]`, `[EMAIL]`, `[LINKEDIN]`,
`[GITHUB]`, `[PROFILE_STATEMENT]`, `[ROLE_n]`, `[DATES_n]`, `[COMPANY_n]`,
`[LOCATION_n]`, `[BULLET_n_m]`, `[SKILL_LABEL_n]`, `[SKILL_LIST_n]`,
`[PROJECT_1]`, `[PROJECT_1_DESC]`, `[DEGREE_n]`, `[DEGREE_DATES_n]`,
`[SCHOOL_n]`, `[LANGUAGE_n]`, `[LEVEL_n]`.

Sections may be duplicated or removed wholesale (a fourth role, no projects) —
the template is plain HTML, not a fixed form.

## Known pitfalls

- **`--pages` needs pypdf.** Without it the renderer cannot count pages and the
  length check is skipped with a warning.
- **Margins are set once, in `@page`.** `render_pdf.py` passes zero margins to
  Chromium on purpose; if you also set margins there they stack and silently
  shrink the text block.
- **`print` media is emulated before rendering.** A rule that only exists under
  `@media screen` will not appear in the PDF.
- **A full-page screenshot is not a page-count check.** It shows one long
  image, not pagination — always trust `--pages` over the PNG.
