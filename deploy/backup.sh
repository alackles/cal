#!/bin/sh
# Nightly copy of the cal database, run by cal-backup.timer.
#
# 1. A plain pg_dump in a folder on church, kept two weeks. Guards against
#    mistakes (a bad migration, a buggy edit).
# 2. An encrypted copy pushed to a private GitHub repo (alackles/cal-backups),
#    so the calendar survives church itself failing. gpg, AES-256, with the
#    passphrase in a 600 file on church; Acacia keeps a copy too. GitHub only
#    ever sees ciphertext. Never the cal repo, which is public.
#
# PGHOST points at hub's Postgres socket (peer auth); the unit sets it.
# If the push fails, the local copy is still made and the unit fails loudly.
set -eu
umask 077
db="${CAL_DB:-cal}"
dir="${CAL_BACKUP_DIR:-$HOME/.local/share/cal-backups}"
off="${CAL_OFFSITE_DIR:-$HOME/.local/share/cal-backups-offsite}"
pass="${CAL_BACKUP_PASSPHRASE_FILE:-$HOME/.config/cal/backup-passphrase}"
stamp="$(date +%F)"

mkdir -p "$dir"
pg_dump -Fc -f "$dir/cal-$stamp.dump.part" "$db"
mv "$dir/cal-$stamp.dump.part" "$dir/cal-$stamp.dump"
find "$dir" -name 'cal-*.dump' -mtime +14 -delete

gpg --batch --yes --quiet --pinentry-mode loopback --passphrase-file "$pass" \
    --symmetric --cipher-algo AES256 -o "$off/cal-$stamp.dump.gpg" "$dir/cal-$stamp.dump"
git -C "$off" add "cal-$stamp.dump.gpg"
git -C "$off" -c user.name="cal backup" -c user.email="cal-backup@church.invalid" \
    commit -q -m "cal $stamp"
git -C "$off" push -q origin main

# Restore (into an empty database): pg_restore -h "$XDG_RUNTIME_DIR/postgres" -d <db> <file>
# From the encrypted copy: gpg --decrypt -o cal.dump cal-<date>.dump.gpg first.
