# Fight Gear Market — préparation au lancement

Le dépôt prépare une démonstration commerciale de la marketplace. Les nouvelles images sont des illustrations de démonstration, les marques initiales sont fictives, les commandes sont simulées et aucun paiement réel n'est encaissé. Le mode connecté est préparé dans le code et les migrations ; les services hébergés restent à activer et à tester.

État technique et preuves : [POINT-DE-REPRISE.md](./POINT-DE-REPRISE.md). Priorités du pilote : [ROADMAP.md](./ROADMAP.md).

## Revue produit avant le domaine

Le nom de domaine est réservé selon Vincent. Il reste distinct de l'hébergement et de l'ouverture des ventes. Cette revue ne modifie ni DNS ni production et ne constitue pas une autorisation de mise en ligne.

| Ordre | Résultat à obtenir | Critère pour avancer |
| --- | --- | --- |
| 1. Expérience | Client, fournisseur et admin comprennent leur prochaine action ; affichage mobile et ordinateur lisible | Parcours compilés verts sur la PR #2 et retour visuel de Vincent sur accueil, fiche, panier et espace fournisseur |
| 2. Vrai catalogue | Un fournisseur établi en Thaïlande et cinq à dix modèles autorisés | Droits écrits, photos propres aux modèles, variantes/SKU, prix/devise, mesures et stock confirmés ; répétition import → correction → publication |
| 3. Fonctionnement réel | Comptes partagés privés et suivi fiable des commandes | Environnement dédié et budget autorisés ; vrais essais Auth/email/Storage et rôles distincts, sauvegarde/restauration, réservation/gestion du stock et flux de paiement retenu validés |
| 4. Transport et service | Un premier marché réellement desservi, coûts et responsabilités explicites | Départ de Thaïlande, devis daté, colis test suivi, droits/taxes, retours, support, commission et règlement convenus |
| 5. Domaine et ouverture | Mise en service du produit validé | Hébergement retenu, configuration et HTTPS vérifiés, tests sur l'environnement final puis autorisation explicite avant publication/vente |

Les retouches de cette passe portent sur la visibilité du prix, le retour du panier vers les produits, l'accès plus rapide au catalogue fournisseur et les corrections à traiter dans le tableau de bord. Les polices sont désormais embarquées pour rendre les builds reproductibles. La grille complète ci-dessous reste nécessaire avant les comptes fournisseurs et ventes réels : les commandes, frais et marques de démonstration n'en constituent pas la preuve.

La stabilisation du 24 décembre ajoute la récupération des paniers/historiques
locaux abîmés et un avertissement quand le navigateur ne sauvegarde plus. Les
lignes valides et montants historiques sont conservés ; un échec de persistance
bloque le checkout simulé. Ces protections ne remplacent pas les comptes partagés,
les sauvegardes serveur ou la réservation du stock requis à l'étape 3.

## Checklist précise — premier fournisseur réel

Les cases ci-dessous représentent des preuves à obtenir. Aucune marque réelle, autorisation, entente ou activation n'est présumée acquise.

### Avant la rencontre de présentation

- [ ] **Vincent — fournisseur cible :** choisir une marque et un contact habilité à décider ; prévoir une démonstration de 15 à 20 minutes.
- [ ] **Vincent — version :** ouvrir la version validée de la PR #2, avec son badge DEMO et sa CI verte. Utiliser un profil navigateur de présentation distinct, sans données personnelles de clients ni essais anciens qui masquent les exemples.
- [ ] **Présentateur — parcours :** répéter accueil → discipline → recherche → fiche/variante → panier/total → commande simulée, puis candidature → correction/approbation → CSV ou brouillon → photo → publication.
- [ ] **Présentateur — transparence :** préciser que les marques, photos et mesures initiales sont fictives, le port de 18 USD et la commission sont des exemples, et qu'aucun paiement n'est encaissé.
- [ ] **Présentateur — appareils :** présenter la version mobile et ordinateur. En démo locale, les données appartiennent à un navigateur/profil : un deuxième appareil ne partage pas automatiquement les brouillons ni les comptes.

### Petit catalogue à demander au fournisseur

