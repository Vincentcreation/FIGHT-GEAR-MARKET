# FGM — préparation des vrais comptes

État au 24 décembre 2026 : code préparé sur la PR #2, services hébergés non
activés. La démo privée existante reste en mode `demo`. Ce document ne vaut pas
autorisation de dépense, de fusion ni de mise en production.

## Parcours préparé

- Acheteur : `/account` → inscription avec confirmation du mot de passe → email
  → confirmation → connexion → demandes privées et paramètres.
- Fournisseur : `/sell` → inscription → email → candidature → revue admin →
  catalogue privé, import, photos et demande de publication.
- Email absent : renvoi dans l'écran après inscription ou depuis
  `/account/confirm-email?for=account` et `?for=sell`. Une réponse positive reste
  conditionnelle, sans annoncer qu'une adresse possède un compte. La page laisse
  revenir à la connexion ou recommencer avec une autre adresse.
- Lien expiré/refusé : message générique et accès au renvoi ; descriptions du
  fournisseur d'authentification retirées de l'URL et jamais affichées.
- Inscription/récupération : mots de passe de 12 à 128 caractères, sans les
  transformer. Les champs d'inscription sont retirés après attente de confirmation.
- Le renvoi appelle `auth.resend({type: "signup"})`, sans créer un nouveau compte,
  modifier les rôles ou approuver une marque. Le délai de 60 secondes est une aide
  d'interface, pas un mécanisme serveur anti-abus.
- Les sessions et liens entrants restent gérés par le SDK Supabase existant.
  Aucune clé privilégiée, attribution de rôle par métadonnées ni nouvelle migration.

## Décisions encore nécessaires

L'inventaire connecté ne contient aucun projet FGM. Les trois projets visibles
appartiennent à d'autres applications et doivent rester intacts. La seule
organisation visible, **Vincentcreation's Org**, est sur le plan **Pro**.

1. Vincent choisit l'organisation ou maintient la préparation locale. La question
   est posée ; aucune réponse n'a encore été reçue lors de cette préparation.
2. Après ce choix, demander le devis de création d'un projet **FGM pilot** dédié.
   Faire approuver le montant et sa périodicité s'ils sont non nuls avant création.
   Le coût n'a pas encore été demandé et aucun crédit gratuit n'est présumé.
3. Retenir une URL de préproduction séparée de la démo existante et un expéditeur
   email utilisable. Ne pas raccorder le domaine Namecheap ni modifier ses DNS
   dans cette passe sans le périmètre correspondant.

## Activation sur l'environnement dédié

1. Vérifier à nouveau l'organisation, le projet, la région et le budget autorisés.
   Appliquer les neuf migrations existantes dans leur ordre de nom, puis vérifier
   tables, fonctions, RLS, règles Storage et diagnostics de sécurité. Conserver
   les limites et la confidentialité déjà testées, sans droits supplémentaires.
2. Construire la préproduction avec `NEXT_PUBLIC_FGM_DATA_MODE=supabase`, son URL
   Supabase et sa clé **publishable**. Ces variables publiques sont intégrées au
   build. Aucune clé `service_role` ni aucun secret SMTP dans le navigateur, Git,
   les captures ou les logs. Garder les variables de la démo inchangées.
3. Configurer l'URL du site et les redirections exactes de cette préproduction :
   `/account`, `/sell`, `/account/update-password`. Vérifier les modèles de
   confirmation et récupération, la confirmation email activée, la politique de
   mot de passe et les limites serveur. Éviter les jokers généraux.
4. Configurer un SMTP adapté aux destinataires du pilote et vérifier l'identité
   d'expédition avec le service retenu. Le SMTP intégré Supabase vise les essais
   avec les adresses de l'équipe et ne permet pas d'ouvrir les inscriptions
   fournisseurs. **Ne pas ajouter un fournisseur à l'organisation Supabase pour
   contourner cette restriction.** Conserver les secrets côté service et faire
   approuver tout coût ou changement DNS avant son activation.
5. Vincent crée/confirme son propre compte via Auth ; il choisit son mot de passe.
   Vérifier l'UUID Auth avant d'attribuer le premier rôle admin par la procédure
   de confiance décrite dans le README. Les autres inscriptions restent des
   identités sans rôle fournisseur jusqu'à approbation administrative.

Références officielles consultées : [SMTP](https://supabase.com/docs/guides/auth/auth-smtp),
[redirections](https://supabase.com/docs/guides/auth/redirect-urls),
[renvoi de confirmation](https://supabase.com/docs/reference/javascript/auth-resend).

## Recette hébergée obligatoire avant le premier fournisseur

Utiliser des boîtes autorisées et contrôlées par les testeurs. Ne pas envoyer
d'invitations ou d'emails réels à un fournisseur sans son accord. Enregistrer le
résultat et la date de chaque essai, sans mot de passe ni jeton.

- [ ] Acheteur et candidat fournisseur : email reçu, bon retour après clic,
  renvoi, lien expiré/réutilisé, connexion et rechargement sur deux appareils.
- [ ] Récupération : email reçu, mot de passe renouvelé par l'utilisateur,
  ancienne/nouvelle connexion, expiration et comportement des sessions vérifiés.
- [ ] Acheteur, fournisseur A, fournisseur B, admin et visiteur : accès directs
  aux routes et données ; aucun contact, brouillon ou fichier privé d'autrui.
- [ ] Le candidat confirmé ne peut ni s'attribuer un rôle ni publier. L'admin
  approuve la candidature ; seul le catalogue de sa marque devient modifiable.
- [ ] Photos : téléchargement autorisé, aperçu, publication, pause et accès
  privé/public corrects dans le vrai Storage, y compris depuis une autre session.
- [ ] Demande de correction → nouvelle soumission → publication → catalogue
  public, à 375 et 1440 px, avec cinq à dix modèles et photos autorisés.
- [ ] Sauvegarde/restauration et retour à la version précédente vérifiés sur
  l'environnement isolé. Pour arrêter un essai : restreindre l'accès au pilote et
  revenir à la configuration précédente, sans effacer les comptes/données.

## Preuves disponibles et limites

Les tests locaux utilisent des comptes fictifs, des réponses HTTP Auth simulées
et PostgreSQL/PGlite isolé. La CI compile les modes démo et connecté et exécute
les parcours navigateur complets. Ces preuves ne valident ni une vraie boîte
mail, ni un projet Supabase hébergé, ni une restauration de ce projet.

L'historique des commandes rapides demeure local au navigateur. Les demandes de
devis partagées sont préparées en simulation. Les comptes réels ne rendent pas
automatiquement les paiements, réservations de stock ou expéditions opérationnels.
Les critères commerciaux restent dans [LAUNCH-READINESS.md](./LAUNCH-READINESS.md).
