# FGM — roadmap du pilote fournisseurs

Mission du 22 décembre 2026 : une démo professionnelle à présenter aux premiers fournisseurs. Le pilote commercial et les services réels restent une étape distincte.

## Priorité actuelle — vrais comptes sur environnement dédié

Vincent autorise la suite des comptes réels. La préparation complète le parcours
d'inscription/confirmation pour les acheteurs et fournisseurs : renvoi d'email,
lien expiré, retour vers la connexion, confirmation du mot de passe et validation
12–128 caractères commune au formulaire et à l'appel SDK. Les rôles restent
attribués en base, après revue pour les fournisseurs.

Validation locale : lint, TypeScript, **185 tests unitaires uniques** et **421
contrôles PostgreSQL isolés**. Les nouveaux cas navigateur à 375/1440 px doivent
passer dans les deux jobs du [head PR #2](https://github.com/Vincentcreation/FIGHT-GEAR-MARKET/pull/2/checks).

Le projet **Fight Gear Market — Pilot** est créé dans **Vincentcreation's Org**,
Canada, référence `cemfxuyzvgxewbnuldqn`, devis de 10 USD/mois supplémentaires.
Neuf migrations existantes appliquées et historique aligné ; huit tables RLS,
21 politiques, photos privées. Les lectures REST réelles du catalogue passent,
les six tables privées refusent l'anonyme, et les diagnostics complets ne signalent
aucun warning/critical. Aucun utilisateur Auth ni email créé par ces contrôles.

**Raccordement réalisé le 25 décembre :** [préproduction privée connectée](https://fight-gear-market-pilot.jocosegoldfish3.chatgpt.site),
version 1, réservée au propriétaire. Elle reprend l'accueil illustré et les vrais
formulaires de comptes ; le footer distingue le pilote du mode local. Builds,
TypeScript et lectures du catalogue partagé réussis, sans créer d'utilisateur ni
envoyer d'email. Les données de la démo existante restent locales.

Site URL et les trois redirections Auth exactes sont également enregistrés et
relus dans Supabase, confirmation obligatoire conservée.

**Prochaine étape :** configurer le SMTP puis créer le premier admin via une
identité Auth confirmée. L'email admin et le domaine acheté
ont été demandés à Vincent ; ne pas les deviner.
[REAL-ACCOUNTS.md](./REAL-ACCOUNTS.md) conserve le projet à réutiliser et la recette
avec des utilisateurs distincts. Les autres applications et la démo privée
restent intactes ; aucun domaine, paiement ou production modifié.

## Revue du produit avant le domaine — étape précédente

### Stabilisation du 24 décembre — périmètre fermé

La passe autorisée après la revue du site conserve l'accueil illustré. Elle traite
deux causes de plantage et leur retour utilisateur, sans nouveau module :

| Défaut | Correction | Preuve demandée |
| --- | --- | --- |
| Panier/historique enregistrés de forme invalide | Validation du JSON, conservation des lignes valides et des montants historiques, normalisation des doublons et message de récupération | Huit tests unitaires supplémentaires ; cas navigateur JSON invalide/mixte et rechargement |
| Sauvegarde navigateur pleine ou bloquée | Effets automatiques protégés, avertissement persistant et checkout simulé bloqué après échec de persistance | Cas navigateur client/fournisseur/admin à 375/1440 px, sans erreur JavaScript |

Validation locale : lint, TypeScript, **180 tests uniques** et **421 contrôles
PostgreSQL isolés** réussis. Les builds et parcours complets démo/connecté sont
à vérifier sur le [head de la PR #2](https://github.com/Vincentcreation/FIGHT-GEAR-MARKET/pull/2/checks),
avec les captures `storage-quota-*` et `storage-blocked-*` dans les artefacts CI.
Le premier run a passé toutes les suites mais atteint sa limite de 20 minutes
au nettoyage, après une installation Chromium particulièrement lente. Le workflow
dispose désormais de 30 minutes et permet le remplacement des artefacts en reprise.
Ces tests ne prouvent pas les services Auth/email/Storage hébergés ni un paiement.

Le bloc suivant reste celui des comptes partagés et de la persistance réelle,
à préparer sur un environnement dédié explicitement autorisé, avec un fournisseur
et un petit catalogue confirmés. Ne pas prolonger cette passe par des retouches
facultatives ni raccorder le domaine pour masquer les limites de la démo.

Vincent souhaite finaliser l'expérience avant d'utiliser son nom de domaine réservé. La passe `a6d411b9` corrige les défauts observés, sans ajouter de module ni activer de service :

| Écran | Correction livrée | Validation |
| --- | --- | --- |
| Produit | Prix de la variante choisie bien visible, état explicite quand le stock est déjà au panier | Parcours de sélection et limite de stock ajoutés |
| Panier | Visuels et liens vers les fiches, poursuite des achats, articles avant confirmation, contrôles identifiés et tactiles | Navigation sans perte du panier ; largeurs de 320 à 1440 px |
| Fournisseur | Produits avant export/aide, filtres détaillés repliables avec compteur, indicateurs mobiles compacts et actions hiérarchisées | Filtres combinés, repli sans perte du résultat, export et isolation conservés |
| Administration | Corrections de contenu comptées et reliées aux tâches de revue/révision | Deux tests unitaires et parcours admin/fournisseur après rejet/approbation |
| Présentation | Mêmes polices embarquées avec leurs licences | Build local sans téléchargement Google Fonts ; aperçu disponible pour QA |

Local : lint, TypeScript, 172 tests et 421 contrôles PostgreSQL réussis. [Validation compilée et captures sur la PR #2](https://github.com/Vincentcreation/FIGHT-GEAR-MARKET/pull/2/checks). La [grille de préparation avant domaine](./LAUNCH-READINESS.md#revue-produit-avant-le-domaine) distingue ce produit de démonstration et les conditions nécessaires pour vendre.

## Point de départ vérifié

- Dépôt : `Vincentcreation/FIGHT-GEAR-MARKET` ; PR [#2](https://github.com/Vincentcreation/FIGHT-GEAR-MARKET/pull/2), ouverte et non fusionnée.
- Référence auditée : `ab2cbd83127200c340cdcb2330a34ccedf905671`.
- [Validation de départ](https://github.com/Vincentcreation/FIGHT-GEAR-MARKET/actions/runs/50847940322) : builds démo/connecté, 170 tests unitaires, 421 contrôles PostgreSQL et parcours navigateur à 375/1440 px réussis.
- Démo en anglais, 21 produits illustratifs et trois marques fictives. Auth/Storage hébergés et paiements réels non activés.

## Livraison clôturée — démo validée

Les six priorités P0 ci-dessous sont terminées. Référence validée : `ad9172869e1e6f5583c86fa87d45d722a5c51162` ; [CI démo/connecté réussie](https://github.com/Vincentcreation/FIGHT-GEAR-MARKET/actions/runs/51121332656), 170 tests unitaires, 421 contrôles PostgreSQL et parcours complets à 375/1440 px. Aucun service hébergé ni paiement n'est activé.

## Priorités de cette livraison — terminées

| Priorité | Résultat recherché | Preuve de clôture |
| --- | --- | --- |
| Terminé — P0 — vitrine | Conserver une identité lisible et des produits illustrés sur l'accueil ; aucun visuel fictif copié sur un vrai produit fournisseur | Images locales chargées, sélection d'accueil vérifiée même après publication d'une fiche sans photo |
| Terminé — P0 — mobile | Accéder rapidement aux produits, ouvrir/fermer les filtres et retrouver une recherche cohérente avec l'URL | Parcours 375/1440 px, navigation au clavier, effacement et trois cycles retour/avance avec recherche/tri/stock |
| Terminé — P0 — panier | Comprendre le sous-total, le port fictif et le total par marque ; garder les réglages de commission à disposition pour la présentation | Commande simulée et taux figé inchangés ; montant total explicite |
| Terminé — P0 — fournisseur | Trouver immédiatement son catalogue ou comment créer sa première fiche | Première fiche/CSV accessibles ; catalogue avant les tableaux de gestion |
| Terminé — P0 — administration | Trouver les candidatures et publications à traiter avant les statistiques | Validation/rejet/correction/publication réussis dans les suites existantes |
| Terminé — P0 — continuité | Conserver les instructions, le point de reprise et une checklist exploitable | `AGENTS.md`, `POINT-DE-REPRISE.md`, `LAUNCH-READINESS.md` reliés au README |

Le détail des résultats et les références des tests de cette livraison figurent dans [POINT-DE-REPRISE.md](./POINT-DE-REPRISE.md). La matrice complète de validation reste attachée au commit de la PR.

## Définition de « démo validée »

1. Client : accueil → catalogue/recherche/filtres → fiche/variante → panier d'une marque → confirmation simulée.
2. Fournisseur : candidature → demande de correction → validation admin → profil de marque → brouillon ou import → photos/variantes/stock → soumission.
3. Administration : demande de correction ou approbation → fiche publique ; autres marques privées inaccessibles.
4. Mise en pause, correction de contenu, commandes et support existants restent fonctionnels.
5. Les parcours essentiels passent en production compilée aux largeurs 375 et 1440 px, sans erreur JavaScript ni débordement global ; les états vides/erreurs restent compréhensibles.
6. Aucun service payant, paiement réel, changement de production ou fusion de PR.

## Prochaine étape après validation

Positionnement retenu : fournisseurs basés en Thaïlande et expédition directe depuis la Thaïlande, d'abord vers l'Amérique du Nord puis d'autres destinations confirmées. L'accueil, le catalogue, le footer, les pages About/Help/Sell et les métadonnées portent ce message, en gardant frappe, grappling et entraînement. Le pays de fabrication reste à vérifier par modèle ; la fiabilité et les délais réels doivent être prouvés avant toute garantie.

Après la revue du produit avec Vincent, présenter la démo à **un fournisseur pilote**, recueillir son retour et obtenir un petit catalogue autorisé (cible : cinq à dix modèles). Utiliser la [checklist du premier fournisseur](./LAUNCH-READINESS.md#checklist-précise--premier-fournisseur-réel). Aucun contact externe n'est envoyé automatiquement.

L'ouverture de comptes réels partagés exige ensuite un environnement dédié explicitement autorisé, des essais Auth/Storage hébergés et des droits vérifiés avec des comptes distincts. Les ventes exigent en plus les accords, le transport, les retours, le paiement et les responsabilités confirmés.

## À ne pas ajouter avant le retour du fournisseur

Paiement intégré, règlements multivendeurs, coupons, avis, programmes de fidélité, recommandations IA, nouvelles intégrations transport ou refonte complète du design. Les fonctions de devis/support/gestion déjà préparées restent disponibles ; elles n'élargissent pas cette mission.

## Documents de référence

- [AGENTS.md](./AGENTS.md) : limites et méthode de travail.
- [POINT-DE-REPRISE.md](./POINT-DE-REPRISE.md) : état technique vérifié et reprise.
- [LAUNCH-READINESS.md](./LAUNCH-READINESS.md) : démonstration et critères avant fournisseur/vente réels.
- [PLAN-MARKETPLACE.md](./PLAN-MARKETPLACE.md) : hypothèses commerciales à confirmer, pas des services actifs.
- [README.md](./README.md) : lancement local, fonctionnalités et vérifications.
