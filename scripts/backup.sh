#!/usr/bin/env bash
# Sauvegarde chiffrée de la base. À lancer chaque nuit par cron, depuis la racine du dépôt.
# Garder BACKUP_PASSPHRASE et APP_KEY ailleurs que sur le serveur : sans elles, rien n'est récupérable.
set -euo pipefail
: "${BACKUP_PASSPHRASE:?BACKUP_PASSPHRASE est obligatoire}"
export BACKUP_PASSPHRASE
DUMP=${DUMP_COMMAND:-"docker compose exec -T postgres pg_dump -U agrisafe -Fc agrisafe"}
umask 077
mkdir -p backups
file="backups/agrisafe-$(date +%Y%m%d-%H%M%S).dump.enc"
$DUMP | openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -salt -pass env:BACKUP_PASSPHRASE -out "$file.part"
mv "$file.part" "$file"
find backups -name 'agrisafe-*.dump.enc' -mtime +30 -delete
echo "$file"
