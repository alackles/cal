from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app import config
from app.db import SessionDep

app = FastAPI(title="cal")

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health(session: SessionDep) -> dict:
    # Touch the database so "ok" means the whole stack is up, not just uvicorn.
    session.execute(text("SELECT 1"))
    return {"status": "ok"}
