---
framework_version: 1.0.0
---

# Behavioral Profile

<!-- /setup Path A, 2026-09-02. The only source available was documents/cv/, which supports
     exactly two adjectives. No LinkedIn "About" text, no reference letters, no formal
     assessment. This file is therefore left deliberately sparse: an invented behavioural
     profile is worse than an absent one, because /apply would draft confident claims about
     how Aurélien works that no source backs. -->

## Status: established by direct interview (2026-09-03)

Sourced by asking Aurélien directly. The CV supported almost nothing here; everything below
comes from his own answers and is quoted or paraphrased closely. **Still not present:** any
formal assessment, a LinkedIn "About" text, or a reference letter — so this describes how he
reports working, which is the right basis for interview prep and culture-fit scoring, and is
not a validated psychometric profile.

## From the CV (self-described)
- **Rigoureux**, **motivé** *[CV profile statement — self-description]*

## What drains him
- **Repetition without progression.** Doing the same thing on a loop. This is, in his own
  framing, precisely why he wants out of continuous QA.
- **Work that turns out to be pointless — this one he flags emphatically.** His example:
  being put on a feature, then told two weeks later that it is cancelled. Wasted effort
  angers him far more than difficult effort.

> **Read this as a positive signal, not a fragility.** Someone who reacts strongly to
> cancelled work is someone who cares whether the work ships. It argues for product
> companies and teams with clear priorities, and against organisations known for churn,
> shifting roadmaps, or building things nobody asked for.

## Where he does his best work
- **Autonomy** — it is what he has always been given, and he believes it is where he
  excels. The DGFIP model is his reference: own the feature, deliver solo, someone reviews
  behind you.
- **But with two explicit corrections he raised himself, which matter for job selection:**
  1. **He wants a minimum of actual onboarding/training.** Being dropped in with nothing is
     not what he is asking for, even though he can survive it.
  2. **He wants to work more within a team.** For two years at DEKRA everything was solo —
     the test automation alone, and the roughly one-third of his time on development was
     features he had to build on his own, separately. He has had enough of that.

> **This is the sharpest culture-fit criterion in the profile.** A posting that sells
> "grande autonomie, seul sur ton périmètre" is describing the thing he is leaving, however
> well he would perform in it. A posting offering a team, code review, mentoring or a
> technical referent is a genuine draw — weight it accordingly, and say so plainly in
> `/rank` summaries.

## How he handles being stuck
- **Digs alone, for a good while, on purpose.** He frames the searching itself as how he
  learns an unfamiliar tool or application — the struggle is the onboarding. He asks only
  when he genuinely cannot find it.
- On something **urgent** he thinks he would ask quickly — and he was careful to add that
  **he has not actually had that situation yet.**

> Keep that caveat when using this in interview prep. It is his own honest hedge, and
> repeating it verbatim reads as self-awareness. Converting it into a confident "I escalate
> quickly under pressure" would be a claim he explicitly declined to make.

## Weakly inferable from the CV's factual content
- Kept test automation across two different employers — a consistent interest rather than
  an assignment. *[Inferred from the employment record]*
- Roughly four years of continuous work-study alongside formal study — sustained parallel
  commitments. *[Inferred from the employment record]*

## STAR material — from direct interview (2026-09-03)

<!-- Sourced by asking Aurélien directly, not inferred. Figures are recorded with the
     caveats he gave them; do not round, extrapolate, or drop the caveats. -->

### 1. Building a test chain on untestable legacy code — DEKRA
**Type:** autonomy, problem-solving, working without a safety net. **The flagship example.**

- **Situation.** DEKRA, legacy applications StarFleet and Lineos. No automated
  non-regression testing existed. He had moved through the Facilitation team, then the
  Legacy team.
- **Task.** Build the automated non-regression chain from nothing, alone.
- **Obstacle (his own words, the thing that could have sunk it):** **the legacy code
  itself.** The applications were not testable as they stood — no stable selectors, no
  test environment, unpredictable data. **He had to make the ground workable before he
  could test anything at all.** That preliminary work is the real engineering story here,
  and it is a *development* problem, not a QA one.
