from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app import config
from app.db import SessionDep
from app.routes import auth, events, tags

if not config.JWT_SECRET:
    raise RuntimeError("JWT_SECRET is not set. Copy .env.example to .env and fill it in.")

# Everything lives under /api, so the web app can be served from the same
# origin at / without its pages and the API ever sharing a path.
app = FastAPI(
    title="cal",
    description="Family calendar API. Log in with the Authorize button.",
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
    redoc_url=None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)

api = APIRouter(prefix="/api")


@api.get("/health", tags=["health"])
def health(session: SessionDep) -> dict:
    # Touch the database so "ok" means the whole stack is up, not just uvicorn.
    session.execute(text("SELECT 1"))
    return {"status": "ok"}


api.include_router(auth.router)
api.include_router(events.router)
api.include_router(tags.router)
app.include_router(api)
