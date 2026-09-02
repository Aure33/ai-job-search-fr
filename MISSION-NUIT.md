# Chantier de nuit — autonomie complète

Je vais dormir. Tu travailles seul jusqu'à épuisement de cette liste ou jusqu'à
l'arrêt de la machine. **Ne me pose aucune question** : quand tu hésites, note la
question dans le rapport final et prends la décision la plus conservatrice.

---

## Règles d'autonomie (à respecter sur tout ce document)

1. **Branche dédiée** : `nuit-2026-09-02`. Commit par sujet, message clair.
2. **Critère d'arrêt de chaque tâche** : `pytest` + `bun test` + `lint_skills`
   passent intégralement. Si une tâche casse un test que tu ne sais pas réparer,
   annule **cette tâche seule** (`git checkout -- <fichiers>`), note le blocage,
   passe à la suivante. **Ne laisse jamais le dépôt rouge.**
3. **Interdit de toucher** : `cv/main_example.html`, les templates de CV, et toute
   décision sur mon identité visuelle — l'inventaire du template attend ma
   validation. Rien de ce document n'en dépend.
4. **Interdit de décider à ma place** sur mon positionnement, le contenu de mon
   profil, mes deal-breakers ou mes prétentions. Note, ne tranche pas.
5. **Aucun secret en dur.** Toute source nécessitant une clé lit **uniquement**
   des variables d'environnement, documentées dans `.env.example` (jamais de
   vraie valeur). Aucune clé ne doit apparaître dans un fichier tracké.
6. **Aucun site dont le `robots.txt` ou les CGU interdisent l'accès automatisé.**
   Pas de contournement de protection anti-bot, pas de service payant de
   déblocage. En cas de doute : tu n'implémentes pas, tu documentes.
7. **Rapport final unique** au format : fait / bloqué / questions en attente /
   clés API à fournir.

Les lots sont dans l'ordre de priorité. Fais-les dans l'ordre. Si tu n'as le
temps que pour trois lots, ce seront les trois premiers.

---

# LOT 0 — Mécanique (rapide, faible risque)

1. **Césure** : `hyphens: none` dans le template de lettre de motivation. Ajoute
   à la vérification ATS un garde **bloquant** sur `U+2010`, `U+00AD` et `U+2011`
   dans la couche texte extraite — échec de génération, pas avertissement. Test
   de non-régression.
2. **Véracité** : retrouve la source de l'affirmation « santé, ferroviaire,
   industrie » sur OCTEK (annonce ou site officiel). Si aucune source vérifiable,
   note-le sans régénérer la lettre. Puis ajoute à `apply.md` la règle générale :
   **toute affirmation sur l'employeur doit être traçable à une source citée**, au
   même titre que les affirmations sur moi, avec vérification explicite avant
   livraison.
3. **Date de la lettre** : paramètre explicite, date du jour par défaut, avec un
   rappel affiché à la livraison précisant que la date est celle du rendu et non
   celle de l'envoi.
4. **Purge documentaire** (phase 7 point 6) : `README.md`, `SETUP.md`,
   `CONTRIBUTING.md`, `CHANGELOG.md` ne doivent plus mentionner LaTeX, lualatex,
   xelatex, moderncv, ni les portails danois comme sources actives. Décris la
   chaîne réelle. Étends le garde « aucun LaTeX résiduel » à ces fichiers.

---

# LOT 1 — Reconnaissance des sources d'offres (aucun code)

**Ne code rien dans ce lot.** Produis un fichier `docs/sources-emploi.md` : un
rapport de décision qui me dit, source par source, si c'est exploitable, comment,
et à quel coût.

## Sources à investiguer

Déjà en place, à ne pas réinvestiguer : **France Travail**, **LinkedIn**.

À investiguer :

1. **freehire.me** — déjà installé et actif. Teste-le sur une requête française
   réelle et dis-moi s'il couvre le marché français. Si non : `enabled: false`
   avec la raison écrite.
