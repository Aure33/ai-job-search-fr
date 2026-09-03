# Revue des prompts — incohérences relevées

**LOT 4 du chantier de nuit. Rien n'est corrigé ici : c'est une liste.**

Passage en revue de `CLAUDE.md`, `.claude/commands/*.md`, les fichiers
`0X-*.md` et `job-scraper/SKILL.md` après les phases 2, 4, 5 et le chantier de
nuit. Classé par gravité : ce qui produirait un mauvais document ou une mauvaise
décision d'abord, la cosmétique ensuite.

---

## A. Ce qui casserait quelque chose

### A1. Sept prompts nomment encore des fichiers `.tex` que le dépôt ne contient plus

Le garde `test_prompts_carry_no_latex_instructions` cherche
`lualatex|xelatex|pdflatex|moderncv|cover\.cls|\\cventry|\\lettercontent`. Il ne
cherche **pas** `.tex` comme extension de fichier, donc ces occurrences sont
passées :

| Fichier | Ligne(s) | Ce qui est nommé |
|---|---|---|
| `.claude/commands/outcome.md` | 96, 117, 171 | `cv_draft.tex`, `cover_letter.tex`, et la recherche de repli `cv/main_<company>*.tex` |
| `.claude/commands/interview.md` | 26, 28 | idem, comme source des points de discussion d'entretien |
| `.claude/commands/reset.md` | 81, 269 | `cv/main_example.tex` présenté comme détenant les données personnelles |
| `.claude/skills/job-application-assistant/SKILL.md` | 33, 39 | crée `cv/main_<company>_<role>.tex` |
| `.claude/skills/job-application-assistant/08-application-forms.md` | 23, 82 | `cv/main_example.tex` comme source de véracité |
| `.claude/commands/setup.md` | 245, 375, 404 | met à jour `cv/main_example.tex`, « Your LaTeX CV template » |
| `documents/README.md` | 20, 21, 137, 139 | schéma d'archive avec `cv_draft.tex` / `cover_letter.tex` |

**Pourquoi c'est le plus grave de la liste.** `/outcome` cherche
`cv/main_<company>*.tex` pour archiver ce qui a été envoyé. Ce motif ne
correspondra à **aucun** fichier, et le prompt dit alors « skip with a note » :
l'archivage échouera silencieusement, et `/interview` n'aura ensuite ni CV ni
lettre à lire pour préparer un entretien. La chaîne se casse là où on ne
regarde pas — après l'envoi.

**Le plus insidieux** est `08-application-forms.md` : il désigne
`cv/main_example.tex` comme l'une des trois sources de l'audit de véracité. Ce
fichier n'existe plus (c'est `main_example.html`). Un audit dont une source est
absente ne dit pas qu'il est incomplet, il valide simplement moins.

**Suggestion de correction** : renommer en `.html` partout, et **étendre le
garde** à `main_example\.tex|cv_draft\.tex|cover_letter\.tex`.

### A2. `reset.md` affirme que `cv/main_example.tex` est hors du scope `profile`

Lignes 81 et 269. Le fichier a changé de nom **et** de rôle : `main_example.html`
est désormais explicitement l'une des trois sources de l'audit anti-fabrication.
Un utilisateur suivant `/reset` croirait avoir effacé ses données personnelles
alors qu'elles restent dans un fichier au nom différent de celui qu'on lui a
nommé.

### A3. `setup.md` décrit un état des portails qui n'est plus vrai

Ligne 336 : « The framework ships country-agnostic search CLIs
(`linkedin-search`, `freehire-search`, enabled by default) plus Danish portal
demos ». Il manque **France Travail** (source principale), **ats-careers-search**
et **adzuna-search**. Un `/setup` relancé décrirait donc le marché de l'emploi
d'Aurélien comme couvert par LinkedIn et freehire seulement.

Même problème, plus léger, dans `add-portal.md` ligne 3 : « The repo ships
worked examples (four Danish portals plus … `linkedin-search` and
`freehire-search`) » — `francetravail-search` est le meilleur exemple disponible
d'API JSON officielle et n'est pas cité.

### A4. La description du skill `job-scraper` ne mentionne pas la source principale

`job-scraper/SKILL.md` ligne 4 : « via installed portal-search CLIs (LinkedIn,
local job boards, and any skills added with /add-portal) ». C'est la description
que l'agent lit pour décider d'invoquer le skill. France Travail — qui fournit
l'essentiel du volume — n'y figure pas.

---

## B. Contradictions internes

### B1. `MISSION.md` phase 1 fige un compte de portails désormais faux

