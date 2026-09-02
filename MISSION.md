## Phase 0 — Prérequis et état des lieux
 
1. Vérifie les prérequis et signale ce qui manque, avec la commande d'installation :
   - `python3 --version` (≥ 3.10)
   - `bun --version` (runtime des CLI de portails)
   - `node --version`
   - `git remote -v` (et confirme que le dépôt est privé)
2. Installe les dépendances des CLI existantes :
```bash
   for tool in linkedin-search freehire-search; do (cd .agents/skills/$tool/cli && bun install); done
```
3. Lis et résume-moi en 10 lignes max : `CLAUDE.md`, `.claude/commands/apply.md`,
   `.claude/skills/job-scraper/SKILL.md`, `.claude/commands/add-portal.md`,
   `.claude/commands/add-template.md`. Je veux savoir ce que tu vas devoir modifier.
---
 
## Phase 1 — Désactiver les portails danois
 
Les 4 portails danois sont inutiles pour moi. Ne les supprime pas (ils servent de référence
d'implémentation), **désactive-les** :
 
- Dans le frontmatter de `.agents/skills/jobindex-search/SKILL.md`,
  `jobnet-search/SKILL.md`, `jobbank-search/SKILL.md` et `jobdanmark-search/SKILL.md`,
  ajoute `enabled: false`.
- Vérifie dans `.claude/skills/job-scraper/SKILL.md` que le toggle `enabled` est bien honoré
  (il l'est normalement à l'étape 1b) et que `/scrape` les ignorera proprement.
- `linkedin-search` et `freehire-search` restent actifs : ils sont agnostiques du pays.
  Pour LinkedIn, garde le volume bas (usage strictement personnel).
Test : `/scrape health` doit lister 4 portails désactivés et 2 actifs, sans erreur.
 
---
 
## Phase 2 — Créer le skill `francetravail-search` (LE morceau important)
 
C'est la source principale : l'API officielle **Offres d'emploi v2** de France Travail est
gratuite, légale, temps réel, et agrège une grande partie du marché français — bien plus
rentable que de scraper 4 sites.
 
### 2.1 Vérification préalable
 
**Avant d'écrire du code**, ouvre la documentation officielle
(https://francetravail.io/data/api/offres-emploi, section « Rechercher par critères ») et
**confirme** : l'URL exacte du endpoint token (dont le paramètre `realm`), le nom exact des
scopes, l'URL du endpoint `search`, et la liste à jour des paramètres. Les valeurs ci-dessous
sont mon point de départ, pas une vérité : corrige-les si la doc dit autre chose, et
dis-moi ce que tu as corrigé.
 
### 2.2 Ce que je dois faire de mon côté
 
Rappelle-moi de créer un compte développeur gratuit sur https://francetravail.io, d'y créer
une application, d'y activer l'API « Offres d'emploi v2 », puis d'exporter :
 
```bash
export FRANCETRAVAIL_CLIENT_ID="..."
export FRANCETRAVAIL_CLIENT_SECRET="..."
```
 
### 2.3 Spécification technique
 
**Authentification** — OAuth2 `client_credentials` :
 
- `POST https://entreprise.francetravail.fr/connexion/oauth2/access_token?realm=%2Fpartenaire`
- Body `application/x-www-form-urlencoded` :
  `grant_type=client_credentials`, `client_id`, `client_secret`,
  `scope=api_offresdemploiv2 o2dsoffre`
- Le token est valable **1499 s (~25 min, `expires_in`)** : **mets-le en cache** dans un fichier
  temporaire hors du repo (jamais commité) et rafraîchis-le seulement à expiration ou sur 401.

> Vérifié le 2026-09-02 contre la doc officielle (fiche technique v24.0, modifiée le 2026-03-20),
> lue via l'API CMS `https://francetravail.io/api-peio/v2/pages/page?slug=data/api/offres-emploi`
> (le portail est une SPA Angular que le fetch simple ne rend pas). Le `realm` est validé côté
> serveur : `realm=%2Fbogusrealm` renvoie `{"code":400,"message":"Invalid realm"}`.

**Endpoints** :

- Recherche : `GET https://api.francetravail.io/partenaire/offresdemploi/v2/offres/search`
- Détail : `GET https://api.francetravail.io/partenaire/offresdemploi/v2/offres/{id}`
- Référentiels : `GET https://api.francetravail.io/partenaire/offresdemploi/v2/referentiel/{codeReferentiel}`
  (source autoritative des codes ROME / types de contrat — à préférer au câblage en dur)
- Header `Authorization: Bearer <token>`
- **`200`** quand le total tient dans une requête ; **`206 Partial Content`** seulement quand le
  total dépasse le maximum renvoyable ou dépasse 150. Un client qui n'accepte que `206` casse sur
  les petits jeux de résultats. Lire `Content-Range: offres p-d/t` pour le total réel.
- **`204`** = zéro résultat. Documenté sur le *détail* uniquement ; traité comme zéro résultat sur
  `search` aussi, par prudence (non confirmable sans identifiants).
- `400` + header `Accept-Range: 150` quand le `range` demandé est trop large.

**Paramètres de recherche à mapper** :

| Paramètre API | Cardinalité | Usage pour moi |
|---|---|---|
| `motsCles` | 0..7 | mots-clés de `search-queries.md` (virgule = ET). Chaque mot-clé fait 2 à 99 caractères. **Cherche aussi dans le code ROME, le libellé ROME, les compétences, les domaines de formation et les permis** — pas seulement l'intitulé, donc plus de bruit qu'attendu |
| `commune` | 0..5 | code INSEE — **Bordeaux = `33063`** |
| `distance` | 0..1 | rayon en km. **Défaut API = `10`**, donc passer `30` explicitement. `distance=0` = commune seule. Le moteur remonte en réalité jusqu'à **+30 % du rayon demandé** |
| `departement` | 0..5 | `33` (Gironde) en alternative à commune+distance |
| `typeContrat` | 0..10 | `CDI` |
| `minCreationDate` / `maxCreationDate` | 0..1 | ISO-8601 `YYYY-MM-DDTHH:MM:SSZ`, **obligatoirement par paire**. **Seul chemin implémenté pour `--jobage`** |
| `codeROME` | 0..20 | flag exposé mais **vide par défaut** — les PME classent mal leurs offres, un filtre ROME écarterait des offres pertinentes en silence. Le ciblage se fait par `motsCles`, le bruit est filtré par `/rank`. ROME 4.0 vérifié : `M1805` = **« Développeur / Développeuse informatique »** (le libellé « Études et développement informatique » est du ROME 3), `M1811` = Data engineer, `M1806` = Consultant fonctionnel SI, `M1803` = DSI. **Aucun code ROME dédié QA/test dans la famille M18xx** |
| `range` | 0..1 | `debut-fin`, **max 150 par appel**, `debut` ≤ 3000 et `fin` ≤ 3149 (plafond réel **3150**). Ne jamais paginer au-delà de **~300 résultats** par requête de scrape |
| `sort` | 0..1 | **`1` par défaut** = date de création décroissante — le bon tri pour un scraper |

**Exposés en SORTIE uniquement, jamais en filtre** (une alternance compte comme expérience ;
filtrer couperait des offres pertinentes) : `experienceExigence` (`D` débutant accepté / `S`
souhaitée / `E` exigée), `tempsPlein`, `salaireMin`.

**Non exposés** : `natureContrat` (l'opérateur entre `typeContrat` et `natureContrat` est un
**OU**, pas un ET — les combiner élargit la recherche au lieu de la restreindre) ;
`inclureLimitrophes` (Bordeaux est loin des limites de la Gironde, `commune=33063` + `distance=30`
suffit) ; `publieeDepuis` (`1`,`3`,`7`,`14`,`31` — alternative connue, documentée dans
`url-reference.md`, **sans code associé** : deux chemins pour `--jobage` = deux fois plus de bugs
pour un gain nul).

### 2.4 Structure à générer
 
Utilise `/add-portal` si la commande accepte une API JSON ; sinon scaffolde à la main en
**copiant l'architecture de `.agents/skills/linkedin-search/`** (c'est l'exemple canonique
zéro-dépendance). Arborescence attendue :
 
```
.agents/skills/francetravail-search/
├── SKILL.md              # frontmatter: name, version, description (déclencheurs FR + EN), context: fork, allowed-tools
├── url-reference.md      # doc des endpoints, params, quirks (206/204/Content-Range), SANS aucun secret
└── cli/
    ├── package.json
    ├── tsconfig.json
    ├── README.md
    ├── src/
    │   ├── cli.ts        # parsing des args, help, dispatch
    │   ├── auth.ts       # OAuth2 + cache token
    │   ├── helpers.ts    # fetch + backoff exponentiel avec jitter, normalisation
    │   └── commands/
    │       ├── search.ts
    │       └── detail.ts
    └── tests/            # tests bun : parsing, contrat CLI, backoff, credentials manquants
```
 
### 2.5 Contrat de portail à respecter à la lettre
 
Le skill doit être interchangeable avec les autres pour que `/scrape` le pilote sans
modification :
 
- **Commandes** : `search` et `detail <id|url>`
- **Flags** : `--query`/`-q`, `--location`/`-l`, `--jobage <jours>`, `--page <n>` (1-indexé),
  `--limit <n>`, `--format json|table|plain` (défaut `json`)
- **Sortie JSON** : `{ "meta": { "count": n, "page": n, "total": n }, "results": [...] }`,
  chaque résultat portant **au minimum** `id`, `title`, `company`, `location`, `date`, `url`
  (valeur manquante = `null`, jamais de clé absente)
- **Mapping** : `intitule`→`title`, `entreprise.nom`→`company`, `lieuTravail.libelle`→`location`,
  `dateCreation`→`date`, `id`→`id`. Expose aussi `contractType`, `description`, `salaire`,
  `experienceLibelle` dans la sortie `detail`.
- **`url` n'est JAMAIS `null`** : `origineOffre.urlOrigine` en premier, et si absent, repli
  déterministe sur `https://candidat.francetravail.fr/offres/recherche/detail/{id}`. `/apply` et
  `/rank` font un fetch sur ce champ — un `null` casse toute la chaîne en aval. **Ce repli doit
  être couvert par un test.**
- **`--jobage`** : converti en `minCreationDate`/`maxCreationDate` (paire ISO-8601). Filtrage
  exact côté serveur, donc **pas de refiltrage client** et pas de repli `publieeDepuis`.
- **Erreurs** : sur **stderr** uniquement, `{ "error": "...", "code": "..." }`, exit code `1`.
  Jamais d'erreur sur stdout. Code `MISSING_CREDENTIALS` si les variables d'env sont absentes,
  en nommant les variables à définir — pas de fallback en requête non authentifiée.
- **Réseau** : backoff exponentiel avec jitter sur 429/5xx (max ~6 tentatives), respect du header
  `Retry-After` sur 429 quand il est présent, User-Agent honnête
  (`Mozilla/5.0 (compatible; francetravail-cli/1.0)`), pas d'usurpation de navigateur.
- **Débit** : quota **observé à 10 appels/seconde** sur mon application francetravail.io (valeur
  propre au compte, pas une constante de l'API — la fiche technique n'annonce que
  `nombreAppelMax: 100`, sans unité). Le client reste à un plancher de 250 ms, soit 4 appels/s :
  la marge est délibérée, un quota horaire ou journalier invisible pouvant exister. Limiteur de
  débit côté client, **appels séquentiels, jamais de rafale parallèle**, en plus du backoff.
- **Dépendances runtime : zéro.** `bun` + `fetch` natif suffisent.
### 2.6 Tests d'acceptation de la phase
 
```bash
bun run .agents/skills/francetravail-search/cli/src/cli.ts search \
  --query "développeur web" --location 33063 --jobage 7 --limit 10 --format table
```
doit retourner de vraies offres bordelaises récentes. Puis :
```bash
bun run .agents/skills/francetravail-search/cli/src/cli.ts detail <id_d_une_offre>
```
doit renvoyer la description complète. Enfin, sans variables d'env définies, la CLI doit
sortir en code 1 avec `MISSING_CREDENTIALS` sur stderr.
 
---
 
## Phase 3 — Sources complémentaires — ⏸ DIFFÉRÉE

> **Différée le 2026-09-02, spec conservée intacte.** France Travail remonte 3228 offres
> sur la seule Gironde : le problème n'est pas la couverture des sources, c'est qu'aucune
> candidature n'est encore sortie du pipeline. Avec une prise de poste visée début octobre
> 2026, la priorité est une première candidature complète et crédible, pas une source de
> plus. Nouvel ordre : **phase 4 → phase 5 → phase 7**. Cette phase revient quand la
> machine tourne.
 
France Travail ne couvre pas tout : les startups et ESN tech publient beaucoup sur d'autres
canaux. Pour chacun des sites ci-dessous, dans cet ordre de priorité, lance `/add-portal` :
 
1. **Welcome to the Jungle** (`welcometothejungle.com`) — beaucoup de tech à Bordeaux
2. **HelloWork** (`hellowork.com`)
3. **APEC** (`apec.fr`) — offres cadres
Pour chacun : **commence par le `robots.txt` et les CGU**. Si l'accès automatisé est
interdit ou exige un compte, **n'implémente pas** — dis-le-moi et passe au suivant. Si une
API JSON publique existe derrière le site (regarde les appels XHR de la page de recherche),
privilégie-la au parsing HTML. Chaque skill généré respecte le même contrat qu'en 2.5.
 
Ne fais pas les trois d'un coup : un site, un test live, ma validation, puis le suivant.
 
---
 
## Phase 4 — Construire mon profil candidat
 
Lance `/setup` en mode import de CV, avec mon CV PDF que je place dans `documents/cv/`.
Complète ensuite le profil avec :
 
- **Deal-breakers** : pas de CDD ni d'intérim ; pas de poste à plus de 45 min de trajet de
  Bordeaux sans télétravail ; pas de mission d'astreinte de nuit.
- **Préférences** : CDI, prise de poste début octobre 2026, produit ou ESN orientée produit,
  stack Python / JS-TS / IA appliquée / QA automation.
- **`CV language: français`** dans la section Identity de `CLAUDE.md`.
- Lance ensuite `/expand` pour enrichir le profil depuis mes sources publiques (GitHub,
  portfolio) — demande-moi les URLs.
Montre-moi le profil généré et **attends ma correction** avant de continuer : tout le reste
en dépend.
 
---
 
## Phase 5 — Remplacer la chaîne LaTeX par du HTML/CSS → PDF
 
C'est le second gros chantier. Utilise `/add-template` pour enregistrer **deux** templates
(CV et lettre de motivation) qui remplacent `cv/main_example.tex` et `cover_letters/cover.cls`.
 
### 5.1 Chaîne de compilation
 
- Source : `.html` + CSS embarqué (fichier unique, autonome, aucune ressource externe —
  polices en `@font-face` locales ou pile système, images en data URI).
- Rendu PDF : **Chromium headless via Playwright** (`page.pdf({ format: 'A4', printBackground: true })`),
  avec `weasyprint` en solution de repli si Playwright n'est pas dispo.
- Mise en page imprimable : `@page { size: A4; margin: 15mm; }`, `-webkit-print-color-adjust: exact`,
  et des règles `break-inside: avoid` sur les blocs d'expérience.
### 5.1bis Mise en page : MONO-COLONNE, non négociable

Le CV actuel est à deux colonnes, et sa couche texte s'extrait **dans le désordre** :
`pypdf` sort « PROFIL / FORMATION / EXPÉRIENCE PROFESSIONNELLE » d'affilée, puis les
contenus mélangés entre la colonne latérale et le corps. Un ATS lit exactement ça.

Le template HTML que la machine remplit est donc **mono-colonne**, sans exception :
l'ordre du DOM doit être l'ordre de lecture, et l'extraction texte doit ressortir dans
cet ordre. Pas de `position: absolute`, pas de grille à deux colonnes pour le contenu,
pas de barre latérale portant de l'information (coordonnées, compétences et langues
descendent dans le flux principal).

