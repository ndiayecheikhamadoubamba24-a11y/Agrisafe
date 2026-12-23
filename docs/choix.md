# Choix, hypothèses et limites

Ce document note ce que les cahiers ne précisaient pas, et ce qui s'en écarte.

## À faire valider avant le pilote

| Sujet | Valeur actuelle | Par qui |
| --- | --- | --- |
| Points et seuils du score | Valeurs du cahier technique, section 9 | Médecin du travail ou spécialiste SST |
| Seuils des alertes chaleur | Orange dès 32 °C d'indice, rouge dès 39 °C (hypothèse : les cahiers n'en donnent pas) | Spécialiste SST, puis calibrage |
| Classes OMS des 16 produits livrés | Indicatives, saisies de mémoire d'après l'édition 2019 et non vérifiées dans le document | Service agricole ou spécialiste |
| Délais de réentrée | Vides : ils dépendent de l'étiquette. 48 h par défaut si inconnu (hypothèse) | Service agricole |
| Textes des 5 modules | Rédigés pour ce projet | Spécialiste SST, puis essai avec des travailleurs |
| Numéros 1515, 18 et 112 | Relevés dans la presse sénégalaise | Vérification sur place |
| Coordonnées des villages, téléphone de l'hôpital | Approximatives ; téléphone vide | Vérification sur place |
| Cadre légal | Non traité par le code | Commission de protection des données personnelles (CDP) |

Les points, seuils, produits et modules se changent dans **Administration**, sans mise à jour de l'application.

Relevé du 23 décembre 2026 (Open-Meteo, Kolda, 16 au 26 décembre, prévisions comprises) : l'indice maximal va de 31,3 à 34,9 °C et dépasse 32 °C dix jours sur onze. Avec le seuil orange actuel, l'annonce du lendemain partirait donc presque chaque soir, même en saison fraîche.

À Kolda en mars, l'indice de chaleur peut dépasser 39 °C presque tous les jours. Avec le seuil actuel, l'alerte rouge pourrait être quotidienne, et les SMS aussi. Regarder les valeurs réelles pendant deux semaines avant de figer le seuil.

## Écarts avec les cahiers

- **Laravel 13 au lieu de 11.** Laravel 11 ne reçoit plus de correctifs de sécurité depuis mars 2026.
- **GAÏA non branchée.** Son code n'a pas été fourni. Comptes, zones et incidents sont donc créés ici, avec les mêmes noms de tables quand c'est possible (`users`, `risk_zones`). Coach IA, badges et votes ne sont pas repris.
- **Pas de table `farms`.** Pour le pilote, le village et la culture sont dans le profil.
- **Indice de chaleur.** La formule de Rothfusz ne s'applique qu'à partir de 40 % d'humidité, comme le dit le texte de la section 9.1 ; le pseudo-code l'oubliait.
- **Classe OMS U.** Absente du barème ; comptée comme la classe III.
- **Symptômes chiffrés.** Ils sont en texte chiffré dans la base, et non en `SMALLINT`, pour respecter la section 13.
- **Anonymisation plus stricte.** Le seuil est de 5 personnes différentes, et non 5 déclarations, car une seule personne peut en faire cinq. Une petite catégorie isolée est masquée avec sa voisine, sinon une soustraction la révélerait.
- **Village ou culture, pas les deux.** Croiser ces filtres pourrait désigner une personne.
- **Écart d'horloge.** Il compare l'heure du téléphone au moment de l'envoi. Sinon, une déclaration faite trois jours plus tôt sans réseau serait signalée à tort.

## Fonctionnement des alertes

1. Chaque heure, la météo est relue pour chaque village.
2. Rouge pour le jour même, envoyée entre 5 h et 17 h ; orange pour le lendemain, envoyée entre 16 h et 20 h. Une seule alerte par village, niveau et jour.
3. Notification à tout le village, deux alertes au plus par personne et par jour.
4. Quinze minutes après une alerte rouge, un SMS part vers les téléphones dont l'application n'a pas confirmé la réception. Une personne qui a vu la notification sans ouvrir l'application reçoit donc aussi le SMS. C'est prudent, mais cela compte dans le budget.

## Ce qui n'est pas fait

- Modèle d'IA entraîné et détection de grappes de symptômes : phase 2, avec les données du pilote.
- Traductions et audios en wolof, pulaar et mandingue. Les emplacements sont prêts. Aucune traduction automatique n'a été faite, car une consigne de sécurité mal traduite serait dangereuse. En attendant, le téléphone lit les textes avec sa voix française.
- Photo d'incident.
- Pictogrammes dessinés pour le projet : ce sont des emojis, choisis pour exister sous Android 8. À tester avec 8 à 10 travailleurs.
- iOS.
- Centre de santé le plus proche : la liste se remplit dans la table `health_facilities`, sans écran d'administration.
