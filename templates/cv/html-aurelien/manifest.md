# Template : html-aurelien (CV)

- **Type :** CV
- **Extension source :** `.html`
- **Moteur :** Chromium headless via Playwright (`tools/render_pdf.py`)
- **Enregistré :** 2026-09-03
- **Langue :** français (les titres de section sont en français et le restent)
- **Origine :** `cv/CV_Aurelien_Jesson-Daniel.html`, le CV d'Aurélien lui-même.

## Ce template EST le CV d'Aurélien

Il n'a pas été dessiné, il a été **repris**. Montserrat, la palette
ardoise / terracotta / pêche, la barre latérale, les six
groupes de compétences, les centres d'intérêt : tout vient de son fichier et
tout doit y rester — **à l'exception de la photo, bannie** (`01-candidate-profile.md`) :
le template ne porte ni `.photo-wrap` ni `<img>`, et `tools/verify_pdf.py`
refuse tout PDF embarquant une image matricielle. Un CV généré doit rester
reconnaissable comme le sien, sans la photo. La barre latérale a repris
3 mm de padding haut pour compenser le bloc supprimé.

Trois écarts seulement le séparent de la source, tous nécessaires à
l'extraction ATS, tous mesurés :

1. **Puces peintes en `background-image`** au lieu d'un `::before` positionné.
   `position:relative` sur `ul.duties li` faisait basculer chaque puce dans la
   phase des descendants positionnés (CSS 2.1 annexe E) : à l'extraction, les
   huit missions remontaient **en fin de document**, détachées de leur poste. Un
   ATS lisait « Employé de commerce » suivi de « Automatisation des tests
   (Selenium, Robot Framework) ». Écart visuel mesuré : **112 pixels sur
   3 566 648, soit 0,0031 %**.
2. **Tirets des dates en ASCII** (`2024 - 2026` et non `2024 – 2026`). Le
   demi-cadratin casse l'import de plage de dates de certains ATS (constaté sur
   Workday). Les tirets qui ne délimitent pas une date ne sont pas touchés.
3. **`letter-spacing` des intitulés ramené à `0.8px`** sur `.role` et `.role2`.

## Le `letter-spacing` : valeur mesurée, pas choisie

À `2.5px`, l'intitulé s'extrayait `D É V E L O P P E U R  F U L L  S T A C K` —
invisible à toute recherche de mot-clé, alors que le rendu est irréprochable.
Escalier complet, rendu et extrait à chaque palier :

| valeur | extraction de `.role` |
|---|---|
| 2.5px | `D É V E L O P P E U R  F U L L` (et coupé) |
| 2.2 / 2.0 / 1.8px | lettre par lettre |
| 1.5px | `D ÉV EL OP P EU R` |
| 1.2px | `DÉVEL OPPEU R FU L L` |
| 1.0px | `DÉVEL OPPEUR FUL L` |
| **0.8px** | **`DÉVELOPPEUR FULL STACK`** ✅ |
| 0.6 / 0.4 / 0px | propre aussi, mais inutilement serré |

`0.8px` est **la plus grande valeur qui s'extrait en mots entiers**. Même
escalier, même résultat pour `.role2`.

**Conséquence visuelle à connaître :** à `0.8px` l'intitulé tient sur **une**
ligne au lieu de deux, ce qui remonte la barre latérale d'environ 4 mm. C'est
l'essentiel de l'écart pixel total de **3,23 %** entre le CV corrigé et
l'original — le correctif de puces n'en représente que 0,0031 %.

**Jamais de texte masqué pour compenser.** Plusieurs ATS traitent le texte
invisible comme une manipulation : c'est plus disqualifiant qu'un mot-clé
absent. Si un mot-clé manque, il s'ajoute dans une puce d'expérience, ou il
manque.

## Commande de compilation

    .venv/bin/python tools/render_pdf.py <file>.html <file>.pdf --pages 1

**1 page est la cible et le cas normal pour ce profil.** Le moteur sort en
non-zéro sur un compte de pages qui ne correspond pas : la compilation *est*
donc le contrôle de longueur. `--screenshot <file>.png` produit une image pleine
page pour la relecture visuelle.

Pas de moteur de repli, délibérément — voir MISSION.md § 5.1.

## Points d'insertion

