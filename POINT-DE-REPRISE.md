# FGM — point de reprise

Mis à jour le 25 décembre 2026. Ce document concerne uniquement Fight Gear Market.

## Préproduction connectée publiée — 25 décembre

Reprise de la PR #2 à `97328ce6b2408dbe768de8a9e2077ddbede50af5`, remote et arbre
propre vérifiés. Le projet Supabase `cemfxuyzvgxewbnuldqn` est sain ; aucune branche
de développement supplémentaire n'existe. Les neuf migrations restent appliquées
et les diagnostics complets n'indiquent aucun warning/critical.

Nouvelle préproduction owner-private :
[Fight Gear Market — Pilot](https://fight-gear-market-pilot.jocosegoldfish3.chatgpt.site).
Site `appgprj_6b2e947e4ac48191812dc0c13510338a`, version 1, source Sites
`607131980773282edbda895eb3fbee5c37ffca00`, déploiement
`appgdep_6b2e9648058081918c7fa87e7dcba16e` réussi, environnement révision 1.
Raccordement au projet Supabase existant avec les seules variables publiques.
L'ancien Site de démo reste à sa version 5 et conserve ses données locales.

Le wrapper de déploiement réutilise l'adaptateur Sites/Vinext déjà validé ; aucun
changement de dépendances dans le dépôt canonique. Les dossiers `src/` et `public/`
du pilote correspondent au working tree canonique. Seul changement applicatif :
footer « Pilot marketplace. » en mode connecté, « Local demo. » conservé par défaut.

Validation Node.js 22 : lint, TypeScript, 185 tests unitaires et 421 contrôles
PostgreSQL isolés réussis. Adaptateur : TypeScript et build Worker réussis. L'aperçu
géré affiche l'accueil illustré, les trois marques partagées et les formulaires
client/fournisseur. Aucun compte, email réel, paiement ou envoi créé. Le catalogue
connecté est vide de produits jusqu'aux premières fiches approuvées.
La preuve compilée du dernier head reste sur les deux jobs de la PR #2.

Site URL et les trois redirections Auth du pilote (`/account`, `/sell`,
`/account/update-password`) sont enregistrés et relus dans le tableau de bord
Supabase. Aucun wildcard. Confirmation email obligatoire, connexions anonymes
désactivées ; autres réglages laissés inchangés. La page Emails confirme le
service intégré, sans SMTP personnalisé ni émission d'email pendant la revue.

**Suite bornée :** configurer le SMTP. Vincent doit
indiquer l'email admin et le domaine acheté ; la question est en attente. Il crée
et confirme son identité Auth avec son propre mot de passe ; attribuer ensuite
uniquement cet UUID vérifié par la procédure de confiance. Les essais réels des
rôles, emails, photos et reprise restent à faire. Voir `REAL-ACCOUNTS.md`.
Ne pas dupliquer le projet, ouvrir l'audience, modifier les DNS, fusionner la PR
ou activer un service payant supplémentaire dans cette passe.

## Projet Supabase pilote créé — 24 décembre

À la demande de Vincent, création de **Fight Gear Market — Pilot** dans
**Vincentcreation's Org**, Canada `ca-central-1`, référence
`cemfxuyzvgxewbnuldqn`, état `ACTIVE_HEALTHY`. Devis annoncé par l'outil :
**10 USD/mois supplémentaires**. [Ouvrir le projet](https://supabase.com/dashboard/project/cemfxuyzvgxewbnuldqn).
Réutiliser ce projet, sans duplication ni modification des autres applications.

Les neuf migrations existantes sont appliquées. Leur historique a été aligné sur
les versions Git après vérification des neuf noms et sources enregistrées ; aucun
SQL métier n'a été modifié ni rejoué. Huit tables ont RLS, avec 21 politiques ;
le bucket photos est privé, WebP, 2 MiB. Trois marques sont fictives ; aucun compte
Auth/marketplace, produit, candidature ou objet Storage n'a été créé.

Contrôle réel du SDK sous Node.js 22.24.0 : trois marques lisibles, catalogue vide,
six tables privées refusées aux visiteurs (`42501`). La confirmation email reste
requise. Les navigateurs ne peuvent écrire leurs rôles ; l'approbation fournisseur
n'est pas exécutable anonymement. Diagnostics sécurité/performance/santé complets,
sans warning/critical. Aucun email réel ni écriture métier dans ces vérifications.

Source applicative inchangée : `3ef17e9ec77c033ff345a989431460a4dbcbaef2` ;
[CI applicative réussie](https://github.com/Vincentcreation/FIGHT-GEAR-MARKET/actions/runs/51625581958),
185 tests unitaires, 421 contrôles PostgreSQL, parcours compilés des deux modes.
La PR #2 reste ouverte et non fusionnée. La présente passe met à jour la continuité,
pas le code applicatif, les dépendances ou les migrations.

**Suite bornée :** raccorder une préproduction distincte, configurer les URLs Auth
et le SMTP, puis créer/confirmer le premier admin via Auth et attribuer son UUID
vérifié par la procédure de confiance. Tester ensuite acheteur, fournisseur A/B,
admin, emails, photos et reprise avec de vrais accès. Les lectures anonymes et la
CI ne valident pas ces parcours. Voir [REAL-ACCOUNTS.md](./REAL-ACCOUNTS.md).
La démo privée reste en mode local ; aucun domaine, DNS, paiement ou production
modifié, aucun service supplémentaire activé.

## Préparation des comptes — étape précédente

Demande de Vincent : poursuivre le chantier des vrais comptes. Reprise depuis
`4994a546d55545ea2e36f0d88efa74fa1e36c487`, remote, arbre propre et PR #2 vérifiés
avant les changements. PR ouverte, aucune fusion.

Le code ajoute un parcours commun de confirmation/renvoi pour acheteurs et
fournisseurs, une page accessible depuis la connexion, un délai de renvoi de
60 secondes et un état explicite pour les liens expirés. Les callbacks restent
traités par le SDK ; les descriptions d'erreur ne sont ni affichées ni conservées
dans l'URL. Les mots de passe d'inscription ont une règle commune de 12–128
caractères, avec confirmation côté acheteur aussi et validation avant l'appel Auth.
Le renvoi ne crée pas de compte et n'attribue aucun droit.

Local Node.js 22 : lint, TypeScript, **185 tests unitaires** et **421 contrôles
PostgreSQL isolés** réussis. L'aperçu géré a confirmé l'accueil illustré et
l'absence d'envoi email sur la nouvelle page en mode démo. La preuve compilée des
parcours démo/connecté et inscriptions/renvoi à 375/1440 px doit être vérifiée
sur le [head de la PR #2](https://github.com/Vincentcreation/FIGHT-GEAR-MARKET/pull/2/checks).

L'inventaire Supabase ne contient aucun projet FGM. Les trois projets visibles
restent intacts. Organisation **Vincentcreation's Org**, plan **Pro**, proposée à
Vincent dans une question en attente ; aucune réponse ni devis de création reçu
à ce point. Aucun projet, compte réel, SMTP, changement DNS ou dépense activé.
Le SMTP intégré ne suffit pas pour l'accueil de fournisseurs externes ; ne pas
leur donner un accès à l'organisation Supabase pour contourner cette limite.

Suite bornée : obtenir le choix d'organisation, chiffrer le projet dédié et faire
approuver tout coût avant création. Suivre [REAL-ACCOUNTS.md](./REAL-ACCOUNTS.md),
conserver la démo privée en mode local puis réaliser la recette Auth/email/Storage
hébergée avec des utilisateurs distincts. Les tests fictifs ne la remplacent pas.

## Stabilisation de la démo — 24 décembre

Reprise depuis `8ee25462b71925e6f8ccc396a7a1fa4fc15cc7d4`, remote et arbre
propre vérifiés, PR #2 ouverte et non fusionnée. L'accueil, le combattant, les
images de produits, les polices et l'identité visuelle sont conservés.

Défauts traités :

1. `MarketplaceProvider` acceptait sans validation les valeurs JSON enregistrées.
   Un panier `null`/objet ou un historique malformé pouvait faire planter la
   navigation. La récupération valide la structure et les quantités, garde les
   lignes utilisables et les montants figés des commandes, réunit les doublons
   de variantes dans la limite autorisée et affiche un message explicite.
2. Les effets de sauvegarde du panier/historique/session/catalogue/candidatures
   pouvaient propager une exception de stockage à React. Ils signalent désormais
   le problème sans faire tomber la page. Le checkout simulé se bloque quand
   la persistance du panier/historique a échoué ; les données encore en mémoire
   ne sont pas présentées comme un stockage durable.

Validation locale sous Node.js 22 : lint, TypeScript, 180 tests unitaires uniques
et 421 contrôles PostgreSQL isolés réussis. Huit tests unitaires et la suite
`verify:browser-storage` ont été ajoutés. Celle-ci couvre JSON de mauvaise forme,
lignes/historiques mixtes, rechargement, montants historiques, quota et accès
bloqué, puis navigation fournisseur/admin et accueil illustré à 375/1440 px.

Preuve finale compilée : les deux jobs du [head de la PR #2](https://github.com/Vincentcreation/FIGHT-GEAR-MARKET/pull/2/checks).
La référence applicative est `95df28117ed305122dc47e2c91e68d7eca0f1687`.
Le [premier run](https://github.com/Vincentcreation/FIGHT-GEAR-MARKET/actions/runs/51598779670)
a réussi toutes les suites, dont `BROWSER STORAGE PASSED` et
`PRODUCTION VERIFICATION PASSED (demo)`, et a chargé les 16 captures. Le job démo
a néanmoins été annulé au nettoyage final à la limite globale de 20 minutes,
après environ 16 minutes d'installation de dépendances Chromium ; le job connecté
était réussi. Le plafond est porté à 30 minutes et les artefacts peuvent être
remplacés lors d'une reprise. Ce checkpoint ne modifie pas le code applicatif.
La suite complète conserve les parcours de candidature, import, publication,
isolation entre marques, devis, support et gestion. Les captures supplémentaires
sont dans les artefacts CI `fgm-review-demo`. Aucun test navigateur autonome ni
second serveur n'est lancé sur l'hôte Work géré ; l'inspection interactive dépend
de la disponibilité de l'outil navigateur.

Limites conservées : données de démo locales à un navigateur, récupération limitée
au panier et aux confirmations simulées, changements potentiellement volatils en
cas de stockage bloqué/plein. Après correction des droits/espace de stockage,
recharger avant de continuer. Les vrais comptes, sauvegardes partagées,
réservations de stock et paiements ne sont pas activés par cette passe. Prochaine
étape : comptes et persistance sur environnement dédié autorisé, selon
`LAUNCH-READINESS.md`, avant un premier pilote commercial limité.

## Revue produit avant raccordement du domaine

Vincent a réservé son nom de domaine et demande une revue du produit avant sa mise en ligne. Cette priorité remplace la prise de contact fournisseur comme prochaine action immédiate. Le domaine, les DNS, les services hébergés, les paiements et la production restent inchangés ; la PR #2 reste ouverte et non fusionnée.

Référence applicative de cette passe : `a6d411b9c4c5de2e243f89602c1dc4659a5be6a4`.

- Fiche produit : prix unitaire en USD visible et mis à jour avec la variante ; explication quand toutes les unités disponibles sont déjà au panier.
- Panier : visuels et noms reliés aux fiches, lien pour continuer ses achats, quantités/suppression identifiées par produit, cibles de 44 px et actions de commande après les articles. Les calculs et la simulation restent identiques.
- Fournisseur : création/import prioritaires, navigation secondaire distincte, recherche toujours visible, filtres détaillés repliables avec compteur actif, indicateurs compacts sur mobile. Export et explications passent après les produits.
- Administration : la revue a reproduit une contradiction entre une correction en attente et « aucune action ». Les corrections publiées à relire apparaissent maintenant dans les compteurs et tâches ; les brouillons/corrections de contenu propres au fournisseur apparaissent dans son espace. Les mises à jour terminées, d'une autre marque ou sans fiche correspondante sont exclues.
- Aperçu : Bebas Neue et Manrope sont désormais servis par `next/font/local`, avec leurs licences SIL. Le blocage de téléchargement Google Fonts est résolu sans changer les polices, les dépendances ou les réglages TLS.

Preuves locales sous Node.js 22 : lint et TypeScript réussis, 172 tests unitaires réussis dont deux nouveaux cas de régression du tableau de bord, 421 contrôles PostgreSQL isolés réussis. Le build local de vérification des polices a réussi ; la validation du dernier produit compilé se fait dans les deux jobs CI. L'aperçu géré a permis de vérifier l'accueil, le catalogue, la fiche, le panier, les filtres fournisseurs et la revue administrative. Un avertissement d'hydratation lié à l'attribut injecté par le navigateur d'inspection n'a pas été masqué dans le code.

Validation compilée et captures : consulter les deux jobs [Verify marketplace de la PR #2](https://github.com/Vincentcreation/FIGHT-GEAR-MARKET/pull/2/checks) sur le dernier commit. Les nouveaux parcours vérifient prix/variantes, stock déjà au panier, retour aux fiches, conservation du panier, filtres repliés et compteurs de contenu après demande de correction/approbation. Le panier et la navigation sont aussi contrôlés à 320, 768, 900 et 1024 px en complément des scénarios 375/1440 px. Les captures PNG des parcours fictifs sont conservées sept jours dans les artefacts `fgm-review-demo` et `fgm-review-supabase` ; aucune donnée réelle ni configuration d'authentification n'y est ajoutée.

Prochaine étape après CI verte : revoir les écrans avec Vincent, puis préparer le premier catalogue autorisé et les services réels suivant [LAUNCH-READINESS.md](./LAUNCH-READINESS.md#revue-produit-avant-le-domaine). Ne pas raccorder le domaine pour présenter la démo locale comme une boutique en vente.

## Dépôt et branche

- Remote vérifié : `https://github.com/Vincentcreation/FIGHT-GEAR-MARKET.git`.
- PR : [#2](https://github.com/Vincentcreation/FIGHT-GEAR-MARKET/pull/2), ouverte, non fusionnée.
- Branche distante : `cursor/supplier-portal-draft-flow-14d6` ; nom local historique : `codex/supplier-accounts`.
- Base `main` lors de la reprise : `858fab48887fe3a7697eeb78ecef927ba8ddef16`.
- Base applicative auditée : `ab2cbd83127200c340cdcb2330a34ccedf905671` ; [CI verte](https://github.com/Vincentcreation/FIGHT-GEAR-MARKET/actions/runs/50847940322).
- Aucune instruction AGENTS préexistante n'a été trouvée dans le dépôt ou ses parents. `AGENTS.md` fixe maintenant les limites de la mission.

## Livraison du pilote

Les retouches essentielles sont implémentées sans nouvelle dépendance, migration ou activation hébergée :

- Accueil : la petite sélection privilégie les fiches illustrées ; une fiche CSV sans photo reste dans le catalogue sans emprunter une image fictive.
- Catalogue : filtres repliés sur mobile, cibles de 44 px, recherche synchronisée avec l'URL, retour/avance cohérents, fermeture au clavier et lien d'évitement vers le contenu.
- Panier : total par marque en USD, champs lisibles et réglages de commission dans un panneau facultatif. Le calcul et la commande restent simulés.
- Fournisseur : première fiche ou CSV proposés dans un catalogue vide ; catalogue placé avant les tableaux de gestion.
- Administrateur : candidatures, corrections et publications placées avant les tableaux de gestion.
- Continuité : instructions du dépôt, roadmap et checklist du premier fournisseur reliées au README. Aucun module supplémentaire n'est nécessaire avant le retour du fournisseur.

## Preuves de validation — démo validée

Référence applicative et scripts validés : `ad9172869e1e6f5583c86fa87d45d722a5c51162` ; [CI complète réussie](https://github.com/Vincentcreation/FIGHT-GEAR-MARKET/actions/runs/51121332656).

Les jobs **demo marketplace** (`157867470083`) et **supabase marketplace** (`157867470710`) ont tous deux réussi. Les 170 tests sont des cas uniques, exécutés dans chaque mode ; ne pas les compter comme 340 fonctionnalités distinctes.

| Vérification | Résultat confirmé |
| --- | --- |
| Qualité et compilation | Lint, TypeScript et builds de production démo/connecté réussis ; 170 tests unitaires réussis |
| Base de données isolée | 421 contrôles PGlite avec fixtures Auth/Storage : migrations, permissions, isolation, révisions, transitions, rollback et conservation des historiques |
| Client | Accueil illustré, recherche/SKU, disciplines, filtres, tri, fiches/variantes/mesures, stock disponible, panier par marque et confirmation simulée |
| Présentation mobile | Produits accessibles sans dérouler tous les filtres ; cibles de 44 px, total en USD, champs du panier, clavier/lien d'évitement ; trois cycles retour/avance avec recherche, tri, stock et nombre de résultats cohérents |
| Fournisseur | Première fiche/CSV, candidature, rejet/correction/validation, marque approuvée, brouillons privés, photos persistantes, variantes, stock, import sans doublon et export d'inventaire |
| Administrateur et isolation | Candidatures/publications prioritaires, rejet et nouvelle soumission, approbation, correction du contenu publié ; autre fournisseur exclu des fiches privées et données de marque |
| Fonctions conservées | Pause/reprise, commandes déjà acceptées, devis et suivi simulés, support/retours, comptes et tableaux de gestion ; récupération des réponses incertaines par rafraîchissement |
| Visuel et erreurs | Parcours essentiels à 375 et 1440 px, contrôles de débordement global et d'erreurs JavaScript réussis ; logo PNG, couleurs et fallback texte validés |

Les vérifications locales ont également réussi : lint, `tsc --noEmit`, 170 tests et 421 contrôles PGlite. L'aperçu interactif a confirmé l'accueil illustré, le catalogue et les champs après effacement/retour/avance.

Les assertions navigateur attendent les valeurs et résultats rendus, avec un délai limité ; le changement d'URL seul ne prouve pas la fin d'une navigation React. Elles conservent les valeurs attendues et échouent si l'incohérence persiste.

Les tests connectés utilisent des doublures HTTP locales. Ils ne prouvent pas le fonctionnement d'un vrai service Auth, email ou Storage. Le checkpoint documentaire qui suit n'altère pas le code applicatif vérifié ci-dessus ; vérifier aussi les checks du head réel de la PR avant de reprendre.

## Prochaine action concrète

### Positionnement Thaïlande

La retouche éditoriale demandée après le pilote met en avant **« From Thailand. For every round. »** : fournisseurs basés en Thaïlande et modèle d'expédition directe depuis ce pays vers l'Amérique du Nord et d'autres destinations confirmées. Elle couvre accueil, catalogue, footer, About, Help, Sell et description SEO. La FAQ distingue expédition et fabrication ; les routes, transporteurs, suivi et engagements de livraison restent à confirmer avant vente. Aucune garantie de fiabilité ni origine de fabrication universelle n'est ajoutée.

Cette retouche ne change ni données de démo, ni logique, ni permissions, ni services. Sa référence est le commit de cette mise à jour ; consulter les [checks du head de la PR #2](https://github.com/Vincentcreation/FIGHT-GEAR-MARKET/pull/2/checks) pour les builds et parcours correspondants. Les références chiffrées ci-dessus documentent le pilote validé avant cette retouche. Le premier fournisseur doit maintenant confirmer son établissement et le départ des colis en Thaïlande, plus l'origine de fabrication propre à chaque produit, suivant la checklist mise à jour.

Pour cette retouche, les vérifications locales sous Node.js 22 ont réussi : lint, TypeScript, 170 tests unitaires et 421 contrôles PostgreSQL isolés. Le build local reste soumis à la limite Google Fonts déjà documentée ; les builds et parcours compilés sont vérifiés dans la CI de la PR.

### Rencontre fournisseur après la revue produit

Après le retour visuel de Vincent, préparer une rencontre de **18 minutes avec un fournisseur**, puis obtenir **cinq à dix modèles autorisés** suivant la [checklist précise](./LAUNCH-READINESS.md#checklist-précise--premier-fournisseur-réel). Le [déroulé de présentation](./LAUNCH-READINESS.md#présentation-courte--18-minutes) est prêt. Aucun contact n'a été envoyé. Corriger les défauts essentiels avant d'ajouter un module.

## Reprendre sans dériver

1. Lire `AGENTS.md`, puis `ROADMAP.md` et la checklist dans `LAUNCH-READINESS.md`.
2. Vérifier remote, arbre de travail, head réel et checks de la PR #2 ; ne pas écraser de changement concurrent.
3. Utiliser la démo par défaut. Les vrais services restent inactifs ; le mode connecté des tests utilise des réponses HTTP fictives.
4. Vérifier les parcours client/fournisseur/admin et le retour visuel de Vincent avant le raccordement du domaine. Préparer ensuite un catalogue autorisé ; ne pas ajouter un module pour remplacer cette validation.

## Vérifications

```bash
npm run lint
npx tsc --noEmit
node --import tsx --test scripts/*.test.ts
npm run verify:supplier-database
```

Les builds et parcours navigateur compilés sont exécutés dans GitHub Actions en modes `demo` et `supabase`. En Work Mode, l'aperçu interactif utilise uniquement le daemon `sites-preview`. Les polices locales suppriment le téléchargement Google Fonts lors du build ; conserver leurs licences et la vérification TLS normale.

## Limites et retour arrière

- Démo navigateur locale : données non partagées entre appareils/profils, comptes de démo interchangeables ; ce n'est pas une connexion fournisseur réelle.
- Supabase hébergé, emails, Storage, déploiement public et paiements non activés. Les fixtures ne valident pas leurs réglages réels.
- Catalogue et tableaux couvrent les lignes chargées ; pagination serveur complète encore nécessaire pour de gros volumes.
- Aucun stock réservé/déduit ; devis, livraison et retours restent simulés. Les URLs de photos déjà signées expirent normalement.
- Cette mission n'ajoute aucune migration. Un retour arrière concerne uniquement le commit applicatif et les documents : créer un commit de réversion/relecture sur une branche, sans force-push, sans fusion ni changement de production. Préserver les changements plus récents et les données navigateur.
- Avant toute mise en service future : autorisation explicite, environnement dédié, plan de sauvegarde/restauration testé et checklist commerciale/technique signée.
