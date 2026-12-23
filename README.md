# AgriSafe

Prévention des risques liés à la chaleur et aux pesticides pour les travailleurs agricoles informels. Pilote prévu à Kolda (Sénégal) en mars 2027. Module de la plateforme GAÏA.

AgriSafe est un outil de prévention, jamais un avis médical.

| Dossier | Contenu |
| --- | --- |
| `api/` | API Laravel 13 (PHP 8.3), PostgreSQL + PostGIS, Redis |
| `mobile/` | Application Android hors-ligne : Expo 58, TypeScript, SQLite chiffré |
| `web/` | Tableau de bord : React, Tailwind, Leaflet, Recharts |
| `shared/` | Règles du score, contrat d'API et contenus communs aux trois |
| `docs/` | [Choix et hypothèses](docs/choix.md), [exploitation](docs/exploitation.md), [description de l'API](docs/openapi.json) |

## Lancer en local

Il faut PHP 8.3 (extensions pdo_pgsql, redis, gd), Composer, Node 22, PostgreSQL 16 avec PostGIS, et Redis.

```bash
# API : http://localhost:8000
cd api
composer install
cp .env.example .env && php artisan key:generate
php artisan migrate --seed
php artisan agrisafe:user 770000001 admin   # premier compte administrateur
php artisan agrisafe:demo                   # facultatif : données fictives
php artisan serve
php artisan queue:work                      # autre terminal : calcul des scores, envoi des alertes
php artisan schedule:work                   # autre terminal : météo toutes les heures

# Tableau de bord : http://localhost:5173
cd web && npm install && npm run dev

# Mobile, dans un navigateur : http://localhost:8081
cd mobile && npm install && cp .env.example .env && npm run web
```

En local, aucun SMS ne part : le code de connexion se remplit tout seul.

Sur un vrai téléphone, l'application demande une version compilée (la base chiffrée n'existe pas dans Expo Go) : `npm run android`, ou l'APK construit par GitHub.

## Obtenir l'APK

Sur GitHub : **Actions**, puis **APK de test**, puis **Run workflow**, avec l'adresse publique de l'API. Deux fichiers sont produits : `arm64-v8a` pour les téléphones récents, `armeabi-v7a` pour les plus anciens.

## Tests

```bash
cd api && vendor/bin/phpunit                    # base PostgreSQL « agrisafe_test » nécessaire
cd mobile && npm test && npm run typecheck
cd web && npm run lint && npm run build
```

`shared/risk-fixtures.json` fait passer les mêmes cas au calcul du serveur (PHP) et à celui du téléphone (TypeScript).
