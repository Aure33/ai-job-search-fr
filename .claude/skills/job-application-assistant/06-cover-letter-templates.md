---
framework_version: 1.0.2
---

# Cover Letter Templates and Tailoring Guide

<!-- BEGIN ACTIVE-TEMPLATE (managed by /add-template - do not edit by hand) -->
> ## Active cover-letter template: `html-monocolonne`
>
> - **Source extension:** `.html` (not `.tex`)
> - **Compile command:** `.venv/bin/python tools/render_pdf.py <file>.html <file>.pdf --pages 1`
> - **Engine:** Chromium headless via Playwright — **no fallback renderer**
> - **Template files:** `templates/cover-letter/html-monocolonne/`
> - **Manifest:** `templates/cover-letter/html-monocolonne/manifest.md`
> - **Page limit:** exactly 1
>
> `/apply` uses these values instead of anything in the stock guidance below. The
> `cover.cls` LaTeX toolchain this framework shipped with is **no longer in use**.
<!-- END ACTIVE-TEMPLATE -->

## Template: `html-monocolonne` (HTML + CSS → PDF via Chromium)

The letter is a **single self-contained `.html` file** — inline CSS, a system font stack,
no external resource. Copy
`templates/cover-letter/html-monocolonne/template.html` to
`cover_letters/cover_<company>_<role>.html` and fill its `[PLACEHOLDER]` tokens.

### French by default

The CV language for this profile is French, and cover letters match the posting's language.
For a French posting that means:

- **Salutation:** `Madame, Monsieur` when no name is known; `Madame Dupont` / `Monsieur
  Dupont` when the posting names someone.
- **Closing formula:** *"Je vous prie d'agréer, Madame, Monsieur, l'expression de mes
  salutations distinguées."*
- **Salutation and closing must agree.** If the salutation names a person, the closing
  repeats that exact form. Mismatching them is the single most common review finding on
  French cover letters.
- **Place and date:** `Bordeaux, le 3 septembre 2026`.

### Bullet lists

Lists inside `.body` inherit the body font, size and line-height by design. This is the
HTML answer to the worst defect of the LaTeX template this replaced, whose body-paragraph
macro could not wrap a list: moving the list outside it silently changed the bullet font.
Nothing needs doing here — just never give `.body ul` a font of its own.

## Compile-and-Inspect Loop (MANDATORY)

```bash
.venv/bin/python tools/render_pdf.py cover_letters/cover_<company>_<role>.html \
    cover_letters/cover_<company>_<role>.pdf --pages 1 \
    --screenshot cover_letters/cover_<company>_<role>.png
```

1. **Exactly 1 page, signature block included.** `--pages 1` enforces it: the renderer
   exits non-zero if the letter spills, so a two-page letter cannot pass silently.
2. **Read the PNG.** The closing formula and signature must sit with the body — `.closing`
   carries `break-inside: avoid`, so a split there means the CSS was edited.
3. **A letter that spills is too long, not too loose.** Cut a paragraph before touching the
   density knobs in the manifest. Four body paragraphs is the design target; five usually
   means the letter is repeating the CV.
4. **Clean up** the intermediate `.png`. Keep the `.html` and the `.pdf`.

If Chromium is missing, `render_pdf.py` exits **2** with the install command. There is
deliberately no second renderer.

## Document Structure

The template's body, in order. Every block is a `[PLACEHOLDER]` in
`templates/cover-letter/html-monocolonne/template.html`:

```html
<div class="sender">          <!-- name, city, phone, email, LinkedIn -->
<div class="recipient">       <!-- company, named recipient if known, city -->
<p class="place-date">        <!-- Bordeaux, le 3 septembre 2026 -->
<p class="subject">           <!-- Objet : Candidature au poste de ... -->
<div class="body">
  <p>[SALUTATION],</p>
  <p>[PARAGRAPH_1]</p>        <!-- the hook -->
  <p>[PARAGRAPH_2]</p>        <!-- strongest evidence, told as engineering -->
  <p>[PARAGRAPH_3]</p>        <!-- why this company, why this role -->
  <p>[PARAGRAPH_4]</p>        <!-- fit and what he is looking for; the ask -->
  <div class="closing">
    <p>[CLOSING_FORMULA]</p>
    <p class="signature">[FULL_NAME]</p>
  </div>
</div>
```