Une version deux colonnes pourra exister séparément pour la remise en main propre, mais
elle ne sort pas de la chaîne `/apply` et n'est jamais le document envoyé via un
formulaire de candidature.

### 5.2 Contraintes de format
 
- **CV : 2 pages maximum.** Si ça déborde, applique la règle de coupe pondérée par la
  pertinence déjà décrite dans `.claude/skills/job-application-assistant/05-cv-templates.md`
  (couper d'abord les puces des postes anciens sans lien avec l'annonce).
- **Lettre : exactement 1 page.**
- Titres de section **en français** (`Compétences`, `Expérience professionnelle`, `Formation`,
  `Langues`, `Projets`) — vérifie ce point explicitement à chaque génération.
- Formule de politesse française pour la lettre.
### 5.3 Vérification ATS (à conserver absolument)
 
L'étape de vérification du repo doit continuer à tourner sur les PDF HTML :
 
1. Extraction de la couche texte (`pypdf`, ou `pdftotext` en repli) — un PDF dont le texte
   n'est pas extractible est **rejeté**.
2. Couverture des mots-clés requis/souhaités de l'annonce, en français, avec tableau de
   résultats.
3. Inspection visuelle du rendu (capture de page) : pas de texte tronqué, pas de veuve/orpheline
   grotesque, pas de débordement.
