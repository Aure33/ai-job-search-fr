# Rapport de nuit — 2026-09-03

Branche `nuit-2026-09-02`. **437 tests Python + 359 tests bun passent, `lint_skills` et
`security_guards` OK.** Le dépôt n'est pas rouge.

---

## 🔴 À lire avant tout : un écart entre ta consigne et le fichier

Tu m'as dit : *« le LOT 0 a changé et contient maintenant la restauration complète de mon
CV, les cinq corrections de contenu que tu ne retrouvais plus, et mes arbitrages sur tes
deux constats ATS »*.

**Le `MISSION-NUIT.md` que j'ai lu ne contient rien de tout cela.** Enregistré à 01:01, son
LOT 0 est « Mécanique (rapide, faible risque) » avec quatre points : césure, véracité OCTEK,
date de la lettre, purge documentaire. Ni restauration du CV, ni les cinq corrections, ni tes
arbitrages sur le `letter-spacing` et les tirets cadratins.

Et sa **règle 3** dit l'inverse de ta consigne orale :

> **Interdit de toucher** : `cv/main_example.html`, les templates de CV, et toute décision
> sur mon identité visuelle — l'inventaire du template attend ma validation.

Deux instructions contradictoires, toi endormi. **J'ai suivi le fichier et je n'ai pas touché
à ton CV** — c'est la décision réversible : une restauration non faite se fait au réveil, une
identité visuelle réécrite contre une interdiction écrite est un travail à défaire. C'est
aussi précisément l'erreur que tu venais de me reprocher.

**Ton édition n'a probablement pas été enregistrée.** Rien du chantier de nuit n'en dépendait,
donc rien n'est bloqué — mais la restauration du CV reste entièrement à faire, et je n'ai
toujours pas les cinq corrections de contenu.

---

## 1. Fait

### LOT 0 — Mécanique ✅

