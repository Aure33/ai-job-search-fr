# Search Queries for Job Scraper

Renseigné le 2026-09-04 pour Aurélien Jesson-Daniel — Bordeaux, France.

## Installed portal CLIs (primary for `/scrape`)

`/scrape` discovers every portal skill under `.agents/skills/*/SKILL.md` and runs its CLI
first. Six are installed: `francetravail-search` (primary source), `apec-search`,
`adzuna-search`, `freehire-search`, `linkedin-search`, `ats-careers-search`. Four Danish
demos ship disabled. You do **not** need a matching `site:` line below for a CLI to run —
the categories below map each priority tier to each portal's own flags.

The `site:` templates under "WebSearch fallback" are for portals with no CLI, a company
career page not in `ats-careers-search`'s board list, or a CLI that failed at runtime.

**Language scope: French only.** CV language is French (see `CLAUDE.md`'s Identity
section); the profile does not declare a second working language at professional level.
Queries below are written in French only — do not machine-translate them into English.

## Common parameters

Every category below combines with the same location and contract filters, mapped per
source:

| Parameter | Value | France Travail | APEC | Adzuna | freehire | LinkedIn | ats-careers |
|---|---|---|---|---|---|---|---|
| Lieu | Bordeaux, 30 km | `--location 33063 --distance 30` | `--departement 33` (pas de rayon, tout le département) | `--location Bordeaux --distance 30` | `--city Bordeaux` (facette, pas de rayon) | `--location "Bordeaux, France"` | `--location Bordeaux` |
| Contrat | CDI | `--contract CDI` | `--contract cdi` | `--contract cdi` (alias `permanent`) | pas de filtre contrat dédié — filtrer côté résultats | pas de filtre contrat dédié — filtrer côté résultats | pas de filtre — filtrer côté résultats |
| Fraîcheur | 14 jours | `--jobage 14` | **aucun filtre — l'APEC n'expose pas de date de fraîcheur en recherche**, filtrer côté résultats sur `date` | `--jobage 14` | `--jobage 14` | `--jobage 14` | `--jobage 14` |
| Code ROME | — | `--rome` **laissé vide, délibérément** — voir la note ci-dessous | n/a | n/a | n/a | n/a | n/a |

**`--rome` reste vide.** Les PME classent mal leurs offres dans le référentiel ROME ; un
filtre ROME écarte des offres pertinentes sans le signaler. Le ciblage se fait par
`--query`, jamais par `--rome`.

**Plafond de salaire pour l'APEC :** `--min-salary` n'est **volontairement pas** posé au
niveau de la recherche. Le plancher de 33 000 € est un deal-breaker évalué par `/rank` et
`/apply` sur le profil complet de l'offre (voir plus bas), pas un filtre de recherche — une
offre « A négocier » ou sans salaire affiché serait sinon écartée à tort par la CLI avant
même d'être vue.

**`ats-careers-search` n'a pas de liste d'entreprises configurée** (`cli/boards.json`
absent, gitignored par design). Tant qu'aucune entreprise n'y est ajoutée, ce portail
retourne une liste vide et sort en code 0 — ce n'est pas une panne, `/scrape` doit le
signaler comme « 0 résultat, aucune board configurée » et continuer.

## Query Categories

Ordre de priorité fixé par le positionnement (`CLAUDE.md` § Positioning) : développement
web d'abord, IA appliquée ensuite, test automation en filet de sécurité — jamais en tête.

### Priorité 1 — Développement web

Mots-clés : `développeur web`, `développeur full stack`, `développeur back-end`,
`développeur front-end`, `développeur JavaScript`, `développeur Python`, `développeur
Java`, `React`, `Vue.js`, `Node.js`, `TypeScript`, `Symfony`

