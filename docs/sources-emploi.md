# Sources d'offres — rapport de décision

**Reconnaissance menée le 2026-09-03.** Aucun code écrit dans ce lot : c'est un rapport
d'aide à la décision. Chaque verdict s'appuie sur un test réel (`robots.txt` récupéré,
endpoint appelé, volume mesuré), pas sur une réputation.

**Méthode.** Pour chaque source : lecture du `robots.txt`, recherche d'une API JSON derrière
la page publique (page rendue sous Chromium, capture des appels XHR), appel direct de
l'endpoint trouvé hors navigateur, et mesure du volume sur Bordeaux/Gironde pour les trois
catégories cibles (développement web, IA appliquée, QA).

---

## Classement par rendement — si je n'avais qu'une journée

1. **APEC** — le meilleur rapport effort/valeur, sous réserve d'un point juridique à trancher.
   API JSON sans clé, 98 offres « développeur » en Gironde, et surtout **le salaire dans les
   résultats de recherche** : c'est la seule source testée qui permet d'appliquer le
   plancher à 33 k€ *avant* d'ouvrir l'annonce. ~3 h.
2. **Adzuna** — API officielle, gratuite, France couverte, agrège de nombreux sites.
   Testée le 2026-09-04 : 69 % de ses entreprises absentes des trois autres sources.
3. **Pages carrières ATS** (Greenhouse + Lever) — le canal le moins encombré, les offres y
   sont publiées avant d'atteindre les agrégateurs. ~4 h. **Sa valeur dépend entièrement de
   la liste d'entreprises**, que tu dois choisir toi-même.
4. Rien d'autre ne mérite d'être implémenté aujourd'hui.

**Fait :** l'APEC (2026-09-03) et Adzuna (2026-09-04) sont implémentées et actives, CGU
vérifiées pour la première, test d'acceptation réel pour la seconde.

---

## Tableau de synthèse

| Source | Accès | robots.txt | Clé | Coût | Volume Bordeaux | Unicité | Effort | Verdict |
|---|---|---|---|---|---|---|---|---|
| **freehire** | API REST (déjà en place) | n/a | non | gratuit | 89 « développeur », 434 toutes catégories | **très forte** | 0 h | **garder actif** |
| **APEC** | API JSON interne | **aucun disallow** | non | gratuit | 98 « développeur » (33) | forte, cadres | fait | **implémenté 2026-09-03 — CGU vérifiées** |
| **Adzuna** | API officielle | `Disallow: /` sur `api.` (voir note) | oui | gratuit | 173 « développeur » (33) | 69 % entreprises uniques | fait | **implémentée et active 2026-09-04** |
| **ATS carrières** | API publiques de board | autorisé (GH, Lever) | non | gratuit | 0 sur les boards testés | très forte quand ciblée | 4 h | **implémenter maintenant** |
| Welcome to the Jungle | — | **interdit** | — | — | — | — | — | **ne pas implémenter** |
| HelloWork | — | **interdit** | — | — | — | — | — | **ne pas implémenter** |
| Jooble | API partenaire | **`Disallow: /`** | oui | à négocier | — | — | — | **ne pas implémenter** |
| Talent.com | — | **interdit** | — | — | — | — | — | **ne pas implémenter** |
| Cadremploi | — | illisible (Cloudflare) | — | — | — | — | — | **ne pas implémenter** |
| Monster France | — | illisible (DataDome) | — | — | — | — | — | **ne pas implémenter** |
| Indeed | — | — | — | — | — | — | — | **refus documenté** |

---

## 1. freehire.me — **garder actif**

Déjà installé et actif. Testé sur des requêtes françaises réelles.

| Champ | Contenu |
|---|---|
| Accès | API REST publique, CLI déjà en place |
| Clé | aucune |
| Coût | gratuit |
| Couverture | **23 051 offres en France**, 434 sur Bordeaux, 89 pour « développeur », 74 pour « developer », 5 pour « QA » |
| Effort | nul |
| Verdict | **rester `enabled: true`** |

**Mesure d'unicité, le chiffre qui décide.** Sur la requête « développeur » à Bordeaux,
j'ai comparé les entreprises remontées par freehire (25) et par France Travail (19) :
**une seule entreprise commune** (`nextgen rh`). Le recouvrement est quasi nul — freehire
n'est pas un doublon de France Travail, c'est un complément.