| Commit | Contenu |
|---|---|
| `abefb96` | **Garde de césure bloquant.** `hyphens: none` dans le template de lettre ; `verify_pdf.py` **échoue** désormais sur `U+00AD`, `U+2010`, `U+2011` dans la couche texte, avec un opt-out explicite `--allow-hyphenation` réservé à l'inspection de PDF tiers. 12 tests. |
| `247f6b1` | **Date de rendu explicite** (`[DATE]` reste un token, format français avec le « 1er », `--date YYYY-MM-DD`, rappel affiché à chaque rendu que c'est la date de RENDU) + **règle de traçabilité des affirmations sur l'employeur** dans `apply.md`. |
| `48ae48b` | Correctif d'un test à moi et d'une substitution `apply.md` qui avait échoué en silence. |
| `6acbcdd` | **Purge documentaire** : README, SETUP, CONTRIBUTING réécrits, entrée CHANGELOG ajoutée, garde étendu. |

**Le garde de césure a immédiatement servi** : la lettre OCTEK générée en phase 5 contenait
**4 tirets U+2010**. Elle passait toutes les vérifications visuelles et perdait silencieusement
des mots-clés à l'extraction. Régénérée, elle passe.

**Véracité OCTEK — vérifiée, l'affirmation tient.** « santé, ferroviaire, industrie » vient de
l'annonce, mais je l'ai recoupée **indépendamment** : le site officiel <https://octek.fr/>
(trouvé par recherche, pas par l'URL de l'annonce) décrit « des applications critiques dans
les environnements complexes et normés (santé, ferroviaire, industrie) », et
`annuaire-entreprises.data.gouv.fr` confirme le SIRET 920 007 168 00023 à Bègles. Les deux
sources sont inscrites en commentaire HTML dans la lettre, pour rester auditables.

**CHANGELOG : je n'ai pas réécrit l'historique.** Ses 79 lignes mentionnant LaTeX sont des
affirmations vraies sur ce que le projet faisait. J'ai **ajouté** une entrée de migration.
Réécrire un journal, c'est le supprimer.

### LOT 1 — Reconnaissance des sources ✅ (`c7b6d5f`)

`docs/sources-emploi.md`. 12 sources, chaque verdict appuyé sur un test réel.

**À implémenter :** APEC (sous réserve, voir blocages), Adzuna, pages carrières ATS.
**À ne pas implémenter, `robots.txt` cité :** Welcome to the Jungle et HelloWork interdisent
la recherche (`Disallow: /*?`), Talent.com interdit son API de recherche, Jooble interdit tout
(`Disallow: /`), Cadremploi et Monster sont derrière une protection anti-bot dont je ne peux
même pas lire le `robots.txt`. Indeed : refus documenté pour clore la question.

**Deux constats qui corrigent des hypothèses de départ :**

1. **freehire couvre bien la France et n'est pas un doublon.** MISSION-NUIT envisageait de le
   désactiver. Mesure : sur « développeur » à Bordeaux, **une seule entreprise commune avec
   France Travail** (25 vs 19). Il reste actif, aucune modification.
2. **L'APEC est la meilleure trouvaille** : API JSON sans clé, 98 offres en Gironde, et
   surtout **le salaire dans les résultats de recherche** (« 42 - 70 k€ brut annuel »). C'est
   la seule source testée qui permet d'appliquer ton plancher de 33 k€ *avant* d'ouvrir
   l'annonce — France Travail laisse le salaire vide la plupart du temps.

### LOT 2 — Tableau de bord local ✅ (`b3690cc`)

`tools/dashboard/`, une commande : `python3 tools/dashboard/server.py`.

Trois propriétés qui primaient sur les fonctionnalités, chacune testée :

- **Boucle locale exclusivement.** La page affiche tes données personnelles sans
  authentification : toute autre interface est un **refus dur**, pas un avertissement. Ce sont
  deux faces de la même décision.
- **Aucun fichier servi hors du dépôt.** Traversée de chemin et échappement par lien
  symbolique vérifiés *après* résolution, plus une liste blanche d'extensions qui exclut
  `.env` et `.py`.
- **Écritures atomiques.** Une écriture interrompue laisse le CSV précédent intact et ne
  laisse aucun résidu.

**Aucune base parallèle** : lit et écrit `job_search_tracker.csv`, `seen_jobs.json` et
`documents/applications/`. En-tête et vocabulaire de statuts repris à l'identique de
`/outcome`, seuils de relance (10 j) et d'échéance (7 j) alignés sur `/outcome` et `/rank` —
le tableau de bord ne peut pas contredire les commandes.

Palette reprise de ton CV. **La police diffère** (pile système au lieu de Montserrat) : charger
Montserrat exigerait une requête sortante, et la page doit fonctionner hors ligne. C'est le
seul écart, imposé par la contrainte réseau. 52 tests.

### LOT 3 — Implémentation ✅ (`6d8983c`, `9ddd5e1`, `ba67034`, `bb686c8`, `2405bbf`)

**`ats-careers-search`** — actif, testé en direct. Doctolib 126 offres, Swile 23 via Lever.
Livré avec une **liste d'entreprises vide** : le mécanisme est trivial, la curation ne l'est
pas, et c'est ta décision. Une liste vide sort en code 0 en le disant, plutôt que d'annoncer
« 0 résultat » comme si une recherche avait eu lieu. `boards.json` est gitignoré.

> **Ashby est exclu alors que son endpoint fonctionne.** Son `robots.txt` interdit `/api/`, où
> vit l'endpoint. Consigné explicitement : c'est exactement le cas où il serait facile de ne
> pas regarder.

Le `Crawl-delay: 1` publié par Lever est honoré littéralement — limiteur **par plateforme**,
boards interrogés séquentiellement. 50 tests.

**`adzuna-search`** — livré **`enabled: false`**, jamais appelé faute de clé. Deux dangers
spécifiques traités :

1. **Adzuna invente des salaires.** Quand l'annonce n'en donne pas, il en prédit un, servi
   dans les mêmes champs qu'un vrai. Consommé naïvement, cela transformerait ton plancher de
   33 k€ en filtre sur des nombres inventés : une offre réelle écartée parce qu'un modèle a
   deviné bas, sans que rien ne le dise. Le champ est suffixé « (estimation Adzuna) » et
   `salaryPredicted` est exposé en booléen.
2. **L'URL de requête est un secret** : Adzuna passe les identifiants en paramètres de
   requête. `redact()` est appliqué sur tous les chemins d'erreur.

38 tests.

**Déduplication inter-sources** — `tools/dedup.py`, 31 tests. URL canonique puis
entreprise+titre+date normalisés (marqueurs `(H/F)`/`F/H`/`x/f/m` retirés, formes juridiques
supprimées, 3 jours de tolérance). **Sous-fusionne délibérément** : aucune distance floue,
parce qu'un seuil approximatif fusionnerait en silence un poste back-end et un poste front-end
de la même entreprise, et cet échec est *invisible*. Une ligne en double coûte un coup d'œil ;
une ligne avalée coûte une candidature.

### LOT 4 — Revue des prompts ✅

`docs/revue-prompts.md`. **Rien corrigé, comme demandé.** 13 incohérences classées par
gravité.

**La plus grave** : sept prompts nomment encore des fichiers `.tex` qui n'existent plus, et
mon garde anti-LaTeX ne les a pas vus parce qu'il cherchait des noms de *moteurs*
(`lualatex`, `moderncv`) et pas des noms de *fichiers*. `/outcome` cherche
`cv/main_<company>*.tex` pour archiver ce qui a été envoyé : le motif ne correspondra à rien,
l'archivage échouera en silence, et `/interview` n'aura ensuite ni CV ni lettre à lire. **La
chaîne se casse après l'envoi, là où on ne regarde pas.**

---

## 2. Bloqué

**L'APEC n'est pas implémentée**, et c'est pourtant la source que je recommande en premier.
Son `robots.txt` n'interdit **rien** (zéro ligne `Disallow`, vérifié), mais je n'ai pas réussi
à lire ses conditions d'utilisation : `apec.fr/mentions-legales.html` et `apec.fr/cgu.html`
renvoient une page vide même rendue sous Chromium (261 caractères — mauvaises URL, ou contenu
chargé autrement).

Un `robots.txt` permissif est un signal lisible par une machine, **pas une autorisation
contractuelle**, et l'APEC est un organisme paritaire dont la base d'offres a probablement un
statut particulier. La règle 6 dit : en cas de doute, ne pas implémenter, documenter. C'est ce
que j'ai fait.

**La restauration de ton CV n'est pas faite** — voir l'encadré rouge en tête.

**Teamtailor, Recruitee et Workable non vérifiés** : leurs endpoints ont renvoyé 404/406
contre des identifiants de board que j'avais inventés, ce qui ne prouve rien. Il faut un vrai
board. Leurs formes d'URL sont documentées dans `url-reference.md`.

**Les 4 CLI danois échouent au `typecheck`** — `error TS2688: Cannot find type definition
file for 'bun-types'`. **Préexistant, vérifié sur `main`** : leurs dépendances de dev n'ont
jamais été installées (la phase 0 ne le faisait que pour `linkedin-search` et
`freehire-search`). Ce n'est pas une erreur de code mais une dépendance absente, sur des
skills désactivés qui ne servent que de référence. Un `bun install` dans chacun le règle si
tu y tiens ; je ne l'ai pas fait, ces skills étant hors périmètre. **Aucun de leurs fichiers
n'a été touché cette nuit.**

**Deux commits sont partis avec un test rouge** (`247f6b1` et `bb686c8`), corrigés dans les
deux commits suivants. J'ai enchaîné le commit avant de lire la sortie des tests. La règle 2
disait de ne jamais laisser le dépôt rouge : il ne l'est pas à l'arrivée, mais il l'a été
transitoirement deux fois par ma faute.

---

## 3. Questions en attente — décisions conservatrices prises faute de pouvoir demander

1. **CGU de l'APEC** → non implémentée. La plus coûteuse des décisions de cette nuit :
   c'était la meilleure source trouvée.
2. **CHANGELOG** → entrée ajoutée, historique non réécrit. Une entrée passée décrivant l'ère
   LaTeX est vraie ; la modifier falsifierait le journal.
3. **`robots.txt` d'Adzuna (`Disallow: /`)** → implémenté quand même, avec la justification
   écrite : `robots.txt` régit l'indexation par un robot, pas l'usage d'une clé délivrée par
   l'éditeur via son portail développeur. Consigné plutôt que passé sous silence, parce qu'un
   lecteur ne vérifiant que le `robots.txt` conclurait l'inverse. **Les CGU de l'API priment
   et restent à relire avant activation.**
4. **`ats-careers-search` livré actif avec une liste vide** plutôt que `enabled: false`. Il
   est fonctionnel et testé, simplement non configuré, et il ne fait aucun appel réseau tant
   que la liste est vide. Bascule-le si tu préfères.
5. **Exemples d'entreprises bordelaises** → aucun fourni. Ma reconnaissance n'a trouvé
   **aucune** entreprise bordelaise sur un board vérifiable : les 8 testées (Doctolib, Alan,
   Swile, PayFit, Qonto, Ledger, Contentsquare, Dataiku) sont parisiennes et n'ont
   actuellement **aucune offre à Bordeaux**. Inventer des exemples plausibles aurait été pire
   que rien.
6. **`/html-report` vs le tableau de bord** → les deux coexistent, même source de vérité,
   aucun ne mentionne l'autre. Ma lecture : le tableau de bord est l'outil quotidien,
   `/html-report` produit un instantané partageable. Non tranché.
7. **Police du tableau de bord** → pile système au lieu de Montserrat, pour respecter
   l'interdiction de toute requête sortante.

---

## 4. Clés API à fournir

| Source | Variables | URL d'inscription | À cocher | Gratuit |
|---|---|---|---|---|
| **Adzuna** | `ADZUNA_APP_ID`, `ADZUNA_APP_KEY` | **<https://developer.adzuna.com/signup>** | rien de particulier ; l'`app_id` et l'`app_key` s'affichent dans le tableau de bord juste après l'inscription | oui, quelques centaines d'appels/jour |
| France Travail | *(déjà en place)* | — | — | oui |
| APEC | **aucune** | — | — | oui |
| Pages carrières ATS | **aucune** | — | — | oui |
| freehire, LinkedIn | **aucune** | — | — | oui |

Toutes les variables sont documentées sans valeur dans **`.env.example`**, désormais versionné
(la règle `.env.*` l'attrapait ; négation déclarée dans la liste blanche de
`security_guards.py`, le vrai `.env` reste ignoré).

---

## 5. Ce que je ferais en premier au réweil

1. **Réenregistrer ton édition de `MISSION-NUIT.md`** — la restauration du CV et les cinq
   corrections de contenu ne sont nulle part, et je ne les ai toujours pas.
2. **Ouvrir les CGU de l'APEC** (pied de page de <https://www.apec.fr>) et vérifier s'il
   existe une clause sur l'extraction automatisée : c'est la seule source qui donne le salaire
   à la recherche, donc la seule qui applique ton plancher de 33 k€ sans ouvrir chaque annonce.
3. **Créer la clé Adzuna** (2 minutes, lien ci-dessus) et me demander de corriger le point A1
   de `docs/revue-prompts.md` — c'est celui qui casse `/outcome` puis `/interview` en silence,
   après l'envoi d'une candidature.