```
# francetravail-search
bun run .agents/skills/francetravail-search/cli/src/cli.ts search \
  -q "développeur web,développeur full stack" -l 33063 --distance 30 --contract CDI --jobage 14 --limit 50
bun run .agents/skills/francetravail-search/cli/src/cli.ts search \
  -q "React,Vue.js,Node.js" -l 33063 --distance 30 --contract CDI --jobage 14 --limit 50
bun run .agents/skills/francetravail-search/cli/src/cli.ts search \
  -q "développeur Java,Symfony" -l 33063 --distance 30 --contract CDI --jobage 14 --limit 50

# apec-search
bun run .agents/skills/apec-search/cli/src/cli.ts search \
  -q "développeur web" -d 33 --contract cdi --limit 50

# adzuna-search
bun run .agents/skills/adzuna-search/cli/src/cli.ts search \
  -q "développeur full stack" -l Bordeaux --distance 30 --contract cdi --jobage 14 --limit 50

# freehire-search
bun run .agents/skills/freehire-search/cli/src/cli.ts search \
  -q "développeur" --city Bordeaux --category backend,frontend,fullstack --jobage 14 --limit 25 --no-description

# linkedin-search
bun run .agents/skills/linkedin-search/cli/src/cli.ts search \
  -q "développeur full stack" -l "Bordeaux, France" --jobage 14 --limit 25

# ats-careers-search (une fois boards.json peuplé)
bun run .agents/skills/ats-careers-search/cli/src/cli.ts search \
  -q "développeur" -l Bordeaux --jobage 14
```

### Priorité 2 — Développement IA / IA appliquée

Mots-clés : `développeur IA`, `ingénieur IA`, `IA générative`, `LLM`, `intégration API
IA`, `agents IA`, `MLOps`, `data engineer`

```
bun run .agents/skills/francetravail-search/cli/src/cli.ts search \
  -q "développeur IA,ingénieur IA" -l 33063 --distance 30 --contract CDI --jobage 14 --limit 50
bun run .agents/skills/francetravail-search/cli/src/cli.ts search \
  -q "IA générative,LLM" -l 33063 --distance 30 --contract CDI --jobage 14 --limit 50
bun run .agents/skills/francetravail-search/cli/src/cli.ts search \
  -q "MLOps,data engineer" -l 33063 --distance 30 --contract CDI --jobage 14 --limit 50

bun run .agents/skills/apec-search/cli/src/cli.ts search \
  -q "intelligence artificielle" -d 33 --contract cdi --limit 50

bun run .agents/skills/adzuna-search/cli/src/cli.ts search \
  -q "développeur IA,LLM" -l Bordeaux --distance 30 --contract cdi --jobage 14 --limit 50

bun run .agents/skills/freehire-search/cli/src/cli.ts search \
  -q "IA,machine learning" --city Bordeaux --category ml_ai --jobage 14 --limit 25 --no-description

bun run .agents/skills/linkedin-search/cli/src/cli.ts search \
  -q "développeur IA" -l "Bordeaux, France" --jobage 14 --limit 25

bun run .agents/skills/ats-careers-search/cli/src/cli.ts search \
  -q "IA,machine learning" -l Bordeaux --jobage 14
```

### Priorité 3 — QA / Test automation (filet de sécurité, jamais en tête)

**Ne jamais laisser cette catégorie tourner seule ni en premier.** Elle existe pour ne pas
perdre les offres où l'autonomie de test — la preuve la plus forte du profil — est le
critère de recherche de l'employeur, pas pour orienter la recherche vers du QA pur. Voir
`CLAUDE.md` § Positioning : « l'automatisation des tests est la preuve, jamais le titre ».

Mots-clés : `développeur QA`, `ingénieur test`, `SDET`, `test automatisé`,
`automatisation des tests`, `Robot Framework`, `Selenium`, `Cypress`, `Playwright`

```
bun run .agents/skills/francetravail-search/cli/src/cli.ts search \
  -q "développeur QA,ingénieur test" -l 33063 --distance 30 --contract CDI --jobage 14 --limit 50
bun run .agents/skills/francetravail-search/cli/src/cli.ts search \
  -q "test automatisé,automatisation des tests" -l 33063 --distance 30 --contract CDI --jobage 14 --limit 50

bun run .agents/skills/apec-search/cli/src/cli.ts search \
  -q "ingénieur test,SDET" -d 33 --contract cdi --limit 50

bun run .agents/skills/adzuna-search/cli/src/cli.ts search \
  -q "test automatisé,Selenium" -l Bordeaux --distance 30 --contract cdi --jobage 14 --limit 50

bun run .agents/skills/freehire-search/cli/src/cli.ts search \
  -q "QA,test automation" --city Bordeaux --category qa --jobage 14 --limit 25 --no-description

bun run .agents/skills/linkedin-search/cli/src/cli.ts search \
  -q "ingénieur test automatisé" -l "Bordeaux, France" --jobage 14 --limit 25

bun run .agents/skills/ats-careers-search/cli/src/cli.ts search \
  -q "QA,test" -l Bordeaux --jobage 14
```