Les entreprises remontées sont réelles et locales : Little Worker, CELAD, NextGen RH,
Luklagroup, Région Nouvelle-Aquitaine, Audensiel. Le catalogue global de freehire penche
nettement vers le commercial (les 12 premiers résultats « France » sont des postes de
vente), mais **filtré sur Bordeaux + mot-clé, le signal développement est bon**.

> **Correction d'une hypothèse de départ.** MISSION-NUIT envisageait de le désactiver s'il
> ne couvrait pas la France. La mesure dit l'inverse : c'est la deuxième source la plus
> utile actuellement installée. Aucun changement à faire.

---

## 2. APEC — **implémentée le 2026-09-03**

| Champ | Contenu |
|---|---|
| Accès | **API JSON interne**, non documentée mais stable et directement appelable |
| Endpoint | `POST https://www.apec.fr/cms/webservices/rechercheOffre` |
| `robots.txt` | `User-agent: *` suivi d'**aucune ligne `Disallow`**. Vérifié : `grep -c '^Disallow'` = **0**. Le fichier ne liste que des sitemaps, dont `sitemap_offres_search_engine.xml.gz` |
| CGU | **vérifiées le 2026-09-03** — aucune clause sur l'accès automatisé. Voir ci-dessous |
| Clé | **aucune** |
| Inscription | aucune |
| Coût | gratuit |
| Couverture | **98 offres** pour `motsCles=développeur`, `lieux=["33"]` |
| Unicité | forte : offres **cadres**, segment que France Travail couvre mal |
| Effort | ~3 h |

**Ce qui la rend supérieure aux autres.** Les résultats de recherche contiennent
`salaireTexte` — « 42 - 70 k€ brut annuel », « 30 - 40 k€ brut annuel », « A négocier ».
**C'est la seule source testée qui permet d'appliquer ton plancher de 33 k€ dès la
recherche**, sans ouvrir chaque annonce. France Travail laisse le salaire vide sur une
grande partie des offres.

Requête minimale vérifiée **en `curl` pur, hors navigateur** :

```bash
curl -s -X POST "https://www.apec.fr/cms/webservices/rechercheOffre" \
  -H "Content-Type: application/json" -H "Accept: application/json" \
  -d '{"lieux":["33"],"motsCles":"développeur","typesContrat":[],
       "typeClient":"CADRE","sorts":[{"type":"DATE","direction":"DESCENDING"}],
       "pagination":{"range":5,"startIndex":0},"activeFiltre":true}'
```

Réponse : `{"resultats":[…], "offreFilters":{…}, "totalCount":98}`. Champs par offre :
`id`, `numeroOffre`, `intitule`, `nomCommercial` (entreprise), `lieuTexte`, `salaireTexte`,
`texteOffre` (description tronquée), `datePublication`, `typeContrat`, `secteurActivite`,
`latitude`/`longitude`, `offreConfidentielle`.

Mapping vers le contrat de portail (section 2.5 de MISSION.md) : `numeroOffre`→`id`,
`intitule`→`title`, `nomCommercial`→`company`, `lieuTexte`→`location`,
`datePublication`→`date`, `url` construite depuis `numeroOffre`.

> ### ✅ Débloqué le 2026-09-03 — implémenté
>
> **Ce qui bloquait.** Le `robots.txt` est le signal lisible par une machine et il
> n'interdit rien, mais je n'avais pas su lire les conditions destinées aux humains :
> `apec.fr/mentions-legales.html` et `apec.fr/cgu.html` renvoyaient une page vide.
> Règle 6 du chantier de nuit : en cas de doute, documenter, ne pas implémenter.
>
> **Ce qui a débloqué.** Aurélien a trouvé la bonne URL, qui n'est pas sur `www.apec.fr`
> mais sur le site institutionnel :
>
> | Élément | Valeur |
> |---|---|
> | **URL** | <https://corporate.apec.fr/home/informations-legales-et-conditio.html> |
> | **Titre** | « Informations légales et conditions générales d'utilisation du site » |
> | **Date de lecture** | **2026-09-03** |
> | Accès automatisé, robots, crawling | **aucune clause** |
> | Extraction / réutilisation de la base | **aucune clause**, pas de droit du producteur de base de données invoqué |
> | Usage strictement personnel | **aucune clause** |
> | Seule restriction | « toute représentation, reproduction ou diffusion, intégrale ou partielle du site, sur quelque support que ce soit, sans l'autorisation expresse et préalable de l'Apec » |
>
> **Lecture retenue.** Cette dernière clause est une réserve de droits classique sur le
> contenu : elle vise la **republication**, pas la consultation. Lire des offres pour sa
> propre recherche d'emploi n'est pas une diffusion. Rien ne vise l'accès automatisé.
>
> **Régime appliqué**, identique à `linkedin-search` : usage personnel, volume bas, aucune
> rediffusion du contenu des annonces. Plafonds volontairement plus stricts que
> `francetravail-search` — 100 offres par page contre 150, fenêtre de 200 contre 300, et
> **1 seconde entre deux appels contre 250 ms**. La raison est explicite : France Travail est
> une API officielle utilisée sous licence de réutilisation publiée avec des identifiants
> qu'Aurélien possède ; l'APEC est un endpoint non documenté sur un site qui ne nous
> autorise rien — il ne nous interdit rien. **Une permission déduite mérite une empreinte
> plus petite qu'une permission accordée.**
>
> **À revérifier** si l'APEC change ses conditions : les deux URL ci-dessus, aux mêmes
> points. C'est la raison d'être de ce tableau.

