# Revue des prompts — incohérences relevées

**LOT 4 du chantier de nuit du 2026-09-02. Statut mis à jour le 2026-09-04 : la
liste d'origine ne contenait rien de corrigé — six points le sont maintenant,
marqués ✅ avec le commit. Le reste (B3, C1-C4, D1, D3) est toujours ouvert.**

Passage en revue de `CLAUDE.md`, `.claude/commands/*.md`, les fichiers
`0X-*.md` et `job-scraper/SKILL.md` après les phases 2, 4, 5 et le chantier de
nuit. Classé par gravité : ce qui produirait un mauvais document ou une mauvaise
décision d'abord, la cosmétique ensuite.

---

## A. Ce qui casserait quelque chose

### A1. ✅ CORRIGÉ (`ae1c9b1`) — Sept prompts nommaient encore des fichiers `.tex` que le dépôt ne contient plus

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

**Correction appliquée.** Renommé en `.html` partout. Le garde a été élargi bien
au-delà de la suggestion d'origine : `LATEX_FILENAMES` couvre désormais les
extensions et les motifs de chemin (`cv/main_*.tex`, `cv_draft.tex`, …), pas
seulement les trois littéraux proposés ici, et un test prouve qu'il se déclenche
sur la déclaration d'origine plutôt que de simplement passer sur des fichiers
déjà corrects. Il a immédiatement trouvé une huitième occurrence que cette
revue n'avait pas listée (`MISSION.md:230`).

**Trouvaille en creusant A1, plus grave que ce qui est décrit ici.** `.gitignore`
négociait encore `!cv/main_example.tex`, donc la règle `cv/main_*.*` ignorait
silencieusement `cv/main_example.html` — le fichier n'avait **jamais été
committé**. La phrase « un audit dont une source est absente valide simplement
moins », écrite plus bas dans ce document à propos d'un fichier mal nommé,
s'appliquait en réalité à un fichier absent d'un clone frais. Corrigé dans le
même commit.

### A2. ✅ CORRIGÉ (`ae1c9b1`) — `reset.md` affirmait que `cv/main_example.tex` était hors du scope `profile`

Lignes 81 et 269. Le fichier a changé de nom **et** de rôle : `main_example.html`
est désormais explicitement l'une des trois sources de l'audit anti-fabrication.
Un utilisateur suivant `/reset` croirait avoir effacé ses données personnelles
alors qu'elles restent dans un fichier au nom différent de celui qu'on lui a
nommé.

**Corrigé** avec le renommage A1 : `reset.md` nomme maintenant `cv/main_example.html`,
qui est le fichier réel.

### A3. ✅ CORRIGÉ (`ae1c9b1`) — `setup.md` décrivait un état des portails qui n'était plus vrai

Ligne 336 : « The framework ships country-agnostic search CLIs
(`linkedin-search`, `freehire-search`, enabled by default) plus Danish portal
demos ». Il manque **France Travail** (source principale), **ats-careers-search**
et **adzuna-search**. Un `/setup` relancé décrirait donc le marché de l'emploi
d'Aurélien comme couvert par LinkedIn et freehire seulement.

Même problème, plus léger, dans `add-portal.md` ligne 3 : « The repo ships
worked examples (four Danish portals plus … `linkedin-search` and
`freehire-search`) » — `francetravail-search` est le meilleur exemple disponible
d'API JSON officielle et n'est pas cité.

### A4. ✅ CORRIGÉ (`ae1c9b1`) — La description du skill `job-scraper` ne mentionnait pas la source principale

`job-scraper/SKILL.md` ligne 4 : « via installed portal-search CLIs (LinkedIn,
local job boards, and any skills added with /add-portal) ». C'est la description
que l'agent lit pour décider d'invoquer le skill. France Travail — qui fournit
l'essentiel du volume — n'y figure pas.

**Corrigé** : la description cite France Travail en tête, avant LinkedIn.

---

## B. Contradictions internes

### B1. ✅ CORRIGÉ (`ae1c9b1`) — `MISSION.md` phase 1 figeait un compte de portails désormais faux

Ligne 29 : « `/scrape health` doit lister 4 portails désactivés et 2 actifs ».
Il y a maintenant **7 portails installés** : 4 désactivés (danois) + 1 désactivé
(adzuna, non testé) + 3 actifs (francetravail, linkedin, freehire) +
ats-careers-search actif mais non configuré. Le critère d'acceptation de la
phase 1 ne peut plus être satisfait littéralement.

**Corrigé** : le critère renvoie maintenant vers `docs/sources-emploi.md` pour l'inventaire
courant plutôt que de figer un compte destiné à devenir faux à chaque skill ajouté.

### B2. Non corrigé, désormais un vrai filet — `apply.md` contient une instruction auto-référentielle

Ligne 71 : « **This repository no longer has a LaTeX toolchain** — if you ever
find a `.tex` instruction in these prompts, it is a leftover and the
`ACTIVE-TEMPLATE` block wins. » C'est moi qui l'ai écrite, et elle fonctionne
comme un pansement : elle demande à l'agent de compenser au vol les incohérences
listées en A1 plutôt que de les corriger. Elle est utile en filet, mais elle ne
doit pas servir d'excuse pour laisser A1 en place.

**Statut :** A1 étant corrigé, cette ligne n'est plus un pansement sur une plaie ouverte —
c'est un filet de sécurité légitime contre une régression future. Laissée telle quelle,
volontairement.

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
- **D2.** ✅ CORRIGÉ (`ae1c9b1`) — `documents/README.md` conservait `.tex` dans son
  arborescence d'archive (A1) et n'acceptait pas `.pdf` à côté du `.html`. Corrigé :
  l'arborescence liste `cv_draft.html` + `cv_draft.pdf` (« ...and the PDF actually
  sent »), de même pour la lettre.
- **D3.** Le titre LinkedIn enregistré dans `CLAUDE.md` — « Développeur Full
  Stack — Automatisation des tests » — mène par le QA, à l'opposé du
  positionnement cible. Déjà signalé en commentaire dans le fichier, Aurélien a
  dit s'en occuper lui-même. Rappelé ici pour mémoire, aucune action.

---

## Statut au 2026-09-04

**Fait : A1, A2, A3, A4, B1, D2.** Vérifié de bout en bout sur la candidature
OCTEK : `/apply` → tracker → archive → `/outcome` → `/interview` retrouve
maintenant les quatre documents (`cv_draft.html/.pdf`, `cover_letter.html/.pdf`).

**Toujours ouvert, par ordre d'utilité :**
- **B3** — les deux tableaux de bord (`/html-report` et `tools/dashboard/`) ne se
  renvoient toujours pas l'un à l'autre. Deux lignes à écrire quelque part.
- **C1-C4** — budget de contenu calibré pour deux pages, ordres de section
  non pertinents, porte d'éligibilité sans objet, outil de benchmark salarial
  probablement absent. Aucun ne casse rien, tous sont du bruit de prompt.
- **D1** — `add-template.md` garde `.tex`/`.typ` comme exemples ; sans
  conséquence, la branche `.html` est complète.
- **D3** — le titre LinkedIn, laissé à Aurélien par sa propre décision.

Rien dans cette liste ne bloque une candidature ; tout peut attendre une
prochaine passe de nettoyage de prompts.