Adapte `.claude/commands/apply.md` et
`.claude/skills/job-application-assistant/05-cv-templates.md` + `06-cover-letter-templates.md`
pour qu'ils décrivent la chaîne HTML au lieu de LaTeX. **Supprime toute instruction LaTeX
résiduelle** : je ne veux plus voir un `\section{}` dans les prompts.
 
Test : génère un CV et une lettre de démonstration sur une offre réelle trouvée en phase 2,
compile, ouvre les PDF, et montre-moi le résultat.
 
---
 
## Phase 6 — Configurer les requêtes de recherche
 
Réécris `.claude/skills/job-scraper/search-queries.md` pour mon marché. Catégories, par
ordre de priorité — **ordre corrigé le 2026-09-02, il remplace celui donné initialement** :

1. **Développement web** (priorité 1) : `développeur web`, `développeur full stack`,
   `développeur back-end`, `développeur front-end`, `React`, `Vue.js`, `Node.js`, `Java`,
   `Python`, `Symfony`, `TypeScript`
2. **Développement IA / IA appliquée** (priorité 2) : `développeur IA`, `ingénieur IA`,
   `IA générative`, `LLM`, `intégration API IA`, `machine learning`
3. **Test automation / QA** (priorité 3, **filet de sécurité — à conserver, jamais en tête**) :
   `test automatisé`, `QA automation`, `ingénieur test`, `SDET`, `Robot Framework`,
   `Selenium`, `Cypress`, `Playwright`, `automatisation des tests`

