# FGM — préparation des vrais comptes

État au 25 décembre 2026 : le projet Supabase dédié et ses neuf migrations sont
prêts. Une préproduction privée distincte est publiée avec les vrais comptes
Supabase et le catalogue partagé. Le site de revue existant reste en mode `demo`.
Les liens Auth sont configurés ; l'envoi d'emails et le premier compte admin restent à finaliser ;
aucun utilisateur Auth, email réel, paiement ou lancement commercial n'a été créé
par cette passe.
Ce document ne vaut pas autorisation de dépense supplémentaire ni de fusion.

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

## Projet dédié créé — à réutiliser

| Élément | Valeur vérifiée |
| --- | --- |
| Nom | Fight Gear Market — Pilot |
| Organisation | Vincentcreation's Org — plan Pro |
| Référence | `cemfxuyzvgxewbnuldqn` |
| Région | Canada — `ca-central-1` |
| État | `ACTIVE_HEALTHY` |
| Tableau de bord | [Ouvrir le projet](https://supabase.com/dashboard/project/cemfxuyzvgxewbnuldqn) |
| API | `https://cemfxuyzvgxewbnuldqn.supabase.co` |
| Devis de création annoncé | 10 USD/mois supplémentaires |
| Source applicative | `3ef17e9ec77c033ff345a989431460a4dbcbaef2` |

Les autres projets Supabase sont restés intacts. **Ne pas créer un second projet
FGM.** Le devis concerne ce projet ; aucun SMTP, abonnement, option ou changement
de plan supplémentaire n'a été activé.

Contrôles réalisés sur le projet hébergé :

- Neuf migrations appliquées depuis les fichiers existants, sans modifier leur
  SQL. L'outil leur attribuait des dates d'application : les neuf versions de
  suivi ont été alignées sur leurs timestamps Git, après contrôle des noms,
  unicité, nombres de statements et longueurs des sources. Le schéma n'a pas été
  rejoué pour cette correction de suivi.
- Huit tables publiques avec RLS et 21 politiques ; zéro utilisateur Auth,
  compte marketplace, candidature, produit ou objet Storage.
- Trois marques fictives provenant des migrations de démonstration. Elles ne
  constituent pas des fournisseurs réellement engagés.
- Bucket `fgm-product-photos` privé, limité à WebP et 2 MiB par fichier.
- Aucun droit anonyme de lecture sur les six tables privées ; aucun droit client
  d'insérer/modifier les rôles dans `marketplace_accounts`. La RPC d'approbation
  fournisseur refuse l'exécution anonyme ; aucune fonction `SECURITY DEFINER`
  n'est exposée dans `public`.
- SDK Supabase réel sous Node.js 22.24.0, avec la clé publishable : lecture des
  trois marques et du catalogue vide réussie ; les six lectures privées sont
  refusées par l'API avec `42501`. L'endpoint Auth répond et exige la confirmation
  email. Aucun appel d'inscription, email ou écriture métier pendant ce contrôle.
- `get_issues` : contrôles sécurité, performance et santé complets, sans problème
  de niveau warning/critical. L'information initiale sur l'allocation fixe des
  connexions Auth reste un réglage à revoir en cas de montée en charge.

## Raccordement restant

La préproduction est publiée à [Fight Gear Market — Pilot](https://fight-gear-market-pilot.jocosegoldfish3.chatgpt.site),
réservée au propriétaire. Site `appgprj_6b2e947e4ac48191812dc0c13510338a`, version 1,
source `607131980773282edbda895eb3fbee5c37ffca00`, déploiement
`appgdep_6b2e9648058081918c7fa87e7dcba16e` réussi, révision d'environnement 1.
La clé publishable et les deux autres valeurs publiques sont configurées via
Sites et dans des fichiers locaux ignorés pour le build. Aucun secret privilégié
n'est placé dans le code. Les données proviennent du projet existant, sans
nouvelle branche Supabase, copie de base ou nouvelle migration.

Le wrapper Sites/Vinext et ses dépendances verrouillées reprennent l'adaptateur
de la démo déjà hébergée. `src/` et `public/` ont été comparés octet par octet au
dépôt canonique avant publication. Le dépôt canonique conserve Next.js et son
propre lockfile. Le footer distingue désormais « Pilot marketplace. » du mode
local ; les commandes restent simulées dans les deux cas.

QA dans l'aperçu géré : accueil avec le combattant, trois marques chargées depuis
Supabase, catalogue sans fiche publiée, formulaires client/fournisseur avec
confirmation du mot de passe et accès à la récupération. Aucun formulaire
d'inscription n'a été soumis et aucun mot de passe n'a été saisi. Cela ne valide
pas une vraie session ni la réception d'un email. Les builds et TypeScript de
l'adaptateur sont réussis ; les parcours 375/1440 px restent contrôlés en CI avec
les services fictifs.

L'URL du site et ses trois retours Auth exacts ont été enregistrés et relus dans
Supabase le 25 décembre : `/account`, `/sell`, `/account/update-password`, tous
sous l'origin du pilote privé. Aucun wildcard ajouté. La confirmation email reste
obligatoire et les connexions anonymes sont désactivées. Les modèles et la
politique serveur n'ont pas été modifiés. La page Emails confirme que l'envoi
utilise encore le service intégré ; aucun SMTP personnalisé n'est activé.

Il reste à configurer un expéditeur email utilisable.
L'adresse admin souhaitée et le domaine Namecheap ont été demandés à Vincent.
Le premier administrateur doit créer/confirmer son identité Auth et choisir son
propre mot de passe avant toute attribution de rôle. Les vraies sessions, la
réception des emails et Storage restent à tester avec des identités distinctes.
Le domaine et les DNS Namecheap restent inchangés.

## Activation sur l'environnement dédié

1. Réutiliser le projet dédié ci-dessus et vérifier son état. Les neuf migrations
   sont déjà appliquées et alignées ; comparer l'historique au dépôt avant toute
   nouvelle intervention. Ne pas les rejouer ni élargir leurs droits. Conserver
   les contrôles du schéma, des fonctions, de RLS et de Storage.
2. Raccordement réalisé : `NEXT_PUBLIC_FGM_DATA_MODE=supabase`, URL du projet et
   clé **publishable**, dans la préproduction privée uniquement. Ces variables
   sont intégrées au build. Garder les valeurs de la démo inchangées et ne jamais
   mettre une clé `service_role` ou un secret SMTP dans le navigateur ou Git.
3. URL du site et redirections exactes configurées et relues dans Supabase.
   Site URL : `https://fight-gear-market-pilot.jocosegoldfish3.chatgpt.site`.
   Ce même origin est autorisé avec `/account`, `/sell`, `/account/update-password`.
   La confirmation email est activée et les connexions anonymes désactivées.
   Il reste à tester les modèles de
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

Les tests locaux et CI utilisent des comptes fictifs, des réponses HTTP Auth
simulées et PostgreSQL/PGlite isolé. La [CI applicative validée](https://github.com/Vincentcreation/FIGHT-GEAR-MARKET/actions/runs/51625581958)
compile les deux modes et vérifie 185 tests unitaires, 421 contrôles PostgreSQL
et les parcours navigateur à 375/1440 px. Les contrôles hébergés ci-dessus
complètent cette preuve pour le schéma et les lectures anonymes seulement.
Ils ne valident pas une boîte mail, les parcours de vrais utilisateurs,
les uploads Storage ou la restauration de ce projet.

L'historique des commandes rapides demeure local au navigateur. Les demandes de
devis partagées sont préparées en simulation. Les comptes réels ne rendent pas
automatiquement les paiements, réservations de stock ou expéditions opérationnels.
Les critères commerciaux restent dans [LAUNCH-READINESS.md](./LAUNCH-READINESS.md).