Ligne 29 : « `/scrape health` doit lister 4 portails désactivés et 2 actifs ».
Il y a maintenant **7 portails installés** : 4 désactivés (danois) + 1 désactivé
(adzuna, non testé) + 3 actifs (francetravail, linkedin, freehire) +
ats-careers-search actif mais non configuré. Le critère d'acceptation de la
phase 1 ne peut plus être satisfait littéralement.

### B2. `apply.md` contient une instruction auto-référentielle un peu bancale

Ligne 71 : « **This repository no longer has a LaTeX toolchain** — if you ever
find a `.tex` instruction in these prompts, it is a leftover and the
`ACTIVE-TEMPLATE` block wins. » C'est moi qui l'ai écrite, et elle fonctionne
comme un pansement : elle demande à l'agent de compenser au vol les incohérences
listées en A1 plutôt que de les corriger. Elle est utile en filet, mais elle ne
doit pas servir d'excuse pour laisser A1 en place.

### B3. Deux tableaux de bord coexistent sans que rien ne dise lequel utiliser

`/html-report` génère un fichier HTML statique depuis `job_search_tracker.csv`
et `documents/applications/`. `tools/dashboard/` sert désormais une page **vivante**
depuis les mêmes fichiers, avec en plus l'écriture des statuts.

Ils ne se contredisent pas — même source de vérité, ce qui était l'exigence — mais
**aucun des deux ne mentionne l'autre**. Un lecteur ne sait pas si le tableau de
bord remplace `/html-report`, le complète, ou le duplique. Ma lecture : le
tableau de bord est l'outil de travail quotidien, `/html-report` reste utile pour
produire un instantané partageable ou archivable. À écrire quelque part.

---

## C. Devenu obsolète ou inexact

### C1. `05-cv-templates.md` conserve un budget de contenu calibré pour deux pages

Section « Page Budget - Hard 2-Page Limit », inchangée : profil 3-4 lignes,
5 compétences, 4-5 puces sur le poste récent, 2-3 publications, 3 récompenses.
Or le CV cible d'Aurélien tient sur **une** page, et il n'a ni publication ni
récompense. Le budget est donc trop généreux d'environ une page et invite à
produire un document trop long avant que le rendu ne le refuse.

### C2. La section « Recommended Section Order » propose des ordres non pertinents

Même fichier : deux ordres proposés, « technical / data science / ML roles » et
« domain-specific / specialist roles », tous deux plaçant Publications et Awards.
Aucun ne correspond au profil, et le template `html-monocolonne` fixe déjà son
ordre. Section devenue décorative.

### C3. `04-job-evaluation.md` garde une porte d'éligibilité sans objet ici

La section « Eligibility Gate » traite citoyenneté, résidence permanente,
habilitations de sécurité et parrainage de visa. Aurélien est français et
candidate en France : cette porte ne se déclenchera jamais. Ce n'est pas faux,
c'est du prompt inutile en tête du fichier le plus lu de l'évaluation.

### C4. `apply.md` mentionne un outil de benchmark salarial probablement absent

L'étape 1 propose `python salary_lookup.py "<Company>" --json` avec une
dégradation propre si l'outil n'est pas configuré. Il n'y a pas de
`salary_data.json` dans le dépôt, donc le chemin dégradé est le seul jamais
emprunté. À confirmer : soit on alimente l'outil, soit on retire la mention.

---

## D. Cosmétique

- **D1.** `add-template.md` décrit encore `.tex` et `.typ` comme les extensions
  d'exemple (lignes 42, 61, 76, 99, 108), alors que `.html` est le format actif.
  Sans conséquence — la branche `.html` que j'ai ajoutée est complète — mais les
  exemples mènent par un format que le dépôt n'utilise plus.
- **D2.** `documents/README.md` conserve `.tex` dans son arborescence d'archive
  (A1) et devrait aussi accepter `.pdf` à côté du `.html`, puisque c'est le PDF
  qui est réellement envoyé.
- **D3.** Le titre LinkedIn enregistré dans `CLAUDE.md` — « Développeur Full
  Stack — Automatisation des tests » — mène par le QA, à l'opposé du
  positionnement cible. Déjà signalé en commentaire dans le fichier, Aurélien a
  dit s'en occuper lui-même. Rappelé ici pour mémoire, aucune action.

---

## Ce que je corrigerais en premier

**A1 seul justifie une passe**, parce qu'il casse `/outcome` puis `/interview`
en silence, après l'envoi d'une candidature — le moment où l'on regarde le
moins. Et il faut **étendre le garde en même temps**, sinon la même dérive
reviendra : le garde existant a laissé passer sept fichiers parce qu'il cherchait
des noms de moteurs LaTeX et pas des noms de fichiers.

A3 et A4 ensuite, qui sont deux lignes de description chacun.

Le reste peut attendre.