2. **Adzuna** — API développeur gratuite, couvre la France, agrège de nombreux
   sites. Priorité haute.
3. **Welcome to the Jungle** — beaucoup de tech à Bordeaux, et des offres qu'on
   ne trouve nulle part ailleurs. Vérifie si une API de recherche (type Algolia)
   alimente la page publique.
4. **APEC** — offres cadres. Vérifie l'existence d'une API JSON derrière la page
   de recherche.
5. **HelloWork** — parsing HTML probable. Évalue la fragilité.
6. **Jooble** — API partenaire, vérifie les conditions d'obtention.
7. **Talent.com**, **Cadremploi**, **Monster France** — évalue rapidement, ne
   t'acharne pas.
8. **Indeed** — je sais déjà qu'il n'y a plus de clé API publique et que le
   scraping est interdit par leurs conditions. **Documente ce refus** dans le
   rapport pour qu'on ne repose plus la question, et n'implémente rien.
9. **Les pages carrières via ATS** — Greenhouse, Lever, Teamtailor, Workable,
   Recruitee. Ces plateformes exposent des APIs publiques de board d'entreprise,
   sans clé. C'est le canal le moins encombré : les offres y apparaissent avant
   les agrégateurs. Traite-les comme **une source unique paramétrable par liste
   d'entreprises**, pas comme cinq sources.
10. **Une source de ton choix** que ta reconnaissance ferait émerger et que je
    n'ai pas listée, si elle est meilleure que l'une des précédentes.

## Pour chaque source, le rapport doit répondre à

| Champ | Contenu attendu |
|---|---|
| Accès | API officielle / API interne non documentée / parsing HTML / impossible |
| `robots.txt` | verdict sur les chemins concernés, cité |
| CGU | l'accès automatisé personnel est-il autorisé, interdit, ou non traité |
| Clé requise | oui/non, nom de la variable d'environnement proposée |
| URL d'inscription | **l'URL exacte où je dois aller créer le compte**, et ce qu'il faut y cocher |
| Coût | gratuit / quota / payant |
| Couverture Bordeaux | estimation du volume sur mes 3 catégories, mesurée si possible |
| Unicité | apporte-t-elle des offres que France Travail n'a pas, ou surtout des doublons |
| Effort | estimation en heures |
| Verdict | **implémenter maintenant / implémenter plus tard / ne pas implémenter** |

Termine le rapport par un **classement par rendement** : ce que tu implémenterais
en premier si tu n'avais qu'une journée, et pourquoi.

---

# LOT 2 — Tableau de bord local

Un site local où je consulte et gère les offres et les candidatures. C'est le lot
le plus utile pour moi : une source d'offres sans moyen de les passer en revue ne
sert à rien.

## Contraintes

- **Emplacement** : `tools/dashboard/`.
- **Zéro dépendance externe** : serveur en Python **bibliothèque standard
  uniquement** (`http.server`), front en HTML/CSS/JS vanilla dans un fichier.
  **Aucun CDN, aucune police distante, aucun appel réseau sortant** : la page
  contient mes données personnelles et doit fonctionner hors ligne.
- **Purement local** : écoute sur `127.0.0.1` uniquement, jamais `0.0.0.0`. Ce
  site ne doit jamais être exposé ni publié.
- **Lancement en une commande**, documentée dans `README.md`.
- Cohérent visuellement avec mes documents (mêmes polices, même palette).

## Source de vérité

Le tableau de bord **lit et écrit les fichiers existants du dépôt** :
`job_search_tracker.csv`, `job_scraper/seen_jobs.json`, et les archives sous
`documents/applications/`. **Il ne crée aucune base parallèle** — deux sources de
vérité qui divergent, c'est la panne garantie dans trois semaines.

Toute écriture doit être atomique (écriture dans un fichier temporaire puis
remplacement) pour qu'une interruption ne corrompe pas le CSV.

## Fonctionnalités, par ordre de priorité