### Implémenté : `.agents/skills/apec-search/` — 64 tests

**`search` seulement, pas de `detail`.** `GET /cms/webservices/offre/<id>` répond **401** :
le texte complet d'une annonce est derrière un compte APEC. La page publique est une
coquille Angular (12 ko, sans JSON-LD, sans texte). Le dépôt ne contourne pas une
authentification, donc `descriptionExcerpt` porte l'extrait que l'APEC publie elle-même,
avec `descriptionTruncated: true`, et `detail` sort en erreur en expliquant pourquoi plutôt
que de déguiser un extrait en annonce complète. **Conséquence pour `/apply`** : une offre
APEC ne peut pas être traitée depuis la seule CLI, il faut ouvrir l'URL.

**Le salaire remonte bien, et il est distinguable d'une estimation.** Chaque résultat porte
`salaryEstimated: false` **explicitement**, jamais par omission : un consommateur doit
pouvoir distinguer « ce n'est pas une estimation » de « le drapeau est absent ». C'est le
contraste exact avec Adzuna, qui sert des salaires **prédits par un modèle** dans les mêmes
champs qu'un vrai.

`salaryMin` / `salaryMax` sont extraits du texte, et **les `null` sont porteurs de sens** :
« A partir de 33 k€ » donne `max: null`, pas `max: 33000`. Sans ça, un plancher à 33 000 €
écartait une offre ouverte vers le haut — le filtre jetait exactement ce qu'il cherchait.
De même, `--min-salary` **conserve** une offre sans salaire annoncé : une absence n'est pas
un salaire bas, et écarter tous les « A négocier » masquerait une grande partie du marché
en ayant l'air de fonctionner.

**Piège mesuré, et la raison de la liste blanche `--contract`.** Sur
`motsCles=développeur, lieux=["33"]` :

| Filtre | `totalCount` |
|---|---|
| aucun | 102 |
| `101888` | 100, toutes avec `contractDuration: 0` ⇒ **CDI** |
| `101887` | 2, durées de 7 et 12 mois ⇒ **CDD** |
| `999999` | **102** — un code inconnu est **ignoré** |

Un code invalide ne provoque pas d'erreur : il renvoie le jeu **non filtré**. `--contract`
refuse donc toute valeur inconnue au lieu de la transmettre. Les libellés CDI/CDD sont
**déduits** de `contractDuration`, pas lus dans un référentiel publié — l'APEC n'en expose
aucun sans compte. La déduction est forte (100/100 et 2/2), mais c'est une déduction, et
elle est consignée comme telle.

**Limite honnête :** la correspondance par mots-clés est lâche. « développeur » remonte des
postes commerciaux dont le texte contient « un véritable développeur dans l'âme ». Filtrer
sur l'intitulé, ou accepter du bruit.

---

## 3. Adzuna — **implémentée et activée le 2026-09-04**

