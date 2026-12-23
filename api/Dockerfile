# Contexte de construction : racine du dépôt (le serveur utilise shared/).
FROM php:8.3-cli-bookworm AS base
RUN apt-get update && apt-get install -y --no-install-recommends libpq-dev libpng-dev libfreetype6-dev libjpeg62-turbo-dev unzip \
    && docker-php-ext-configure gd --with-freetype --with-jpeg \
    && docker-php-ext-install pdo_pgsql gd pcntl opcache \
    && pecl install redis && docker-php-ext-enable redis \
    && rm -rf /var/lib/apt/lists/*
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
WORKDIR /srv/api
COPY api/composer.json api/composer.lock ./
RUN composer install --no-dev --no-scripts --no-autoloader --prefer-dist
COPY shared /srv/shared
COPY api .
RUN composer dump-autoload --optimize --no-dev && php artisan package:discover --ansi \
    && chown -R www-data:www-data storage bootstrap/cache
USER www-data
ENV PHP_CLI_SERVER_WORKERS=8
EXPOSE 8000
# Suffisant pour le pilote (100 à 150 personnes) derrière un proxy HTTPS.
CMD ["php", "artisan", "serve", "--host=0.0.0.0", "--port=8000", "--no-reload"]
