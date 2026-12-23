# Seuils des alertes chaleur

**À faire valider par un spécialiste SST avant le pilote.** Les seuils viennent de sources publiques. La règle « la chaleur monte » est un choix de ce projet, réglé sur la météo de Kolda : aucune source ne la fixe.

## Règles

| Situation | Ce que reçoit le travailleur |
| --- | --- |
| Tous les jours | Le **conseil du jour** dans l'application : heures à éviter, eau, pauses. Aucun bruit, marche sans réseau |
| Aujourd'hui, indice de 39 °C ou plus | **Alerte rouge** le matin, chaque jour concerné, avec les heures de danger. SMS de secours 15 minutes plus tard |
| Demain, indice de 32 °C ou plus **et** la chaleur monte | **Alerte orange** la veille au soir |
| Demain, forte chaleur habituelle | Pas de notification. L'application affiche « Conseil pour demain » dès 18 h |

« La chaleur monte » veut dire : 3 °C de plus que la moyenne des 7 derniers jours, ou premier jour à 39 °C en 7 jours. Avec moins de 3 jours connus, l'alerte part par prudence.

## D'où viennent les valeurs

| Valeur | Source |
| --- | --- |
| 32 °C | Début de « Extreme Caution » (90 °F) : coup de chaleur possible en cas d'exposition prolongée. [National Weather Service](https://www.weather.gov/ama/heatindex) |
| 39 °C | Début de « Danger » (103 °F, soit 39,4 °C, arrondi vers le bas). Même source |
| Repère local | L'ANACIM retient un indice supérieur à 40 °C pendant au moins 3 jours de suite pour une vague de chaleur. [Bulletin du 20 au 26 mars 2024](https://www.anacim.sn/IMG/pdf/risque-sanitaire_20_mars_au_26_mars_2024.pdf) |
| Un verre d'eau toutes les 20 minutes | Un verre (environ 24 cl) toutes les 15 à 20 minutes, pour un effort modéré de moins de 2 heures. [NIOSH](https://www.cdc.gov/niosh/heat-stress/recommendations/index.html) |
| « Travaillez moins longtemps les premiers jours » | Habituation progressive à la chaleur. Même source |

## Effet à Kolda

Relevés de la station météo de Kolda (NOAA, n° 61698), 2 016 jours de 2020 à 2025. Part des jours avec une alerte :

| Mois | Rouge le matin | Orange la veille, avant | Orange la veille, maintenant |
| --- | --- | --- | --- |
| Janvier | 9 % | 94 % | 14 % |
| Février | 54 % | 98 % | 7 % |
| **Mars (pilote)** | **87 %** | **100 %** | **4 %** |
| Avril | 97 % | 100 % | 3 % |
| Décembre | 5 % | 90 % | 13 % |
| Année | 68 % | 98 % | 12 % |

Pour refaire le calcul ou essayer d'autres seuils : `python3 scripts/calibrage_seuils.py --red 40 --jump 4`. Les seuils se changent ensuite dans **Administration**.

## Limites

- **En mars, l'alerte rouge partira presque chaque matin.** C'est un vrai danger, donc rien n'a été coupé. Le spécialiste doit dire s'il faut garder une notification chaque jour. Le budget SMS en dépend aussi.
- L'indice de chaleur vaut à l'ombre. Le plein soleil peut ajouter jusqu'à 7,5 °C, et des travailleurs sont morts d'un coup de chaleur avec un indice de 30 °C seulement ([OSHA](https://www.osha.gov/heat/heat-index/about)). C'est pourquoi le conseil du jour s'affiche même sans alerte.
- OSHA recommande de ne pas se fier au seul indice de chaleur et de mesurer le WBGT sur place.
- Le calcul utilise des relevés, alors que l'application utilise des prévisions. La station a peu de relevés entre 13 h et 14 h, donc le maximum réel peut être un peu plus haut.