| À obtenir | Preuve et critère d'acceptation | Responsable |
| --- | --- | --- |
| Identité de marque | Nom public, ville/pays, description courte, site éventuel et personne habilitée ; coordonnées privées distinctes de la page publique | Fournisseur + Vincent |
| Ancrage thaïlandais | Fournisseur établi en Thaïlande et adresse réelle de départ des colis en Thaïlande confirmées ; vérifier séparément le pays de fabrication de chaque modèle avant toute mention « Made in Thailand » | Fournisseur + Vincent |
| Droits de publication | Accord écrit autorisant FGM à présenter les marques, textes et photos des modèles retenus ; pays/restrictions de vente précisés | Fournisseur + Vincent |
| Cinq à dix modèles | Nom, catégorie, description, matières/entretien/coupe et référence fournisseur pour chaque modèle | Fournisseur |
| Variantes | Une ligne par taille/poids/couleur vendable ; SKU stable et unique, prix/devise et stock confirmé | Fournisseur |
| Photos | Au moins une image autorisée et nette par modèle ; cible de présentation : 1200 px ou plus sur le grand côté, produit entier bien cadré, vues utiles du dos/détails ; aucun logo emprunté ni illustration FGM présentée comme vraie photo | Fournisseur + relecture Vincent |
| Mesures | Guide propre au modèle quand pertinent, corps ou produit clairement indiqué, unités explicites et ligne pour chaque variante ; aucune reprise des chiffres fictifs | Fournisseur |
| Colis | Poids et dimensions emballés, lieu de départ, capacité d'expédier avec suivi et devis daté pour un panier représentatif vers le premier pays retenu | Fournisseur |
| Fichier d'essai | Modèle CSV FGM rempli pour ces modèles, sans identifiants de compte ni données de clients ; prévisualisation sans erreur, puis photos ajoutées dans les brouillons | Fournisseur + présentateur |

### Répétition avec le catalogue autorisé, toujours sans vente

- [ ] **Vincent — relecture :** vérifier devise, prix, SKU, stock, taille/poids, photos et droits ; ne pas publier une fiche de présentation sans visuel confirmé.
- [ ] **Fournisseur/présentateur — import :** importer les brouillons, vérifier qu'un nouvel import des mêmes clés ne les remplace pas, puis compléter les photos et détails.
- [ ] **Administrateur — revue :** demander au moins une correction, vérifier la nouvelle soumission puis approuver. Vérifier la marque et la fiche publique.
- [ ] **Acheteur fictif — essai :** choisir une variante disponible, tester la rupture, vérifier le total en USD et simuler une commande d'une marque ; ne pas entrer de carte bancaire.
- [ ] **Fournisseur/administrateur — maintien :** proposer une correction après publication, mettre la fiche en pause puis la reprendre ; conserver stock et anciennes commandes. Ne pas confondre pause et annulation d'une commande acceptée.
- [ ] **Vincent — retour :** noter les blocages observés et obtenir l'accord de principe du fournisseur sur le fonctionnement. Transformer seulement les défauts essentiels en corrections avant une deuxième rencontre.

### Avant de créer de vrais comptes partagés

Le projet **Fight Gear Market — Pilot** (`cemfxuyzvgxewbnuldqn`) est créé au Canada,
dans Vincentcreation's Org, avec un devis annoncé de 10 USD/mois supplémentaires.
Ses neuf migrations, RLS et lectures anonymes sont vérifiés. Ne pas le dupliquer
ni réutiliser les bases des autres applications. Les vraies inscriptions, emails,
photos et sessions restent à tester. Voir [REAL-ACCOUNTS.md](./REAL-ACCOUNTS.md).