- **Action.** Chose and built the stack unaided: Robot Framework, Selenium, Python, Azure
  DevOps — tooling, conventions and pipeline all his.
- **Result.** **Around twenty regressions caught before production.**

> **Two honesty constraints on this example, from Aurélien directly:**
> 1. "Une vingtaine" is his own approximation. Write it as "une vingtaine" / "around
>    twenty" — never a precise figure, never rounded up.
> 2. **Do not claim a time-saving number.** He was explicit: the manual baseline depends
>    entirely on who runs it — a tester with twenty years' experience and one with a
>    year are not comparable. Any "X% faster" claim here would be invented. Coverage and
>    test-count figures are similarly unstable for the same reason.

**Best used for:** "tell me about a time you worked without guidance", "a technical
obstacle you overcame", "how do you approach a codebase you don't know". Frame the
autonomy and the make-it-testable work; the testing is the medium, not the point.

### 2. Tax/deliberations application — DGFIP, ESI de Bordeaux
**Type:** the development flagship. **Lead with this one on web-development postings.**

- **Situation.** First apprenticeship year at the DGFIP's ESI de Bordeaux (April 2023 –
  August 2024). An internal application managing **taxes and délibérations** — including
  the **taxe de séjour, under urgent demand for the Olympic Games**. Real public-service
  users, a real deadline, and a subject where being wrong is expensive.
- **Task.** Deliver features across **a very large part of the application, front and
  back** — Vue.js on the front, Java behind it.
- **Action.**
  - Owned features end to end: given a functional need, he handled it **solo** through to
    delivery, with code review behind him but no hand-holding.
  - First real experience of an Agile team — sprints, dailies, review — which is where he
    says he actually learned the working craft of the job.
  - Worked through genuine technical difficulty rather than routine ticket-clearing.
  - **Towards the end of that apprenticeship, discovered automated testing and wrote tests
    for the application himself.**
- **Result.** *(no metric offered — do not invent one. The strength of this example is
  scope and ownership, not a number.)*

> **Note this chronology — it changes the story that gets told.** Test automation was not
> assigned to him at DEKRA out of nowhere: **he found it himself, at the DGFIP, at the end
> of his first apprenticeship, on his own initiative**, and then carried it into a role
> where he built an entire chain from zero. That is a developer who reached for quality
> engineering because he saw the need — the exact opposite of someone pigeonholed into QA.
> **This is the single most useful framing in the whole profile for moving back toward
> development**, and it should surface in cover letters that need to explain the QA years.

**Best used for:** "tell me about a project you're proud of", "describe working in a team",
"a time you took initiative", "your front-end experience", "how do you handle a deadline".

> **Confidentiality, settled 2026-09-03:** naming the DGFIP, the functional domain (taxe de
> séjour, délibérations), the stack and his role in a CV, letter or interview is
> **explicitly fine** — it is normal CV practice, not a disclosure. Only publication of
> artefacts is barred (code, schemas, screenshots, internal documents, server names), the
> same rule as DEKRA. **Do not water this material down.**

## Weakly inferable from the CV's factual content
- Kept test automation across two different employers — a consistent interest rather than
  an assignment. *[Inferred from the employment record]*
- Roughly four years of continuous work-study alongside formal study — sustained parallel
  commitments. *[Inferred from the employment record]*

## STAR material — from direct interview (2026-09-03)

<!-- Sourced by asking Aurélien directly, not inferred. Figures are recorded with the
     caveats he gave them; do not round, extrapolate, or drop the caveats. -->

### 1. Building a test chain on untestable legacy code — DEKRA
**Type:** autonomy, problem-solving, working without a safety net. **The flagship example.**

- **Situation.** DEKRA, legacy applications StarFleet and Lineos. No automated
  non-regression testing existed. He had moved through the Facilitation team, then the
  Legacy team.
