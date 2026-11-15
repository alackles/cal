from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app import config
from app.db import SessionDep
from app.routes import auth, events

if not config.JWT_SECRET:
    raise RuntimeError("JWT_SECRET is not set. Copy .env.example to .env and fill it in.")

app = FastAPI(title="cal", description="Family calendar API. Log in with the Authorize button.")

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(events.router)


@app.get("/health", tags=["health"])
def health(session: SessionDep) -> dict:
    # Touch the database so "ok" means the whole stack is up, not just uvicorn.
    session.execute(text("SELECT 1"))
    return {"status": "ok"}