1. **Liste des offres** : titre, entreprise, lieu, date, source, statut, score de
   fit s'il existe. Tri et filtres par source, statut, date, catégorie.
2. **Fiche offre** : description complète, lien vers l'annonce d'origine (et vers
   l'annonce partenaire quand elle existe), forces et lacunes relevées par
   `/rank`, échéance de candidature.
3. **Accès aux documents générés** : depuis une offre pour laquelle un CV et une
   lettre ont été produits, ouvrir les PDF, et voir le HTML source.
4. **Changement de statut** : à traiter / candidaté / relance envoyée / entretien
   / refus / abandon. Écrit dans `job_search_tracker.csv`.
5. **Vue d'ensemble** : nombre d'offres vues, candidatures envoyées, taux de
   réponse, entonnoir. Réutilise ce que `/html-report` calcule déjà plutôt que de
   le réécrire.
6. **Rappels** : candidatures sans réponse depuis plus de 10 jours, mises en
   évidence.

## Tests

Au minimum : lecture d'un CSV vide, d'un CSV malformé, écriture atomique,
sécurité du chemin servi (aucun accès hors du dépôt), et refus de démarrer sur
une interface autre que la boucle locale.

---

# LOT 3 — Implémentation des sources

**Uniquement les sources dont le LOT 1 a conclu « implémenter maintenant ».** Ne
force aucune source dont la reconnaissance a conclu autrement.

Ordre : d'abord celles **sans clé** (elles sont testables cette nuit), ensuite
celles **avec clé** (non testables, à livrer en `enabled: false`).

## Règles communes

- Même structure et **même contrat** que `francetravail-search` (section 2.5 de
  MISSION.md) : commandes `search` et `detail`, mêmes flags, même forme de sortie
  JSON, erreurs sur stderr, `MISSING_CREDENTIALS` explicite, zéro dépendance
  runtime, backoff et limitation de débit.
- Chaque skill livré avec `SKILL.md`, `url-reference.md` et ses tests.
- **Une source à clé non testée est livrée `enabled: false`**, avec dans son
  `SKILL.md` la marche à suivre exacte pour l'activer. Je l'activerai après le
  premier test réel. Ne prétends jamais qu'une source fonctionne si tu n'as pas
  pu l'appeler.
- **Déduplication inter-sources** : la même offre republiée par trois
  agrégateurs ne doit apparaître qu'une fois dans `/scrape`. Si le mécanisme
  actuel ne déduplique que par URL, ajoute une correspondance sur
  entreprise + intitulé + date normalisés, et note ce que tu as changé.

## Cas particulier : le skill « pages carrières »

Paramétrable par une liste d'entreprises dans un fichier de configuration
(plateforme ATS + identifiant du board). Livre-le avec **une liste vide** et la
documentation pour l'alimenter : je choisirai moi-même mes entreprises cibles.
Ajoute 2 ou 3 exemples commentés d'entreprises tech bordelaises si ta
reconnaissance en a identifié, en signalant clairement que ce sont des exemples à
vérifier.

---

# LOT 4 — Si tu as encore du temps

Passe en revue tous les prompts modifiés depuis le début du projet
(`CLAUDE.md`, `apply.md`, les fichiers `0X-*.md`, `job-scraper/SKILL.md`) et liste
les incohérences, contradictions et instructions devenues obsolètes. **Ne corrige
rien, liste.**

---

# Rapport final attendu

Un fichier `RAPPORT-NUIT.md` à la racine, avec :

1. **Fait** — par lot, avec les commits correspondants.
2. **Bloqué** — ce que tu n'as pas pu faire et pourquoi, sans euphémisme.
3. **Questions en attente** — tout ce sur quoi tu as pris une décision
   conservatrice faute de pouvoir me demander.
4. **Clés API à fournir** — un tableau : source, variable d'environnement, URL
   exacte d'inscription, ce qu'il faut y cocher, et si c'est gratuit.
5. **Ce que je dois faire en premier au réveil**, en trois lignes.