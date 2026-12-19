#!/bin/sh
# Ship a pushed commit to production (user service `cal`, svc:cal).
#
#   deploy/release.sh            # whatever is on GitHub's main
#   deploy/release.sh <commit>   # a specific pushed commit, e.g. to roll back
#
# Production is its own clone at ~/srv/cal, so only pushed code goes live.
# Steps: fetch, check out, install, build the web app, copy the database,
# migrate, restart, check health, log the commit. A rollback of code is just
# releasing an older commit; a migration is undone by restoring the copy made
# here (it lands beside the nightly ones and is kept two weeks).
#
# The build happens in place, so for a few seconds the running server may hand
# out a mix of old and new web files. Fine for two people; a reload fixes it.
set -eu
prod="${CAL_PROD_DIR:-$HOME/srv/cal}"
ref="${1:-origin/main}"
backups="${CAL_BACKUP_DIR:-$HOME/.local/share/cal-backups}"
export PGHOST="${PGHOST:-$XDG_RUNTIME_DIR/postgres}"

cd "$prod"
git fetch -q origin
git checkout -q --detach "$ref"
sha="$(git rev-parse --short HEAD)"
echo "Releasing $sha: $(git log -1 --format=%s)"

(cd backend && uv sync --frozen --no-dev -q)
(cd app && npm ci --silent --no-audit --no-fund && npm run -s export >/dev/null)

mkdir -p "$backups"
(umask 077; pg_dump -Fc -f "$backups/cal-pre-release-$(date +%F)-$sha.dump" cal)
(cd backend && .venv/bin/alembic upgrade head)

systemctl --user restart cal
i=0
until curl -fsS -o /dev/null http://127.0.0.1:8010/api/health; do
    i=$((i + 1))
    if [ "$i" -ge 20 ]; then
        echo "Health check failed; see: journalctl --user -u cal" >&2
        exit 1
    fi
    sleep 1
done
echo "$(date -Is) $sha $(git log -1 --format=%s)" >> "$HOME/srv/cal-releases.log"
echo "Live: $sha"
