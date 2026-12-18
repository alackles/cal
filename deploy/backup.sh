#!/bin/sh
# Nightly copy of the cal database to a folder on church, kept two weeks.
# It guards against mistakes (a bad migration, a buggy edit), not against
# church itself failing: the off-box backup is still to be chosen (HUMAN.md).
# Run by cal-backup.timer. PGHOST points at hub's Postgres socket (peer auth).
set -eu
umask 077
dir="${CAL_BACKUP_DIR:-$HOME/.local/share/cal-backups}"
mkdir -p "$dir"
pg_dump -Fc -f "$dir/cal-$(date +%F).dump.part" cal
mv "$dir/cal-$(date +%F).dump.part" "$dir/cal-$(date +%F).dump"
find "$dir" -name 'cal-*.dump' -mtime +14 -delete
# Restore (into an empty database): pg_restore -h "$XDG_RUNTIME_DIR/postgres" -d <db> <file>