| Jeton | Contenu attendu |
|---|---|
| `[ROLE_TITLE]` | Intitulé principal, adossé à l'annonce. **Jamais un intitulé QA.** |
| `[ROLE_ACCENT]` | Ligne d'accent terracotta sous l'intitulé : stack ou spécialité. |
| `[PROFILE_STATEMENT]` | 4 à 6 lignes. Voir les règles ci-dessous. |
| `[SKILL_GROUP_1..6_LABEL]` / `_VALUE]` | Six groupes, **six exactement** : c'est la densité de la barre latérale, en retirer un laisse un trou. |
| `[DEKRA_BULLET_1..3]` | Trois puces. |
| `[DGFIP_BULLET_1..3]` | Trois puces. |

Tout le reste — identité, coordonnées, langues, centres d'intérêt,
formation, intitulés et dates de poste — est **littéral et ne se retape pas**.
Ces données ne varient pas d'une candidature à l'autre, et chaque re-saisie est
une occasion de fabriquer une date ou un nom d'établissement.

## Règles de rédaction

**Un CV ne s'adresse jamais à l'employeur.** Aucun « vous », aucun « votre »,
nulle part — ni dans le profil, ni dans une puce. « Le double profil que vous
recherchez est exactement mon parcours » est une phrase de lettre, pas de CV.
Le « vous » appartient à `templates/cover-letter/`.

**Ordre de positionnement : (1) développement web, (2) IA appliquée,
(3) automatisation des tests.** L'automatisation des tests est la **preuve**,
jamais le titre : elle vit dans les puces d'expérience et dans un groupe de
compétences, jamais dans `[ROLE_TITLE]` ni en tête du profil. Les groupes de
compétences se rangent dans cet ordre, sauf si l'annonce impose l'inverse.

**Le fait vendeur de DEKRA est l'autonomie**, pas le testing : chaîne de tests
de non-régression construite **seul et depuis zéro** (Robot Framework, Selenium,
Python, Azure DevOps). Sur une annonce de développement web ou d'IA, c'est
l'autonomie et la livraison de bout en bout qu'on met en avant.

**Jamais dans un CV :** âge ou date de naissance, photographie, situation familiale, permis de
conduire (sauf exigence explicite de l'annonce), et **jamais le plancher
salarial** — c'est un seuil d'évaluation interne.

**Carrefour City** est réduit à une ligne, sans puces. C'est la **première
coupe** si la page déborde : supprimer le bloc entier avant de toucher à une
puce technique.

**Pas de « Références disponibles sur demande »** : formule creuse qui consomme
une ligne utile. Le bloc `.refs` a été retiré du template.

**Mastère :** « diplôme attendu septembre 2026 ». Jamais « diplômé » tant
qu'Aurélien n'a pas confirmé l'obtention. Le BUT, lui, est **obtenu**.

**Confidentialité :** `StarFleet` et `Lineos` peuvent être nommés dans un CV, une
lettre et un entretien. Jamais dans du code publié, un dépôt public, un message
de commit ou une fixture de test. Même règle pour la DGFIP — mais sans
surcorriger : nommer l'employeur, le domaine fonctionnel, la stack et le rôle
est une pratique normale de CV, pas une divulgation.

## Pièges

- **`<` et `&` non échappés tronquent une ligne en silence.** Chromium répare le
  balisage cassé et rend quand même : un rendu propre ne prouve rien. Écrire
  `&amp;` (les libellés « IA &amp; LLM » et « Méthodes &amp; outils » en
  dépendent) et `&lt;`.
- **La police Montserrat est embarquée en base64** (`@font-face` local, sous-jeu
  latin uniquement, poids 300/400/500/600/700, ~93 Ko bruts / ~125 Ko en
  base64). Le rendu ne dépend plus du réseau ni de `fonts.googleapis.com`.
  Vérifié le 2026-09-04 par rendu réseau coupé. Si la police est un jour
  remplacée, refaire le même embarquement plutôt que de repasser par un
  `<link>` externe.
- **`hyphens:none` est délibéré.** Une césure insère un caractère invisible qui
  détruit le mot-clé à l'extraction sans rien changer au rendu.
  `tools/verify_pdf.py` refuse tout PDF qui en contient.
- **Ne jamais remettre `position:relative` sur un élément porteur de texte** —
  c'est la cause exacte du défaut d'extraction corrigé ici.