> **Pourquoi cet ordre.** Je fais du QA en continu depuis deux ans et je veux en sortir. Je
> reste bon dans ce domaine et je ne le cache pas, mais l'outil ne doit pas me pousser en
> priorité vers ces postes. La catégorie reste en 3ᵉ position, elle ne disparaît pas.

Pour chaque catégorie, indique le mapping vers les paramètres de chaque portail actif
(mots-clés France Travail, chaîne de recherche LinkedIn, etc.), avec `commune=33063`,
`distance=30`, `typeContrat=CDI`.
 
---
 
## Phase 7 — Test de bout en bout et livraison
 
1. `/scrape` complet → vérifie la déduplication et que `job_scraper/seen_jobs.json` se remplit.
2. `/rank` sur les résultats → shortlist classée avec forces/faiblesses honnêtes par offre.
3. `/apply <url d'une offre réelle>` → évaluation du fit, CV adapté, lettre, relecture par le
   second agent, PDF compilés, vérification ATS passée.

   **Pour une offre France Travail, `/apply` ne doit PAS fetcher la page web.** La commande
   `detail` de `francetravail-search` renvoie déjà la description complète, le salaire, le
   contrat, l'expérience exigée, les langues et les compétences — directement par l'API.
   `/apply` doit consommer cette sortie CLI. C'est plus rapide, insensible aux protections
   anti-bot, et ça supprime du workflow toute la classe de bugs « URL qui ne résout pas »
   héritée de l'upstream. Le champ `partnerUrl` (annonce d'origine chez l'employeur ou le
   job board relayeur, présent sur les offres `origineOffre=2`) reste le seul cas où un
   fetch web apporte quelque chose : il donne l'annonce complète de l'employeur, que
   `apply.md` préfère explicitement à une reprise d'agrégateur. `url` (permalien France
   Travail) n'a lui jamais besoin d'être fetché.
