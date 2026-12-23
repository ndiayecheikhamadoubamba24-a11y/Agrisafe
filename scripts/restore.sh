#!/usr/bin/env bash
# Restaure une sauvegarde dans une base VIDE. Usage : scripts/restore.sh backups/fichier.dump.enc
set -euo pipefail
: "${BACKUP_PASSPHRASE:?BACKUP_PASSPHRASE est obligatoire}"
export BACKUP_PASSPHRASE
RESTORE=${RESTORE_COMMAND:-"docker compose exec -T postgres pg_restore -U agrisafe -d agrisafe --no-owner --exit-on-error"}
openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -pass env:BACKUP_PASSPHRASE -in "${1:?fichier à restaurer}" | $RESTORE
echo "Restauration terminée"