**Four body paragraphs is the design target.** A fifth is usually the letter repeating the
CV, which is what makes letters spill onto a second page.

### What goes in each paragraph, for this profile

- **`[PARAGRAPH_1]` — the hook. Default opening on a development posting: the QA
  chronology.** He found automated testing himself, on his own initiative, at the end of
  his first apprenticeship at the DGFIP, then carried it into DEKRA and built a whole chain
  from zero. That is a developer who reached for quality engineering, not someone
  pigeonholed into QA — and it is the strongest available answer to "why are you leaving
  testing". Open with it rather than defending later.
- **`[PARAGRAPH_2]` — the DEKRA story, told as a development problem.** The legacy
  applications were not testable as they stood; he had to give them stable selectors, a
  dedicated environment and controlled data *before* anything could be automated. That is
  what a lead developer listens to. The test chain is the outcome, not the subject.
- **`[PARAGRAPH_3]` — why this company.** Requires actual research, verified independently
  of the posting text.
- **`[PARAGRAPH_4]` — fit and the ask.** After two solo years he is looking for a
  constituted team with code review and someone to learn from; say so plainly, it reads as
  self-knowledge rather than weakness.

### Optional bullet list

A short list inside `.body` is fine when three concrete achievements carry more than a
paragraph would. It inherits the body font automatically — see the manifest.

## Tailoring Guidelines

### Salutation
- If you know the hiring manager's name: "Dear [First Last],"
- If you know the team: "Dear [Company] hiring team,"
- Generic: "Dear [Company]," (avoid "To whom it may concern")

### Length - Hard 1-Page Limit
- Target: 1 page including signature block
- Maximum: **never exceed 1 page**
- **Word budget: 250-300 words** of body text (not counting LaTeX markup). This is the safe maximum. 350 words will overflow.
- **Always count**: opening paragraph + bullet list paragraph + closing paragraph = 3 blocks. Add a 4th only if the others are short.
- When adding company-specific content, trim other content to compensate rather than adding net length

### Line Spacing
- Add `\usepackage{setspace}` and `\setstretch{1.0}` if the letter is long and needs to fit on one page
- Use `\vspace{.5cm}` between major sections for readability (only if space permits)

### Bullet Lists
- Put the list inside `.body` as a plain `<ul>`; it inherits the body font, size and line-height automatically, so bullets always match the surrounding text
- 3-5 bullets is ideal
- Start each bullet with bold label or action verb
- Use `\textbf{Label:}` for category-style bullets
- A bullet whose text begins with a literal `[` must be braced: `\item {[text]}`. Unbraced, LaTeX parses `[text]` as `\item`'s optional label and renders it off the left page edge, missing from the PDF text layer entirely

### LaTeX Special Characters
Escape these wherever they appear in body text:
- Ampersand: `\&` (company names: Brüel \& Kjær, H\&M) - unescaped, the compile fails loudly
- Percent: `\%` ("grew revenue 30\%") - unescaped, it does **not** fail: everything after the `%` on that line is silently eaten as a LaTeX comment
- Dollar: `\$`, hash: `\#`, underscore: `\_`
- Tilde: `\textasciitilde{}`, caret: `\textasciicircum{}`, backslash: `\textbackslash{}`

### Non-English Cover Letters
- Same template structure, just write content in the posting's language
- Adjust date format to local convention
- Adjust closing to local convention (e.g. "Med venlig hilsen," for Danish)

## Checklist Before Finalizing
- [ ] No em-dashes (use commas or periods instead)
- [ ] No cliches or empty filler
- [ ] Every claim backed by specific example
- [ ] Forward-looking framing: focuses on tasks you'll solve, not just past duties
- [ ] Motivation section references this specific company's mission/values
- [ ] Company name and role are correct throughout
- [ ] Date is current
- [ ] Fits on one page
- [ ] Language matches the job posting language
- [ ] Salutation is appropriate (named person if possible)
- [ ] Headline is engaging and specific, not generic

## Submission Guidelines (Best Practice)
- Submit only the documents the employer requests
- Export as PDF to preserve formatting
- Name files clearly: "[Your Name] CV" and "[Your Name] Cover Letter"
- Follow all employer instructions regarding anonymity or specific materials