- **Task.** Build the automated non-regression chain from nothing, alone.
- **Obstacle (his own words, the thing that could have sunk it):** **the legacy code
  itself.** The applications were not testable as they stood — no stable selectors, no
  test environment, unpredictable data. **He had to make the ground workable before he
  could test anything at all.** That preliminary work is the real engineering story here,
  and it is a *development* problem, not a QA one.
- **Action.** Chose and built the stack unaided: Robot Framework, Selenium, Python, Azure
  DevOps — tooling, conventions and pipeline all his.
- **Result.** **Around twenty regressions caught before production.**

> **Two honesty constraints on this example, from Aurélien directly:**
> 1. "Une vingtaine" is his own approximation. Write it as "une vingtaine" / "around
>    twenty" — never a precise figure, never rounded up.
> 2. **Do not claim a time-saving number.** He was explicit: the manual baseline depends
>    entirely on who runs it — a tester with twenty years' experience and one with a
>    year are not comparable. Any "X% faster" claim here would be invented. Coverage and
>    test-count figures are similarly unstable for the same reason.

**Best used for:** "tell me about a time you worked without guidance", "a technical
obstacle you overcame", "how do you approach a codebase you don't know". Frame the
autonomy and the make-it-testable work; the testing is the medium, not the point.

### 2. Tax/deliberations application — DGFIP, ESI de Bordeaux
**Type:** the development flagship. **Lead with this one on web-development postings.**

- **Situation.** First apprenticeship year at the DGFIP's ESI de Bordeaux (April 2023 –
  August 2024). An internal application managing **taxes and délibérations** — including
  the **taxe de séjour, under urgent demand for the Olympic Games**. Real public-service
  users, a real deadline, and a subject where being wrong is expensive.
- **Task.** Deliver features across **a very large part of the application, front and
  back** — Vue.js on the front, Java behind it.
- **Action.**
  - Owned features end to end: given a functional need, he handled it **solo** through to
    delivery, with code review behind him but no hand-holding.
  - First real experience of an Agile team — sprints, dailies, review — which is where he
    says he actually learned the working craft of the job.
  - Worked through genuine technical difficulty rather than routine ticket-clearing.
  - **Towards the end of that apprenticeship, discovered automated testing and wrote tests
    for the application himself.**
- **Result.** *(no metric offered — do not invent one. The strength of this example is
  scope and ownership, not a number.)*

> **Note this chronology — it changes the story that gets told.** Test automation was not
> assigned to him at DEKRA out of nowhere: **he found it himself, at the DGFIP, at the end
> of his first apprenticeship, on his own initiative**, and then carried it into a role
> where he built an entire chain from zero. That is a developer who reached for quality
> engineering because he saw the need — the exact opposite of someone pigeonholed into QA.
> **This is the single most useful framing in the whole profile for moving back toward
> development**, and it should surface in cover letters that need to explain the QA years.

**Best used for:** "tell me about a project you're proud of", "describe working in a team",
"a time you took initiative", "your front-end experience", "how do you handle a deadline".

> **Open question for Aurélien:** the DEKRA confidentiality rule (StarFleet/Lineos never in
> published code) is recorded. **Does the same apply to the DGFIP work?** Naming "taxe de
> séjour / délibérations" in a CV or letter seems safe and is strong material — confirm
> before it is used, and assume the published-code prohibition applies there too until told
> otherwise.

## How to fill this in
Any one of these would populate the file properly:
1. A LinkedIn export placed in `documents/linkedin/` — the "About" section is the single best
   source, and `/setup` reads it automatically.
2. A reference letter in `documents/references/` — reference language is high-signal.
3. A formal assessment (PI, DISC, MBTI, StrengthsFinder), if one exists.
4. Answering directly: what environments do you thrive in? What drains you? How do you prefer
   to work in a team? How do you make decisions?

Until then, `/apply` should ask rather than assume on any behavioural or culture-fit question.
