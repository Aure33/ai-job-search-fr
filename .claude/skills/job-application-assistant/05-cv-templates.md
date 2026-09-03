---
framework_version: 1.4.3
---

# CV Templates and Tailoring Guide

<!-- SETUP: Profile statements and section ordering are personalized by running /setup -->

<!-- BEGIN ACTIVE-TEMPLATE (managed by /add-template - do not edit by hand) -->
> ## Active CV template: `html-aurelien`
>
> - **Source extension:** `.html`
> - **Compile command:** `.venv/bin/python tools/render_pdf.py <file>.html <file>.pdf --pages 1`
>   (the renderer exits non-zero on a mismatch, so the compile *is* the length check)
> - **Engine:** Chromium headless via Playwright — **no fallback renderer**
> - **Template files:** `templates/cv/html-aurelien/`
> - **Manifest:** `templates/cv/html-aurelien/manifest.md` — **read it before drafting**
> - **Page limit:** 1 page, which is the normal case for this profile
>
> **This template is Aurélien's own CV**, with `[PLACEHOLDER]` insertion points — not a
> document designed here. Montserrat, the slate/terracotta/peach palette, the photo, the
> sidebar, the six skill groups and the interests all come from his file and stay. A
> generated CV must remain recognisably his.
>
> `/apply`'s drafting and compile steps use these values instead of anything in the stock
> guidance below. The LaTeX toolchain this framework shipped with is **no longer in use**.
>
> **`html-monocolonne` is kept but DISABLED — plan B.** See below.
<!-- END ACTIVE-TEMPLATE -->

## Template: `html-aurelien` (ACTIVE)

Copy `templates/cv/html-aurelien/template.html` to `cv/main_<company>_<role>.html` and fill
its `[PLACEHOLDER]` tokens. **The full placeholder list, the writing rules and the pitfalls
live in `templates/cv/html-aurelien/manifest.md` — read it before drafting.** Only the
tailorable content is a placeholder; identity, contact details, photo, languages, interests,
education and job titles/dates are literal and must never be retyped, because every retype
is a chance to fabricate a date or an institution.

### The real structural rule: EXTRACTION ORDER, not column count

