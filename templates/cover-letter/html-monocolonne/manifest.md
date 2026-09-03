# Template: html-monocolonne (cover letter)

- **Type:** cover letter
- **Source extension:** `.html`
- **Engine/toolchain:** Chromium headless via Playwright (`tools/render_pdf.py`)
- **Registered:** 2026-09-03
- **Language:** French

## Compile command

    .venv/bin/python tools/render_pdf.py <file>.html <file>.pdf --pages 1

The `--pages 1` is the length check: the renderer exits non-zero if the letter
spills, so a two-page letter cannot pass silently.

Add `--screenshot <file>.png` for visual review.

**No fallback renderer** — same rule as the CV template. If Chromium is missing,
`render_pdf.py` exits 2 with the install command rather than degrading to a
second engine that would paginate differently.

## Style rules

- **French closing formula.** The template ships
  *"Je vous prie d'agréer, Madame, Monsieur, l'expression de mes salutations
  distinguées."* Match the salutation to the closing: if the recipient is named
  and addressed as "Madame Dupont", the closing must repeat that form, not
  "Madame, Monsieur".
- Addressed to a named person when the posting gives one; otherwise
  "À l'attention du responsable du recrutement".
- Place and date in French format: `Bordeaux, le 3 septembre 2026`.
- Body paragraphs are justified with hyphenation on.

## Bullet lists

Lists inside `.body` inherit the body font, size and line-height by design.

This is the HTML answer to the stock LaTeX template's worst pitfall, where
`\lettercontent{}` could not wrap an `itemize` and moving the list outside it
silently changed the font. Here there is nothing to do — but do not add a list
style that diverges from the surrounding text, or the same defect returns.

## Density knobs

| Knob | Default | Floor |
|---|---|---|
| `body font-size` | `10.6pt` | `10pt` |
| `body line-height` | `1.5` | `1.4` |
| `@page margin` | `20mm 20mm 18mm` | `15mm` |

A letter that spills is almost always too long rather than too loose: **cut a
paragraph before dropping below the floors.** Four body paragraphs is the design
target; five is usually a sign the letter is repeating the CV.

## Page limit

**Exactly 1 page**, signature block included. `.closing` carries
`break-inside: avoid` so the closing formula and the signature can never be
split from each other by a page break.

## Placeholders

`[FULL_NAME]`, `[ADDRESS_CITY]`, `[PHONE]`, `[EMAIL]`, `[LINKEDIN]`,
`[COMPANY_NAME]`, `[RECIPIENT_NAME]`, `[COMPANY_ADDRESS]`, `[CITY]`, `[DATE]`,
`[SUBJECT]`, `[SALUTATION]`, `[PARAGRAPH_1]` … `[PARAGRAPH_4]`,
`[CLOSING_FORMULA]`.

## The date is stamped at render time

`[DATE]` stays a token in the source. `tools/render_pdf.py` fills it with today's
date in French form ("3 septembre 2026", with "1er" for the first of the month),
or with `--date YYYY-MM-DD` when the letter will go out on a different day. The
source keeps its token, so the same letter can be re-rendered for a new date
without editing.

Every render prints which date it stamped, with the reminder that this is the
**render** date and not the **send** date. A letter dated three days before it
lands reads as a recycled template — which is the one impression a tailored
letter exists to avoid.

## Hyphenation is disabled — do not re-enable it

`.body p` sets `hyphens: none`. Justified text with `hyphens: auto` looks slightly
tidier and puts `U+2010` in the PDF text layer at every break, which breaks ATS
keyword matching on the hyphenated word. `tools/verify_pdf.py` **fails the
verification** when it finds one, so re-enabling hyphenation makes every letter
unshippable until it is turned off again.

## Known pitfalls

- **`.body ul` must not get its own font.** See "Bullet lists" above.
- **Salutation and closing must agree.** Mismatching them is the most common
  review finding on French cover letters.
- **Margins live in `@page` only** — `render_pdf.py` passes zero to Chromium so
  the two cannot stack.