4. `/html-report` → le dashboard doit se générer sans erreur.
5. Lance la suite de tests du repo (`pytest` à la racine, `bun test` dans les CLI) : tout doit
   passer. Corrige les tests que tes modifications ont cassés — n'en supprime aucun.
6. Mets à jour le `README.md` du fork : sources françaises, chaîne HTML→PDF, variables
   d'environnement à définir, commandes disponibles.
7. Commit propre, par phase, sur une branche dédiée.
---
 
## Critères d'acceptation finaux
 
- [ ] `/scrape` remonte des offres CDI réelles sur Bordeaux via l'API France Travail
- [ ] Aucune dépendance LaTeX ne subsiste dans le repo ni dans les prompts
- [ ] `/apply` produit un CV (2 p. max) et une lettre (1 p.) en français, en PDF, à partir de
      templates HTML, avec vérification ATS réussie
- [ ] Aucun secret n'est présent dans un fichier tracké
- [ ] Les portails danois sont désactivés, pas supprimés
- [ ] La suite de tests passe intégralement
---
 
## Ce que je ne veux pas
 
- Que tu inventes une compétence, un projet ou une durée d'expérience que je n'ai pas
- Que tu candidates ou envoies quoi que ce soit automatiquement : tu **prépares**, je relis, j'envoie
- Que tu scrapes un site qui l'interdit, ou que tu contournes une authentification
- Que tu enchaînes les 7 phases sans t'arrêter : je valide chaque étape

---

## Pistes à évaluer plus tard (aucune action maintenant)

- **Extraire `francetravail-search` en dépôt public autonome.** Mes dépôts publics sont
  quasi inexistants alors que je vise des postes où le code visible compte. Ce skill ne
  contient aucune donnée personnelle et démontre OAuth2 avec cache de jeton, limitation de
  débit, backoff avec respect de `Retry-After`, et 123 tests. **Contrainte absolue si on le
  fait :** aucun code, nom d'application interne ni donnée client de DEKRA ne doit s'y
  trouver — `StarFleet` et `Lineos` peuvent être cités dans mon CV et mes lettres, jamais
  dans du code publié.
