---
framework_version: 1.1.1
---

# Candidate Profile

<!-- Populated by /setup (Path A) on 2026-09-02 from documents/cv/.
     Sole source: CV_Aurelien_Jesson-Daniel.html and its PDF render (identical content).
     No LinkedIn export, diplomas, references or past applications were available, so
     nothing here has been cross-referenced against a second document. -->

## Identity
- **Name:** Aurélien Jesson-Daniel
- **Location:** Bordeaux, France
- **Phone:** 06 41 56 22 40
- **Email:** aurejd33@gmail.com
- **LinkedIn:** https://www.linkedin.com/in/aurelien-jesson-daniel
- **GitHub:** https://github.com/Aure33 — **~95% of repositories are private.** A thin public
  profile here is not evidence of low activity; never read it that way, and never say so.
- **Status:** Apprentice full-stack developer at DEKRA (alternance since October 2024).
  The apprenticeship ends with the Mastère — which is exactly why the search targets a CDI
  starting early October 2026.
- **Target start date:** early October 2026
- **Constraints:** Bordeaux-based. No role more than 45 minutes' commute from Bordeaux
  unless it offers remote work.

### Personal data to omit — always
Never put any of these in a CV, cover letter, or application form, and never mention them
in a draft: **age or date of birth, photograph, marital/family situation, driving licence**
(the licence only if a posting explicitly requires it). Nothing here is a gap to explain;
these are simply not the employer's business, and a French CV is stronger without them.

### Languages

| Language | Level | Notes |
|----------|-------|-------|
| French | Native | |
| English | Professional working proficiency | As stated on the CV ("niveau professionnel"); no certification recorded |

## Positioning — read before drafting anything

**Target order: (1) web development, (2) applied AI / AI development, (3) test automation
and QA — last.** Two years of continuous QA is exactly what this search is meant to move
away from. He remains good at it and does not hide it; the tooling simply must not lead
with it.

Three rules follow, and they govern every CV, letter and shortlist:

1. **Test automation is the proof, not the title.** It belongs in experience bullets. It
   never appears in the CV title line, the headline, or the opening statement.
2. **The pitch is a developer who industrialises, tests and hardens what he ships** — not a
   QA engineer who also codes.
3. **The DEKRA headline fact is autonomy, not testing.** He built the automated
   non-regression test chain **from zero and alone** (Robot Framework, Selenium, Python,
   Azure DevOps) on legacy applications — StarFleet and Lineos — after moving through the
   Facilitation team and then the Legacy team, and he ran the load testing on Lineos.
   Frame that autonomy on a web-dev or AI posting just as readily as on a QA one: building
   a capability that did not exist, unaided, on unfamiliar legacy code, is the transferable
   claim.

**The AI bridge is real and documented** — Claude API integration, MCP, agents, and this
repository itself. Lead with it on AI postings rather than treating it as a curiosity.

> **Confidentiality — two halves, and the second matters as much as the first.**
> Applies equally to **DEKRA** (StarFleet, Lineos) and the **DGFIP** (taxe de séjour,
> délibérations).
>
> **Never in a public repository:** code, data schemas, screenshots, internal documents,
> server or environment names.
>
> **Explicitly fine in the CV, cover letters and interviews:** the employer's name, the
> functional domain, the stack, his role, and what he built. Describing a functional domain
> is normal CV practice, not a disclosure — **do not hedge, redact or genericise this
> material.** It is his strongest evidence and censoring it loses it for nothing.

## Education

| Degree | Period | Institution | Key Topics |
|--------|--------|-------------|------------|
| Mastère 2 — Expert en Développement Full Stack — **diplôme attendu septembre 2026** | 2024 – 2026 | Ynov Campus, Bordeaux | Full-stack development, taken under an apprenticeship contract with DEKRA. **Not yet awarded** — see the dated-fact note below |
| BUT Informatique — **obtenu** | 2021 – 2024 | IUT de Bordeaux — site de Gradignan | Computer science; final year under an apprenticeship contract with DGFIP |
| Baccalauréat STI2D — option SIN | 2021 | Lycée Alfred Kastler, Talence | Systèmes d'Information et Numérique |

## Professional Experience