| Champ | Contenu |
|---|---|
| Accès | **API officielle documentée** |
| Endpoint | `GET https://api.adzuna.com/v1/api/jobs/fr/search/{page}?app_id=…&app_key=…&what=…&where=…` |
| `robots.txt` | `api.adzuna.com` : `Disallow: /` — **voir la note ci-dessous** |
| CGU | API publique avec conditions d'utilisation dédiées (<https://developer.adzuna.com/docs/terms_of_service>), **à relire avant mise en service** |
| Clé | **oui** — `ADZUNA_APP_ID` et `ADZUNA_APP_KEY` |
| **URL d'inscription** | **<https://developer.adzuna.com/signup>** — inscription instantanée, l'`app_id` et l'`app_key` sont affichés dans le tableau de bord juste après. Rien de particulier à cocher. |
| Coût | **gratuit**, quota de l'ordre de quelques centaines d'appels/jour |
| Couverture | ~20 marchés dont la **France** (code pays `fr`) ; agrège de nombreux sites |
| Unicité | **mesurée le 2026-09-04 : 69 % des entreprises absentes des 3 autres sources** |
| Effort | ~3 h |

> **Note sur le `Disallow: /`.** `robots.txt` régit l'**exploration par un robot
> d'indexation**, pas l'usage d'une API avec une clé délivrée par l'éditeur. Adzuna publie
> une API, un portail développeur et un formulaire d'inscription : utiliser la clé qu'ils
> délivrent est le canal qu'ils ont eux-mêmes ouvert. Le `Disallow` empêche un crawler
> d'indexer les réponses de l'API, ce qui est autre chose. **Je le signale explicitement
> plutôt que de le passer sous silence** — et les CGU de l'API priment ici sur le
> `robots.txt`.

### Test d'acceptation réel, 2026-09-04

Requête `développeur`, Bordeaux, 173 offres (`meta.total`), 9 pages récupérées.

**Salaire prédit : jamais dans le filtrage, y compris s'il apparaissait.**
`adzuna-search` n'a **aucun flag `--min-salary`** — contrairement à `apec-search`, ce
client ne filtre rien lui-même, donc le risque que tu avais identifié (un plancher
appliqué à un chiffre inventé) ne peut pas se produire à l'intérieur de la CLI ; c'est à
qui consomme la sortie (un humain, ou `/rank`) de décider quoi faire du champ. Séparément :
**0 offre sur environ 350 échantillonnées côté France** (« développeur », « vendeur »,
« comptable », « infirmier », « chauffeur ») ne portait `salary_is_predicted: 1` — la
prédiction salariale d'Adzuna ne semble pas s'activer sur le marché français via cet
endpoint. Le champ et la logique sont réels et corrects : un contrôle de cohérence côté
Royaume-Uni (`developer`, Londres) a renvoyé **19 offres sur 50 prédites**, correctement
étiquetées `(estimation Adzuna)` avec `salaryPredicted: true`. La logique est donc
prouvée sur données vivantes ; elle n'a simplement rien à démontrer en France pour
l'instant, et le code est déjà prêt si Adzuna active la prédiction sur `fr`.

**Déduplication avec France Travail, l'APEC et freehire : fonctionne, et l'apport est
net.** Même requête lancée simultanément sur les quatre sources actives
(`francetravail-search` 40 offres, `apec-search` 100 échantillonnées, `freehire-search`
89 offres), entreprises normalisées par `tools/dedup.py` :

| | France Travail | Adzuna | APEC | freehire |
|---|---|---|---|---|
| Entreprises (cette requête) | 19 | 78 | 43 | 33 |

- **Doublons d'offre exacts** (`same_posting()` de `tools/dedup.py`, la même annonce
  republiée) contre les trois autres combinées : **19 sur 173 (11 %)** — surtout les
  mêmes agences (Audensiel, NextGen RH, Nexton) postant sur plusieurs boards qu'Adzuna
  indexe aussi.
- **Entreprises absentes des trois autres sources : 54 sur 78 (69 %).**
- **Net : 154 offres sur 173 (89 %) ne sont le doublon exact de rien** que France
  Travail, l'APEC ou freehire renvoient sur la même requête. C'est un apport bien plus
  net que celui de freehire (1 entreprise commune sur 25, mesuré le 2026-09-02) — Adzuna
  mérite sa place sur le seul volume, chevauchement d'agrégateur inclus.

**Activée** : `enabled: true`, déjà déclarée dans la liste blanche de permissions
(`tools/security_guards.py` et `.claude/settings.json`) depuis le chantier de nuit.

---

## 4. Pages carrières via ATS — **implémenter maintenant, une source unique paramétrable**

C'est le canal le moins encombré : les offres y apparaissent avant les agrégateurs, et peu
de candidats les consultent directement.

