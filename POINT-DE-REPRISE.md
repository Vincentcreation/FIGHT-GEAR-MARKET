# FGM — point de reprise

Mis à jour le 22 décembre 2026. Ce document concerne uniquement Fight Gear Market.

## Dépôt et branche

- Remote vérifié : `https://github.com/Vincentcreation/FIGHT-GEAR-MARKET.git`.
- PR : [#2](https://github.com/Vincentcreation/FIGHT-GEAR-MARKET/pull/2), ouverte, non fusionnée.
- Branche distante : `cursor/supplier-portal-draft-flow-14d6` ; nom local historique : `codex/supplier-accounts`.
- Base `main` lors de la reprise : `858fab48887fe3a7697eeb78ecef927ba8ddef16`.
- Base applicative auditée : `ab2cbd83127200c340cdcb2330a34ccedf905671` ; [CI verte](https://github.com/Vincentcreation/FIGHT-GEAR-MARKET/actions/runs/50847940322).
- Aucune instruction AGENTS préexistante n'a été trouvée dans le dépôt ou ses parents. `AGENTS.md` fixe maintenant les limites de la mission.

## Mission en cours

Finaliser la présentation du pilote sans étendre ses fonctions. Les retouches portent sur les filtres mobiles/recherche, la sélection illustrée de l'accueil, le panier, l'entrée fournisseur et l'ordre des tâches d'administration.

La validation finale de ce changement et son SHA seront consignés ici après les tests. Les résultats de la base ne doivent pas être utilisés comme preuve d'une nouvelle version non testée.

## Reprendre sans dériver

1. Lire `AGENTS.md`, puis `ROADMAP.md` et la checklist dans `LAUNCH-READINESS.md`.
2. Vérifier remote, arbre de travail, head réel et checks de la PR #2 ; ne pas écraser de changement concurrent.
3. Utiliser la démo par défaut. Les vrais services restent inactifs ; le mode connecté des tests utilise des réponses HTTP fictives.
4. Vérifier les parcours client/fournisseur/admin existants avant d'ajouter une fonction. La prochaine étape après clôture est un retour fournisseur et un catalogue autorisé, pas un nouveau module.

## Vérifications

```bash
npm run lint
npx tsc --noEmit
node --import tsx --test scripts/*.test.ts
npm run verify:supplier-database
```

Les builds et parcours navigateur compilés sont exécutés dans GitHub Actions en modes `demo` et `supabase`. En Work Mode, l'aperçu interactif utilise uniquement le daemon `sites-preview`. Le poste peut ne pas pouvoir télécharger Google Fonts pour un build local ; ne pas désactiver TLS. La CI vérifie le vrai build.

## Limites et retour arrière

- Démo navigateur locale : données non partagées entre appareils/profils, comptes de démo interchangeables ; ce n'est pas une connexion fournisseur réelle.
- Supabase hébergé, emails, Storage, déploiement public et paiements non activés. Les fixtures ne valident pas leurs réglages réels.
- Catalogue et tableaux couvrent les lignes chargées ; pagination serveur complète encore nécessaire pour de gros volumes.
- Aucun stock réservé/déduit ; devis, livraison et retours restent simulés. Les URLs de photos déjà signées expirent normalement.
- Cette mission n'ajoute aucune migration. Un retour arrière concerne uniquement le commit applicatif et les documents : créer un commit de réversion/relecture sur une branche, sans force-push, sans fusion ni changement de production. Préserver les changements plus récents et les données navigateur.
- Avant toute mise en service future : autorisation explicite, environnement dédié, plan de sauvegarde/restauration testé et checklist commerciale/technique signée.