### Développeur Full Stack — Alternance - DEKRA (October 2024 - present)
Bordeaux. Moved through the Facilitation team, then the Legacy team.
- **Built the automated non-regression test chain from zero, single-handed** — Robot
  Framework, Selenium, Python, Azure DevOps — on the legacy applications StarFleet and
  Lineos. Nothing existed before; the tooling, the conventions and the pipeline were all
  his. *(This is the strongest item in the whole profile: the sellable part is the
  autonomy and the from-nothing delivery, not the testing.)*
- Ran the load testing on Lineos
- Front-end and back-end web development

### Développeur Web — Stage puis alternance - DGFIP, ESI de Bordeaux (April 2023 - August 2024)
Bordeaux
- Front-end development in Vue.js, back-end in Java
- Automated tests with Selenium
- Worked in an Agile project team

### Employé de commerce - Carrefour City (summers 2021 & 2022)
Bordeaux
- Customer advice and relationship, listening and support
- Teamwork, shelf organisation and stock management

## Independent Projects
- **This job-search toolchain** — a France Travail API client (OAuth2 `client_credentials`
  with an on-disk token cache, client-side rate limiting, exponential backoff honouring
  `Retry-After`, 123 tests), plus the surrounding agent/skill workflow. Built with Claude
  Code. Concrete evidence for the AI-development track, and usable as a talking point on
  web-dev postings too.
- GitHub (https://github.com/Aure33) is ~95% private, so public activity understates the
  work considerably. `/expand` will find little there — that is expected, not a finding.

## Interests

*(from `cv/CV_Aurelien_Jesson-Daniel.html`, carried into `templates/cv/html-aurelien/` as
literal content per that template's manifest — recorded here so the Step 3 Grounding Audit
recognises them instead of flagging real personal facts as unfounded.)*
- Girondins de Bordeaux — supporter, matchs au stade
- Escalade
- Jeux vidéo

## Technical Skills

<!-- Ordered to match the Positioning section: development first, AI second, test
     automation third. It is the same set of skills either way, but the order of a list is
     itself a claim about identity, and a reader who skims sees whatever comes first. -->

### Web development *(the target)*
- **Front end:** React, Vue.js, Next.js
- **Back end:** Java, Node.js, C#, Symfony (PHP), SQL
- **Languages:** Java, JavaScript/TypeScript, Python, C#

### AI & LLM *(the bridge — lead with this on AI postings)*
- Claude API integration, MCP (Model Context Protocol), agent/skill design
- Demonstrated in this repository: an OAuth2 API client with token caching, rate limiting
  and a full test suite, built with agentic tooling

### Test automation *(deep capability — evidence, not job title)*
- **Robot Framework**, **Selenium**, **Playwright**, Python, Azure DevOps
- Built a non-regression test chain from zero, single-handed, on legacy applications
- Performance and load testing

### Methods & tools
- Git, Agile / Scrum, Azure DevOps

### Working knowledge (listed as "notions" on the CV — never claim as proficiency)
- PHP, Angular, VBA, TanStack

## Publications
*(none)*

## Awards
*(none recorded)*

## References
Available on request — no referee named on the CV.

## Career preferences
- **Contract:** CDI only.
- **Target start:** early October 2026.
- **Company type:** product companies, or ESN with a genuine product orientation.
- **Preferred stack:** JavaScript/TypeScript, Python, Java, applied AI. (QA automation is a
  capability he brings, not a role he is looking for — see Positioning above.)

## Deal-breakers
- No fixed-term contracts (CDD) and no temp work (intérim).
- No role more than 45 minutes from Bordeaux without remote work.
- No night on-call duty.
- **Salary floor: 33 000 € gross per year.** A posting whose stated range falls below this
  is filtered out automatically.

> **The salary floor is an internal evaluation threshold and nothing else.** It is **not**
> a target, and the figure must **never** appear in a CV, a cover letter, an application
> form, or any text sent to an employer. It exists so `/rank` can drop postings that are
> not worth the time — that is its only use.

## Dated facts — recheck rather than assume
<!-- Each of these has a known expiry. Do not silently carry a stale one into a draft. -->
- **Mastère 2 (Ynov): diploma expected September 2026, not yet awarded** as of 2026-09-03.
  Drafts must say "diplôme attendu septembre 2026", never "diplômé". **Flip this to
  "obtenu" only when Aurélien confirms it** — not on the calendar passing.
- The DEKRA apprenticeship ends with the Mastère; treat "present" as running to that point.

## Still missing
- No portfolio site (confirmed — none exists; do not look for one).
- Behavioural profile: being filled by direct interview, see `02-behavioral-profile.md`.