The requirement is that the PDF's text layer **extracts in document order** — that is what
an ATS reads. It is *not* a ban on visual columns, and the earlier wording ("single column,
no exception") confused the means for the end.

A sidebar is fine. What is not fine is anything that moves an element into the CSS
positioned-descendants paint phase (CSS 2.1 Appendix E), because that phase is painted last
and therefore extracts last. In this CV a single declaration — `position: relative` on
`ul.duties li` — pushed all eight experience bullets to the **end** of the extraction,
detached from their jobs: an ATS read "Employé de commerce" followed by "Automatisation des
tests (Selenium, Robot Framework)".

**Never put `position: absolute` or `position: relative` on an element that carries text.**
Paint the decoration instead (the bullets are a `background-image` linear-gradient).

### Verify on every generated CV

- Text extracts in document order — each job immediately followed by its own bullets.
- No hyphenation (U+00AD, U+2010, U+2011) or replacement (U+FFFD) characters.
- Email and phone present as **literal text** in the extraction.
- `letter-spacing` on the header lines stays at `0.8px`. Above that the title extracts
  letter by letter (`D É V E L O P P E U R  F U L L  S T A C K`) while rendering perfectly —
  measured, see the manifest. **Never compensate with hidden text:** several ATS treat
  invisible text as manipulation, which is more disqualifying than a missing keyword.

## Template: `html-monocolonne` — KEPT BUT DISABLED (plan B)

`templates/cv/html-monocolonne/` is a genuinely single-column CV built here before the
diagnosis above. It is **not** the active template and must not be used by `/apply`.

It was written on the belief that Aurélien's two-column layout could not be salvaged. That
belief was wrong: the layout was sound and one CSS declaration was at fault. Rebuilding a
new document rather than repairing the supplied one lost his visual identity for nothing.

It is kept for one narrow case: a specific ATS proving unable to read the original layout.
Activating it is a deliberate decision, not a fallback, and it needs Aurélien's approval.

### French section headings — verify every time

`Profil`, `Expérience professionnelle`, `Compétences`, `Projets`, `Formation`, `Langues`.
The CV language for this profile is **French**; an English heading left in place is a
visible defect.

### Contact line

Email and phone are printed as **literal text**. A contact detail carried only by an icon
or a hyperlink is invisible to an ATS.

## Compile-and-Inspect Loop (MANDATORY)

```bash
.venv/bin/python tools/render_pdf.py cv/main_<company>_<role>.html \
    cv/main_<company>_<role>.pdf --pages 1 \
    --screenshot cv/main_<company>_<role>.png
```

1. **Page count is enforced by the renderer.** A mismatch exits non-zero — you cannot ship
   the wrong length by accident.
2. **Read the PNG.** Check for truncated text, a grotesque widow or orphan, and any
   overflow.
3. **Never ship a nearly-empty page 2.** An early draft produced a second page holding 170
   characters, which reads as a mistake. If page 2 is under roughly a third full, tighten
   with the density knobs or cut content.
4. **Iterate on the `.html`, re-render.** To fix a small overflow, use the knobs documented
   in the manifest (`body font-size`, `body line-height`, `section margin-top`,
   `.entry margin-bottom`) before cutting anything.
5. **Clean up** the intermediate `.png` after the final render. Keep the `.html` and the
   `.pdf`.

If Chromium is missing, `render_pdf.py` exits **2** and prints the install command. Install
it — there is deliberately no second renderer, because a fallback engine would paginate
differently and the difference would be silent.

## Section-by-Section Tailoring

### Profile Statement / Elevator Pitch (Best Practice)
This is the most important section to customize. It is the `[PROFILE_STATEMENT]` block, immediately under the contact line.

Write 5-7 lines that function as an "elevator pitch": a concise, compelling introduction explaining why you're qualified for *this specific role*. Focus on what the employer gains from hiring you.

When the role sits outside your home domain, **lead with the domain-transfer argument** - the one or two sentences connecting your background to their problem (e.g. wave physics to radar signal processing) belong in the profile statement's opening, not buried in the cover letter. It is the strongest card a domain-changer holds; play it first.

**Create 2-3 profile statement templates for your main role types:**

<!-- SETUP: These are populated based on your background -->
**For [YOUR_PRIMARY_ROLE_TYPE] roles:**
> [YOUR_PROFILE_STATEMENT_TEMPLATE_1]

**For [YOUR_SECONDARY_ROLE_TYPE] roles:**
> [YOUR_PROFILE_STATEMENT_TEMPLATE_2]

Statements labeled *[Used for: <company>_<role>]* were extracted from archived application drafts by `/setup` Path A. They are **phrasing references, never fact sources**: when drafting from one, every factual claim still comes from `01-candidate-profile.md` - a past tailored draft does not vouch for its own accuracy.

### Core Competencies / Skills Section (Best Practice)
Reorder and emphasize based on the role. Use bold category labels.

List **5-7 key competencies** in bullet format, tailored to the specific job. For each competency, briefly explain how it adds value to the position.

Use the posting's own core term in the matching bullet's bold label when it truthfully applies - ATS and skim-reading hiring managers match literally, and "MLOps" in a heading outperforms a paraphrase like "ML Deployment".

### Education
- Always include your highest degrees
- For senior roles, keep education brief (dates and titles only)
- Include thesis topics when relevant to the target role

#### In-progress qualifications must say so explicitly

**A bare year range is not enough.** An entry reading `2025–2026`, seen partway through 2026, looks like a *finished* degree, because a reader skimming a CV treats a closed range as closed. A profile statement that says "currently completing…" does not fix it: the education entry is where a reader checks the credential, so it has to stand on its own.

State completion inside the entry itself:

```html
<div class="entry">
  <div class="entry-head">
    <span class="role">Mastère 2 — Expert en Développement Full Stack</span>
    <span class="dates">2024 - 2026</span>
  </div>
  <div class="org">Ynov Campus, Bordeaux — diplôme attendu septembre 2026</div>
</div>
```

For this profile specifically: the **Mastère 2 is not yet awarded**. Write
"diplôme attendu septembre 2026", never "diplômé", until `01-candidate-profile.md`'s
dated-facts section says otherwise. The **BUT Informatique is obtained** and needs no such
qualifier.

Any consistent form works: `In progress, expected <Month Year>.` / `Expected completion <Month Year>.` / a date field of `2025–present`.

Claiming a credential not yet held is a factual misstatement, and it is the kind discovered at transcript or reference check rather than at interview. It costs nothing to prevent. The same applies to in-progress certifications and courses.

**Check for agreement:** for a current student, the profile statement, the education entry, and any availability or work-permit note must all give the same completion date. Contradiction between them is worse than any single version.

### Professional Experience
- Rewrite bullet points to emphasize aspects most relevant to the target role
- Use 4-6 bullets for most recent role, 3-4 for previous, 2-3 for older
- **Emphasize measurable results** where possible: "Reduced processing time by X%", "Model adopted by the team"

#### Check tenure against visible output

Before finalizing, look at each role the way a stranger will: **date span versus how much work is shown.** A two-year role represented by a single project reads as low output, whether or not that is fair. The reader cannot know what filled the time, so they guess, and the guess is unflattering.

This bites hardest on **career changers** (part of the tenure went into learning the new field), on **long-cycle work** (industrial deployment, clinical or regulatory projects, research — one delivery genuinely takes quarters), and on anyone whose employer kept them on a single account or product.

Three honest fixes, in order of preference:

1. **Surface more real work.** Ask what else the period contained. There are often real secondary projects, internal tooling, or support work that never reached the CV because it felt minor. Best fix when the material exists.
2. **Make the phases within the role explicit.** If the span genuinely had stages, say so — an initial period learning the domain or supporting the team, then ownership of the named work through to delivery. A phased arc reads as a growth curve; an undifferentiated multi-year block reads as stagnation.
3. **Name what made the cycle long.** Data collection from a live environment, validation with domain experts, deployment and iteration against real output. Reviewers who know the domain accept this immediately.

**Never** pad with invented projects, and **never** quietly shorten the employment dates so the ratio looks better. Both are discoverable, and both are worse than the perception problem being solved.

**Prepare the interview answer too.** If a long span against little visible output survives these fixes, the question is coming. The candidate needs a ready two-part answer — what actually filled the time, and what the outcome was — recorded in their interview prep rather than improvised in the room.

### Handling Employment Gaps (Best Practice)
If there is a gap in your employment history:
- The gap should be explained matter-of-factly if needed
- Describe how professional development continued during the gap
- Frame as deliberate skill-building and career repositioning

### Publications
- Include Google Scholar link if applicable
- Select 3-4 most relevant publications (not always all of them)
- For non-academic roles, keep brief

### Evidence Links
Wherever the CV names a verifiable artifact - a public project, a hackathon entry, a publication - carry its link (`\href`) so a reader can verify the claim in one click. A CV whose strongest claims are checkable reads as more credible everywhere else too.

### Honors and Awards
- Keep format brief, one line each

### References
- List 2-4 references with name, title, company, and contact
- End with: "More references are available upon request."
- **Do not attach reference letters** - employers typically contact references directly

### HTML special characters (important)

Far fewer traps than LaTeX, but three still matter:

- **`&` must be written `&amp;`** in text content. A bare `&` followed by a word and a
  semicolon can be parsed as an entity and silently mangle the text — `R&D; team` is the
  classic case. Employer names like `Bouygues & Cie` need escaping.
- **`<` and `>` must be `&lt;` / `&gt;`.** A bullet containing `latency < 200ms` written
  raw opens a tag: the rest of the line disappears from the render with no error at all.
  This is the HTML equivalent of LaTeX's silent `%` truncation — same failure shape, same
  place (quantified achievement bullets), so check every comparison operator.
- **Accented characters need no escaping** — the file is UTF-8 and declares
  `<meta charset="utf-8">`. Write `Développeur`, not `D&eacute;veloppeur`; entities survive
  the render but muddy the extracted text layer an ATS reads.

Unlike LaTeX, an unbalanced tag does **not** fail the build: Chromium repairs the DOM and
renders something. **The render succeeding is not evidence the markup is right** — this is
exactly why reading the screenshot and the extracted text is mandatory rather than optional.

### Fixing page-break problems

The template already carries the two rules that matter, so a break problem usually means
the CSS was edited rather than that a fix is missing:

- **`break-inside: avoid` on `.entry`** keeps a job title with its bullets — the HTML
  equivalent of LaTeX's `\needspace{5\baselineskip}`. If a title orphans from its bullets,
  check that the content is genuinely inside a `.entry` div.
- **`break-after: avoid` on `h2`** stops a section heading being stranded at the foot of a
  page.

For a near-miss overflow, use the density knobs from the manifest rather than adding
one-off spacing hacks. `tools/render_pdf.py` gives an exact page count, so tune against a
measurement.

## ATS Parseability

Most employers run CVs through an ATS before a human sees them, and the ATS reads the PDF's embedded **text layer**, not the rendered page. A CV can pass visual inspection and still extract as garbage. After the layout passes the compile-and-inspect loop, verify the text layer:

```bash
python tools/verify_pdf.py cv/main_<company>_<role>.pdf --dump-text cv/main_<company>_<role>.txt
```

Extraction tries **pypdf** first (`pip install pypdf`, BSD license), then Poppler `pdftotext`. If a fallback still uses `pdftotext -layout`, it must also pass `-enc UTF-8`: Xpdf-based builds default to Latin-1, which makes every non-ASCII character in a perfectly good CV read back as a replacement character. If neither extractor is available, skip the mechanical check with a warning and rely on the visual PDF read for keyword coverage.

What to check in the extraction:

- **Contact details as literal text.** The stock template's fontawesome contact icons extract as glyph names (`MOBILE-ALT`, `Envelope`) - harmless noise, because the actual address and number are printed beside them. The failure mode is a contact detail carried *only* by an icon or a hyperlink (like the `LinkedIn` link text, whose URL is not in the text layer): invisible to an ATS. The email address must always appear as printed text.
- **No garbled output.** `(cid:NNN)` markers or `�` characters mean a font is embedded without a Unicode mapping - an ATS sees the same garbage. This shows up with unusual embedded fonts; the `html-monocolonne` template uses a system font stack, which extracts cleanly.
- **Reading order.** The stock banking style is single-column, so extraction order matches visual order. Custom templates (via `/add-template`) with sidebars or multi-column layouts can interleave unrelated lines; if extraction order is scrambled, the user is trading ATS compatibility for looks and should be told.
- **Keyword coverage.** Match the posting's required/preferred terms against the extracted text, in the posting's language. Prefer the posting's exact term over a synonym when it is truthfully applicable - ATS matching is often literal. Never add a keyword the profile does not support.

### Date fields must be ASCII ranges (confirmed ATS import failure)

This one is worth knowing about because it fails **silently**. A CV that passes every other check in this section - clean extraction, no `(cid:)` markers, contact details intact, correct reading order - can still have its dates dropped on import. In a real Workday resume import, a CV built from this template lost the end date of a short contract role and failed to import **any** education entry at all, forcing manual re-entry. Nothing about the PDF or its text layer looked wrong.

Two independent causes, both easy to avoid:

1. **Use an ASCII hyphen (`-`, U+002D) in every `.dates` value — never an en-dash (`–`, U+2013).** Many parsers split date ranges only on an ASCII hyphen and see no range at all in `2016–2024`. HTML does not ligature anything, so unlike LaTeX this cannot happen by accident — but it happens easily by **copy-paste**, since word processors and web pages are full of real en-dashes, and the two are visually near-identical.

   ```html
   <span class="dates">2016 - 2024</span>   <!-- parses -->
   <span class="dates">2016 – 2024</span>   <!-- en-dash, may not -->
   ```

   This applies to the **`.dates` values only**. An en-dash stays correct in prose, for example a numeric range like `EUR 600k–1M`.

   Grep for it before shipping: `grep -n '–' cv/main_<company>_<role>.html`

2. **A bare single year gives the parser no end date.** A short contract, mandate or internship written as `<span class="dates">2016</span>` imports as a start date with nothing to close it. Use an explicit range, with months where the role ran under a year:

   ```html
   <span class="dates">Mar 2016 - Jul 2016</span>
   ```

   Where a genuine range exists, use it even when a single year would be factually accurate - a degree written `1995` is true but imports worse than `1992-1995`. Do not invent a start date you do not have; a lone graduation year is fine, just expect it to be typed in by hand.

**Add this to the step 5d checks**: after extracting the text layer, confirm every experience entry shows a start *and* an end separated by an ASCII hyphen. Because the failure is silent and invisible in the PDF, the candidate otherwise discovers it only while filling in the application form.

## Page Budget - Hard 2-Page Limit

The CV **must** fit on exactly 2 pages when compiled. Use these content limits as a guide:

| Section | Max budget |
|---------|-----------|
| Profile statement | 3-4 lines |
| Skills | 5 items, each 1-2 lines |
| Most recent role | 4-5 bullets |
| Previous role | 2-3 bullets |
| Older roles | 2 bullets (1 line each) |
| Education | 2-3 entries |
| Publications | 2-3 entries |
| Awards | 3 entries, single line each |
| References | "Available upon request." (single line) |

**If in doubt, cut rather than squeeze.** The density knobs absorb a few lines; pushing them past the floors documented in the manifest makes the CV look cramped, and a cramped CV reads worse than a shorter one.

## Relevance-weighted cutting (the right way to shrink a CV)

**Cut by signal, not by section.** Static priority lists ("remove oldest education first, then shorten the earliest role...") are wrong when a relevant "lower-priority" item is competing with an irrelevant "higher-priority" item. An older-role bullet that speaks directly to the posting is worth more than a recent-role bullet that does not.

For every candidate line, score three things:

1. **Relevance to THIS posting** — does the line hit a named tool, keyword, or stated responsibility in the job ad?
2. **Uniqueness** — is it the only place this claim appears, or is it duplicated elsewhere in the CV?
3. **Narrative load** — does the cover letter depend on it? If cutting the line would force you to rewrite a cover-letter paragraph, it is load-bearing.

Cut the lowest-total-score line first, regardless of which section it sits in.

### Practical order of cuts (easiest → last resort)

1. **Redundancy.** If an achievement appears in both Core Competencies AND a role bullet, the Core Competencies version is usually the cleaner cut (the experience bullet is more concrete evidence).
2. **Profile-statement fluff.** A sentence that just restates what Publications or Skills will show. ("Peer-reviewed publications on X..." is already a Publications entry — profile can claim it once and stop.)
3. **Low-relevance experience bullets.** A bullet about work that does not touch posting keywords, wherever it sits. This cuts across sections before touching the structural list.
4. **Low-relevance supporting content.** An older-role bullet that does not speak to the target role. A certification that does not touch the posting's stack. A language entry that can be condensed to one line.
5. **Low-relevance publications.** Keep 1-2 publications that best match the posting. Cut the rest before touching experience bullets.
6. **Last-resort structural cuts.** Oldest education entry, tightening an older role to 2 bullets, collapsing Certifications into a single line. These only happen if the relevance-weighted cuts above have already been exhausted.

### Pitfalls to avoid

- Do not mechanically cut from the bottom of a static section list without checking relevance. "Cut the oldest role first" is wrong if that role is literally about the skill the posting asks for.
- Do not cut the one concrete example the cover letter leans on. Relevance is measured against the cover letter you wrote, not just the job posting — interviewers will have read both.
- Do not cut to fit if the fit is borderline. For a near-miss, use the density knobs in the manifest first — `tools/render_pdf.py` reports the exact overflow, so tune against a measurement rather than guessing. Reserve content cuts for genuine overflow.

## Recommended Section Order

The section order varies by role type:

**For technical / data science / ML roles:**
1. Profile statement / elevator pitch
2. Core competencies / Skills
3. Professional Experience (reverse chronological)
4. Education (reverse chronological)
5. Languages
6. Publications & Awards
7. References

**For domain-specific / specialist roles:**
1. Profile statement / elevator pitch
2. Core competencies / Skills
3. Education (reverse chronological) - credentials are a key qualifier
4. Professional Experience (reverse chronological)
5. Publications & Awards
6. References
