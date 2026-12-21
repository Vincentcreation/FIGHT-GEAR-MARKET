# Fight Gear Market — préparation au lancement

Le dépôt prépare une démonstration commerciale de la marketplace. Les nouvelles images sont des illustrations de démonstration, les marques initiales sont fictives, les commandes sont simulées et aucun paiement réel n'est encaissé. Le mode connecté est préparé dans le code et les migrations ; les services hébergés restent à activer et à tester.

## Parcours à présenter aux partenaires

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

- Sélectionner deux ou trois fournisseurs et cinq à dix modèles par fournisseur.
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
