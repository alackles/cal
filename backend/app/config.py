"""Settings, read from the environment (and a .env file in dev).

Kept as plain module constants: there are only a handful, and nothing needs to
swap them at runtime except tests, which set env vars before importing.
"""

import os
from pathlib import Path

from dotenv import load_dotenv

# Repo-root .env (one level above backend/). Real env vars win over the file.
load_dotenv(Path(__file__).resolve().parents[2] / ".env")

DATABASE_URL = os.environ.get("DATABASE_URL", "postgresql+psycopg://cal:cal@localhost:5432/cal")
JWT_SECRET = os.environ.get("JWT_SECRET", "")
JWT_TTL_DAYS = int(os.environ.get("JWT_TTL_DAYS", "90"))
DEFAULT_TIMEZONE = os.environ.get("DEFAULT_TIMEZONE", "America/Chicago")
# Comma-separated origins allowed to call the API from a browser (the Expo dev server).
CORS_ORIGINS = [
    o.strip()
    for o in os.environ.get("CORS_ORIGINS", "http://localhost:8081").split(",")
    if o.strip()
]
# The built web app (`npm run export` in app/), served at / by the API process.
WEB_DIST = Path(os.environ.get("WEB_DIST", Path(__file__).resolve().parents[2] / "app" / "dist"))
# Acacia's published Outlook calendar (.ics), mirrored read-only by app/outlook.py.
# A secret: never log or print it. Dev points it at a made-up feed file instead.
OUTLOOK_ICS_URL = os.environ.get("OUTLOOK_ICS_URL", "")
