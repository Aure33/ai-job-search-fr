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
   Inscription instantanée. ~3 h, mais non testable sans la clé.
3. **Pages carrières ATS** (Greenhouse + Lever) — le canal le moins encombré, les offres y
   sont publiées avant d'atteindre les agrégateurs. ~4 h. **Sa valeur dépend entièrement de
   la liste d'entreprises**, que tu dois choisir toi-même.
4. Rien d'autre ne mérite d'être implémenté aujourd'hui.

**Ce que je ferais en premier, concrètement :** l'APEC, si tu valides le point CGU
ci-dessous. Sinon Adzuna.

---

## Tableau de synthèse

| Source | Accès | robots.txt | Clé | Coût | Volume Bordeaux | Unicité | Effort | Verdict |
|---|---|---|---|---|---|---|---|---|
| **freehire** | API REST (déjà en place) | n/a | non | gratuit | 89 « développeur », 434 toutes catégories | **très forte** | 0 h | **garder actif** |
| **APEC** | API JSON interne | **aucun disallow** | non | gratuit | 98 « développeur » (33) | forte, cadres | 3 h | **implémenter — après validation CGU** |
| **Adzuna** | API officielle | `Disallow: /` sur `api.` (voir note) | oui | gratuit | non mesuré | à mesurer | 3 h | **implémenter maintenant** |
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

## 2. APEC — **implémenter, après un point CGU à trancher**

| Champ | Contenu |
|---|---|
| Accès | **API JSON interne**, non documentée mais stable et directement appelable |
| Endpoint | `POST https://www.apec.fr/cms/webservices/rechercheOffre` |
| `robots.txt` | `User-agent: *` suivi d'**aucune ligne `Disallow`**. Vérifié : `grep -c '^Disallow'` = **0**. Le fichier ne liste que des sitemaps, dont `sitemap_offres_search_engine.xml.gz` |
| CGU | **NON VÉRIFIÉES — voir le blocage ci-dessous** |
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

> ### 🔴 Blocage : les CGU n'ont pas pu être vérifiées
>
> `robots.txt` est le signal lisible par une machine, et il n'interdit **rien**. Mais je
> n'ai pas réussi à lire les conditions d'utilisation destinées aux humains :
> `apec.fr/mentions-legales.html` et `apec.fr/cgu.html` renvoient une page vide (261
> caractères après rendu Chromium — mauvaises URL, ou contenu chargé autrement).
>
> **La règle 6 du chantier de nuit dit : en cas de doute, ne pas implémenter, documenter.**
> C'est ce que je fais. Un `robots.txt` permissif n'est pas une autorisation contractuelle,
> et l'APEC est un organisme paritaire dont la base d'offres a probablement un statut
> particulier.
>
> **Ce que tu dois faire :** ouvrir <https://www.apec.fr> et trouver les CGU / mentions
> légales (probablement en pied de page), et vérifier s'il existe une clause sur
> l'extraction automatisée ou la réutilisation de la base de données. Si rien ne l'interdit,
> c'est la source que j'implémenterais en premier.

---

## 3. Adzuna — **implémenter maintenant**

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
| Unicité | à mesurer après obtention de la clé |
| Effort | ~3 h |

> **Note sur le `Disallow: /`.** `robots.txt` régit l'**exploration par un robot
> d'indexation**, pas l'usage d'une API avec une clé délivrée par l'éditeur. Adzuna publie
> une API, un portail développeur et un formulaire d'inscription : utiliser la clé qu'ils
> délivrent est le canal qu'ils ont eux-mêmes ouvert. Le `Disallow` empêche un crawler
> d'indexer les réponses de l'API, ce qui est autre chose. **Je le signale explicitement
> plutôt que de le passer sous silence** — et les CGU de l'API priment ici sur le
> `robots.txt`.

**Non testé.** Sans clé, l'endpoint renvoie une page d'erreur générique. Conformément à la
règle du LOT 3, le skill sera livré **`enabled: false`** avec la marche à suivre, et tu
l'activeras après le premier appel réel.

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

## 9. Indeed — **refus documenté, ne plus reposer la question**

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