**Trois plateformes testées, deux retenues.**

| Plateforme | Endpoint | `robots.txt` | Testé |
|---|---|---|---|
| **Greenhouse** | `GET https://boards-api.greenhouse.io/v1/boards/{board}/jobs?content=true` | **`Disallow: /embed/` uniquement** — `/v1/boards/` autorisé | ✅ Doctolib **126 offres**, Dataiku **24** |
| **Lever** | `GET https://api.lever.co/v0/postings/{board}?mode=json` | **`Allow: /` + `Crawl-delay: 1`** | ✅ Swile **23 offres** |
| ~~Ashby~~ | `POST /api/non-user-graphql` | **`Disallow: /api/`** → **exclu** | l'appel fonctionne, mais il est interdit |

> **Ashby est exclu sur la seule base du `robots.txt`.** L'endpoint GraphQL répond
> parfaitement et renvoie des offres propres — c'est précisément le genre de cas où il
> serait facile de ne pas regarder. `jobs.ashbyhq.com/robots.txt` contient
> `Disallow: /api/`, et l'endpoint est sous `/api/`. Non implémenté.

**Le `Crawl-delay: 1` de Lever est contraignant** et doit être respecté : un appel par
seconde maximum, ce qui impose un limiteur de débit dédié pour cette plateforme (celui de
`francetravail-search` est à 250 ms, il faudra un plancher spécifique).

Teamtailor (HTTP 406 sans clé), Recruitee et Workable (404 sur mes identifiants de test
inventés) n'ont pas pu être vérifiés faute de board réel. La forme de leurs endpoints est
connue et documentée ; à ajouter plus tard si tu identifies une entreprise cible qui les
utilise.

> ### ⚠️ Constat honnête sur la valeur immédiate
>
> **Aucune des 8 entreprises testées n'a d'offre à Bordeaux actuellement.** Doctolib a 126
> offres, dont 0 à Bordeaux. Alan, Swile, PayFit, Qonto, Ledger, Contentsquare : 0 offre
> publiée sur leur board Greenhouse au moment du test.
>
> **Le mécanisme fonctionne ; sa valeur dépend entièrement de la liste d'entreprises.** Je
> livrerai donc le skill avec **une liste vide** et la documentation pour l'alimenter, comme
> demandé. Les exemples ci-dessus sont des exemples **techniques**, pas des recommandations
> de cibles : ce sont des entreprises parisiennes. Il faudra identifier les entreprises
> tech bordelaises qui recrutent et vérifier quelle plateforme chacune utilise.

---

## 5. Welcome to the Jungle — **ne pas implémenter**

`robots.txt` de `welcometothejungle.com`, cité intégralement sur les lignes pertinentes :

```
User-agent : *
disallow: */jobs?query=*
Disallow: /*?
```

**`Disallow: /*?` interdit toute URL comportant une chaîne de requête**, et
`*/jobs?query=*` vise explicitement la recherche d'offres. Une recherche d'emploi sur WTTJ
passe nécessairement par des paramètres de requête. **La recherche est donc interdite, sans
ambiguïté.**

Je n'ai pas cherché l'API Algolia sous-jacente : la trouver ne changerait pas le verdict, et
la chercher revient à contourner l'interdiction. Seul le sitemap
(`https://www.welcometothejungle.com/sitemaps/index.xml.gz`) est explicitement offert — mais
un sitemap ne permet pas de faire une recherche filtrée, seulement d'énumérer, ce qui est
exactement le crawl massif que la règle 6 proscrit.

**Décision définitive, à ne plus reposer.**

---

## 6. HelloWork — **ne pas implémenter**

```
User-Agent: *
Disallow: /*?
Disallow: /fr-fr/emploi/recherche.html
```

**La page de recherche est nommément interdite**, et `Disallow: /*?` élimine toute requête
paramétrée. Le parsing HTML envisagé dans MISSION.md est sans objet : il n'y a pas de page
autorisée à parser.

Ironie relevée au passage : HelloWork **publie ses propres offres sur l'APEC** (vu dans les
résultats du test APEC, « Lead Developer .Net - Team Marketing F/H »). Une partie de son
catalogue est donc accessible légalement par une autre source.

---

## 7. Jooble — **ne pas implémenter**

`fr.jooble.org/robots.txt` contient `Disallow: /` ainsi que `Disallow: /SearchResult`.
**Tout est interdit à l'exploration.**