## WebSearch fallback

Pour tout portail sans CLI, une entreprise absente de `ats-careers-search`'s
`boards.json`, ou une CLI qui échoue à l'exécution. Requêtes de la forme :

```
site:welcometothejungle.com "développeur full stack" Bordeaux
site:hellowork.com "développeur web" Bordeaux
"développeur" Bordeaux CDI -stage -alternance site:linkedin.com/jobs
```

Vérifier `robots.txt` et les CGU de tout site nouvellement ciblé avant d'y lancer des
requêtes répétées — voir `docs/sources-emploi.md` pour les sites déjà exclus
(Welcome to the Jungle, HelloWork, Talent.com : interdits par `robots.txt` ; Indeed :
refus documenté) et ne pas les recibler malgré leur présence dans cet exemple générique.

## Location Filter

- **Bordeaux et périphérie immédiate** — idéal, aucune contrainte
- **Métropole bordelaise (Mérignac, Pessac, Bègles, Talence, Le Bouscat, Cenon,
  Gradignan...)** — acceptable
- **Reste de la Gironde à moins de 45 min sans télétravail** — limite, à évaluer offre par
  offre selon la desserte réelle
- **Au-delà de 45 min sans option télétravail** — exclu (deal-breaker, `CLAUDE.md`)
- **Toute localisation, si télétravail total ou partiel proposé** — acceptable quelle que
  soit la distance

## Language Filter

CV et candidature en français uniquement. Une offre exigeant un niveau d'anglais
professionnel ou plus dans le poste lui-même (pas seulement "environnement
international") doit être signalée pour jugement — voir `04-job-evaluation.md`'s Language
Gate — mais n'est pas exclue d'office : le profil indique un anglais "professional working
proficiency".

## Date Filter

14 jours par défaut sur toutes les sources qui le supportent (voir tableau ci-dessus). Une
offre sans date déterminable est incluse et signalée "date inconnue" — sauf
`ats-careers-search`, dont la CLI exclut déjà côté client toute offre sans date.

## Deal-breakers appliqués après la recherche (par `/rank` et `/apply`, jamais par les CLI)

Ces critères ne sont **jamais** posés comme filtre de requête — ils dépendent du contenu
complet de l'offre, que seul `/rank`/`/apply` lit :

- **Plancher salarial 33 000 € brut annuel** — deal-breaker automatique. Seule l'APEC
  peut parfois l'évaluer avant lecture complète (`salaireTexte` en recherche) ; sur les
  autres sources, l'offre doit être ouverte.
- **Pas de CDD, pas d'intérim** — deal-breaker automatique.
- **Pas de trajet > 45 min sans télétravail** — deal-breaker automatique (voir Location
  Filter ci-dessus).
- **Pas d'astreinte de nuit** — deal-breaker automatique.
- **Signaux négatifs sur l'autonomie mal cadrée** : "seul sur ton périmètre", "tu seras LE
  référent", "création de poste", "tu structureras la pratique de zéro", "premier profil
  QA de l'équipe" — pénalisent le score, sans exclusion automatique (`04-job-evaluation.md`
  § Autonomie).
- **Signaux positifs** : équipe constituée, mentorat, revue de code, pair programming,
  onboarding structuré, "tu rejoins une squad de N développeurs" — valorisent le score.

## Adapting Queries

Si l'utilisateur précise un domaine (`/scrape data science`), sélectionner les requêtes de
la catégorie correspondante et générer 2-3 requêtes personnalisées supplémentaires pour ce
domaine, en respectant l'ordre de priorité ci-dessus.