- [x] **Projet dédié :** Fight Gear Market — Pilot créé et sain au Canada ; devis annoncé de 10 USD/mois supplémentaires. Cette checklist n'autorise aucun abonnement, option ou service supplémentaire.
- [x] **Préproduction raccordée :** [pilote privé connecté](https://fight-gear-market-pilot.jocosegoldfish3.chatgpt.site), version 1, réservé au propriétaire ; comptes et catalogue reliés au projet FGM, commandes simulées. Le site de démo existant reste inchangé.
- [x] **Destinations Auth :** Site URL et trois retours exacts du pilote enregistrés et relus (`/account`, `/sell`, `/account/update-password`), sans wildcard ; confirmation obligatoire conservée. La livraison réelle des emails reste à vérifier après configuration SMTP.
- [ ] **Technique — accès :** configurer et tester Auth/email/Storage sur cet environnement avec un acheteur, le fournisseur, une autre marque et un admin distincts ; rôles attribués par une procédure de confiance, contacts privés inaccessibles au public.
- [ ] **Technique — migration et reprise :** appliquer les migrations dans l'ordre, vérifier sauvegarde/restauration dans un environnement isolé et conserver un plan de retour arrière. Ne pas modifier une production existante pour la présentation.
- [ ] **Technique — livraison :** vérifier les URLs de confirmation/récupération, l'expiration des liens, les photos et les parcours mobile sur l'environnement retenu. Les tests HTTP/PostgreSQL isolés ne remplacent pas cette preuve hébergée.
- [ ] **Technique — emails :** configurer un expéditeur SMTP pour les adresses du pilote ; vérifier confirmation, renvoi, récupération et réception réelle. Ne pas accorder un accès à l'organisation Supabase aux fournisseurs pour profiter du SMTP de test intégré.

### Avant toute vente réelle

- [ ] **Vincent + fournisseur — entente :** identifier l'exploitant, le vendeur sur facture, la commission/marge réelle, sa base, les frais assumés, le calendrier de règlement et les ajustements en cas de retour.
- [ ] **Fournisseur + Vincent — transport :** confirmer un départ de Thaïlande, un premier pays de destination, un prix livré, un transporteur, un suivi et un délai estimé ; préciser droits/taxes/importation, colis perdu et responsable de chaque étape. Effectuer un envoi pilote avant d'annoncer une fiabilité démontrée ou un délai garanti. Ne pas promettre « livraison partout » sans ces éléments.
- [ ] **Fournisseur + Vincent — support et retours :** fixer un contact qui répond, les délais, l'adresse de retour, les motifs acceptés et qui paie les frais ; confirmer les informations commerciales/légales avec les personnes compétentes.
- [ ] **Technique + exploitant — paiement :** confirmer le flux avec le prestataire et réaliser ses essais d'annulation/remboursement/rapprochement dans le périmètre autorisé. La simulation n'encaisse, ne rembourse et ne réserve aucun stock.
- [ ] **Vincent — décision d'ouverture :** approuver explicitement la mise en service seulement quand les preuves techniques et commerciales ci-dessus sont réunies. Cette mission livre une démo validée, pas une boutique ouverte aux paiements.

## Présentation courte — 18 minutes

Utiliser uniquement des coordonnées fictives et des visuels de démonstration ou autorisés. Les changements de compte ci-dessous appartiennent à la démo locale.

| Durée | Ce que le fournisseur doit comprendre | Action à montrer |
| --- | --- | --- |
| 2 min | L'identité de FGM et les disciplines couvertes | Accueil, catalogue et version mobile |
| 3 min | Ce que voit son client et le prix affiché | Recherche, fiche, variante, total du panier et confirmation simulée |
| 3 min | Comment sa marque rejoint FGM | `/sell`, candidature fictive puis correction/approbation admin |
| 4 min | Comment il prépare ses produits | Espace fournisseur, première fiche ou CSV, prévisualisation, photos, variantes, prix et stock |
| 3 min | Ce que FGM valide avant publication | Soumission, relecture admin, correction éventuelle puis fiche publique ; montrer où mettre en pause |
| 3 min | Si ce parcours lui convient | Recueillir ses questions, les informations disponibles et son accord pour fournir cinq à dix modèles |

Garder devis, retours et tableaux de gestion pour les questions qui le justifient. La rencontre ne fixe pas à elle seule les conditions commerciales ni une date de mise en vente.

## Parcours complets de vérification

Ces scénarios servent à répéter et vérifier la démo ; ils ne sont pas tous à dérouler lors du premier entretien.

1. Ouvrir l'accueil, puis explorer Striking, Grappling et Training.
2. Rechercher un produit, trier les prix, filtrer la catégorie et la marque.
3. Ouvrir une fiche, choisir une variante et ajouter au panier. Vérifier les ruptures et les quantités disponibles.
4. Simuler une commande pour une marque et consulter sa confirmation.
5. Ouvrir `/sell`, essayer la candidature de démonstration, puis ouvrir `/portal` avec le compte admin.
6. Demander une correction, réviser et approuver la candidature. Consulter la nouvelle page de marque.
7. Créer un produit avec photos, variantes, prix et stock ; le soumettre puis l'approuver.
   Pour un catalogue plus large, utiliser `/supplier/import` : télécharger le modèle CSV, prévisualiser les produits et variantes, puis créer les brouillons. Ajouter les photos et soumettre chaque fiche après vérification. Un import ne met pas à jour le stock de fiches existantes.
8. Consulter la préparation du lancement dans `/admin` et les informations acheteurs dans `/help`.
9. Depuis le panier, demander un devis de livraison avec des coordonnées fictives via `/account`. Dans `/supplier/requests`, saisir le port, le délai, la validité et les frais d'importation ; accepter dans `/requests`, enregistrer une référence de suivi fictive côté fournisseur puis confirmer la réception côté acheteur. `/admin/requests` fournit une vue en lecture seule. Aucun paiement, colis ou mouvement de stock réel n'est créé.
10. Depuis une commande confirmée, ouvrir un dossier de support ; après réception, demander un retour en sélectionnant les articles et quantités. Répondre dans `/supplier/support`, demander des précisions, autoriser un retour fictif puis enregistrer une référence de retour côté acheteur. Tester une révision par FGM via `/admin/support` et la clôture avec un résultat de démonstration. Aucun remboursement, remplacement, étiquette, email ou changement de stock n'est exécuté.
11. Consulter le tableau de bord dans `/admin` ou `/supplier` : commandes confirmées depuis les devis, montants bruts simulés et commissions au taux figé de chaque commande. Tester les périodes, les recherches et filtres du registre, les totaux par marque et les tâches à traiter toutes dates confondues. Les accords de remboursement de démo sont signalés sans diminuer les estimations brutes ; le checkout rapide reste une simulation séparée.
12. Ouvrir Account puis Account settings : enregistrer un nom de profil fictif, recharger et changer de compte pour vérifier son isolation. Les comptes de démo n'ont pas de mot de passe et n'envoient aucun email. Le mode connecté prépare « Forgot your password? », le lien de récupération et le nouveau mot de passe, avec erreurs d'expiration, confirmation et vérification de l'utilisateur. Les essais automatiques utilisent des comptes et réponses Auth fictifs.
13. Dans un brouillon fournisseur, ajouter caractéristiques, entretien, coupe et guide de mesures propre au produit. Préciser corps ou produit, les unités et une ligne par variante. Enregistrer, vérifier le contenu dans la révision admin, puis sélectionner une taille sur la fiche publique. Les exemples du catalogue restent illustratifs ; les mesures réelles doivent être fournies et autorisées par les fournisseurs.
14. Dans « Your products », rechercher un nom ou SKU, combiner les filtres de publication, catégorie, stock et contenu, puis consulter les fiches à compléter. Tester le tri, les pages et l'export CSV d'inventaire : il couvre les variantes des produits filtrés chargés, pas seulement la page visible. Cet export sert à réviser l'inventaire ; il ne modifie pas le stock et ne remplace pas le modèle d'import des nouveaux brouillons.
15. Sur une fiche publiée, proposer une correction de contenu, demander un ajustement puis l'approuver. Mettre la fiche en pause pendant la revue : elle disparaît du catalogue, l'approbation ne la réactive pas et les commandes acceptées restent traitables. Reprendre explicitement la fiche et retrouver son contenu et son stock.

## Conditions à réunir avant les premières ventes

| Dossier              | Preuve attendue                                                                                                                           | Responsable à désigner                   |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Exploitant           | Entité qui exploite FGM, adresse et coordonnées professionnelles, comptabilité et compte bancaire adaptés                                 | Propriétaire + professionnels compétents |
| Vendeur              | Vendeur identifié sur la facture, responsabilités de la plateforme et du fournisseur                                                      | Propriétaire + fournisseur               |
| Autorisations        | Accord écrit de vente sur FGM, pays autorisés, droits sur les marques, logos, textes et photos                                            | Chaque fournisseur                       |
| Modèle économique    | Commission ou marge, assiette de calcul, frais assumés, délais de règlement et ajustements des remboursements                             | Propriétaire + fournisseur               |
| Catalogue            | Vraies références, variantes et SKU, prix/devise, stock confirmé, guide de tailles et caractéristiques validées                           | Chaque fournisseur                       |
| Transport            | Poids et dimensions emballés, tarifs par destination, transporteur, suivi, délais et procédure colis perdu                                | Fournisseur + transporteur               |
| Importation          | Partie responsable de l'importation, documents nécessaires, traitement des taxes/droits et information avant paiement                     | Exploitant + conseils/transporteur       |
| Retours              | Conditions et délais validés, adresse de retour, défauts, mauvaise taille, frais et responsabilités                                       | Fournisseur + exploitant                 |
| Support              | Canal de contact réel, responsable des réponses et suivi des incidents                                                                    | Exploitant                               |
| Paiement             | Flux confirmé avec le prestataire, tests de paiement, annulation, remboursement et rapprochement                                          | Exploitant + prestataire                 |
| Informations légales | Conditions de vente, confidentialité, traitement des demandes et informations requises selon les marchés retenus                          | Exploitant + conseils compétents         |
| Infrastructure       | Projet de données dédié, accès de l'admin, confirmation email, variables, domaine, sauvegardes, surveillance et procédure de restauration | Responsable technique                    |

Les pages d'information du site décrivent la démonstration et les points à confirmer. Elles ne remplacent pas les conditions commerciales et documents définitifs du futur vendeur.

## Premier pilote

- Commencer avec un fournisseur et cinq à dix modèles autorisés. Étendre ensuite à deux ou trois fournisseurs seulement après son retour et la validation du parcours.
- Confirmer un premier marché et chiffrer plusieurs paniers représentatifs.
- Effectuer une expédition test suivie et mesurer le coût complet, les frais éventuels à réception et le délai réel.
- Tester un cas d'annulation et de remboursement et le relevé de commission.
- Ouvrir les ventes seulement après confirmation des conditions et validation du parcours réel.

## Limites techniques à lever

- Activer le projet Supabase dédié et appliquer les migrations dans l'ordre.
- Vérifier les règles d'accès avec de vrais comptes distincts et les photos avec le vrai service Storage.
- Configurer l'envoi et la confirmation d'email, la récupération de compte et les réglages anti-abus. Le code de récupération est préparé : autoriser l'URL exacte `/account/update-password` pour chaque environnement et vérifier la destination du modèle d'email, la livraison, l'expiration/réutilisation des liens, les exigences du mot de passe et les sessions sur le vrai service. Les tests locaux ne valident pas une boîte mail ni le service Auth hébergé.
- Définir le flux de paiement réel retenu. Le panier actuel vérifie le stock chargé dans le navigateur ; il ne réserve et ne déduit aucun stock côté serveur.
- Prévoir la gestion des commandes réelles, du transport, des remboursements et du rapprochement selon le modèle validé.
- Le tableau de bord de gestion utilise les accès existants, sans nouvelle permission ni activation hébergée. Ses montants sont des estimations brutes de démonstration, pas un registre comptable : préparer encaissements, frais, remboursements chiffrés et règlements avant tout suivi financier réel.
- Les conversations et retours de démonstration sont préparés avec un dossier actif par commande, accès privés, articles issus de la commande d'origine et historique protégé. Valider les vrais processus de support, délais, preuves/pièces jointes, notifications et remboursements avant le lancement ; les décisions de démo n'exécutent aucun paiement.
- Le parcours devis et suivi est préparé en simulation, avec accès privés et contrôle serveur du stock en mode connecté. Le valider sur le projet dédié avec de vrais comptes distincts ; configurer les redirections de confirmation `/account` et `/sell`. Aucun service hébergé n'a été activé.
- Remplacer le tarif fictif de 18 USD du checkout rapide, les devis simulés et les commissions de démonstration par les conditions approuvées.
- Remplacer les illustrations par les visuels autorisés des vrais produits. Retirer ou séparer le catalogue fictif du futur catalogue en vente.
- Appliquer la nouvelle migration locale de caractéristiques et guides de tailles lors de l'activation du projet dédié. Faire confirmer les matières, l'entretien, la coupe, les unités et la méthode de mesure par le fournisseur ; ne pas reprendre les chiffres des tableaux fictifs. Les informations suivent la validation de publication et restent verrouillées après approbation.
- Finaliser les documents et coordonnées de l'exploitant, puis vérifier le déploiement choisi et le parcours mobile sur cet environnement.