L'API partenaire existe mais `https://jooble.org/api/` renvoie **HTTP 403** derrière un
challenge Cloudflare ; la page de description est inaccessible sans navigateur. Obtenir une
clé suppose une démarche commerciale (« partenaire »), donc une négociation, pour une source
qui est de toute façon un agrégateur d'agrégateurs — le profil type du doublon.

**Effort élevé, unicité probablement faible, statut juridique à négocier : non.**

---

## 8. Talent.com, Cadremploi, Monster France — **ne pas implémenter**

- **Talent.com** : `Disallow: /services/api-new/search` et `Disallow: /search-jobs/*`. L'API
  de recherche **et** les pages de recherche sont explicitement interdites. C'est aussi net
  que possible.
- **Cadremploi** : le `robots.txt` lui-même est inaccessible — Cloudflare renvoie une page
  de challenge. Impossible de connaître les règles, donc impossible de les respecter.
- **Monster France** : **HTTP 403** avec un challenge DataDome, jusque sur `/robots.txt`.
  Protection anti-bot active et assumée.

Pour les deux derniers, passer outre supposerait de contourner une protection anti-bot, ce
que la règle 6 interdit sans réserve. **Je ne me suis pas acharné, comme demandé.**

---

## 9. Indeed — **DÉCISION FERMÉE, ne plus reposer la question**

Tu le savais déjà ; je le consigne pour que la question soit close.

- L'API Publisher publique **a été fermée** : il n'existe plus de programme d'inscription
  libre. L'accès aux données passe désormais par des accords commerciaux.
- Les conditions d'utilisation d'Indeed **interdisent l'extraction automatisée**.
- Fait notable relevé pendant la reconnaissance : `fr.indeed.com/robots.txt` contient
  pourtant `Allow: /` et autorise même la pagination (`Allow: /*&start=10&`…). **Ce
  `robots.txt` permissif ne vaut pas autorisation** : les CGU priment, et elles interdisent.
  C'est exactement le piège qui ferait conclure à tort à un lecteur pressé du seul
  `robots.txt`.

**Rien n'est implémenté. Aucune tentative n'a été faite.**

**Décision définitive, au même titre qu'Ashby** (exclu alors que son endpoint
fonctionnait, uniquement à cause de son `robots.txt`) : pas de clé API publique
(accès partenaires uniquement), scraping interdit par les CGU, et contourner la
protection anti-bot demanderait de la falsification d'empreinte ou un service
payant de déblocage. **Ne pas réévaluer au motif qu'Indeed est une grosse
source — le volume ne change pas le statut — et ne plus reposer la question.**

---

## 10. Source hors liste : le référentiel France Travail

En reconnaissance sur France Travail (phase 2), j'ai trouvé une **troisième ressource** de
l'API déjà en place, non exploitée :

```
GET https://api.francetravail.io/partenaire/offresdemploi/v2/referentiel/{codeReferentiel}
```

Ce n'est pas une source d'offres, mais **la source autoritative des codes ROME, types de
contrat, secteurs d'activité et natures de contrat**. Elle utilise les identifiants déjà en
place, sans clé supplémentaire.

**Pourquoi c'est utile :** le LOT du chantier principal sur les requêtes de recherche
(phase 6) va devoir mapper tes trois catégories vers des codes. Les câbler en dur à partir
de ce que j'ai vérifié à la main (`M1805`, `M1811`, `M1855`…) est fragile — j'ai déjà
constaté que la famille M18xx est plus large que ce que j'avais listé, `M1855 Développeur
web` étant apparu dans un vrai résultat sans que je l'aie identifié.

**Effort : ~1 h.** À faire avant la phase 6 plutôt qu'après.

---

## Récapitulatif des clés à obtenir

| Source | Variables d'environnement | URL d'inscription | À cocher | Gratuit |
|---|---|---|---|---|
| Adzuna | `ADZUNA_APP_ID`, `ADZUNA_APP_KEY` | <https://developer.adzuna.com/signup> | rien de particulier ; l'`app_id` et l'`app_key` s'affichent dans le tableau de bord juste après l'inscription | oui (quelques centaines d'appels/jour) |
| APEC | aucune | — | — | oui |
| Pages carrières ATS | aucune | — | — | oui |
| France Travail | *(déjà en place)* | — | — | oui |
