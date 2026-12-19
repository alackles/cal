from fastapi import APIRouter, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from sqlalchemy import text

from app import config
from app.db import SessionDep
from app.routes import auth, events, outlook, tags, widget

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
api.include_router(outlook.router)
api.include_router(widget.router)
app.include_router(api)


@app.get("/{path:path}", include_in_schema=False)
def web_app(path: str) -> FileResponse:
    """The built web app. Registered last, so every API route wins.

    A real file is served as is; any other path gets index.html, and the
    app's own router takes it from there (/day/2026-12-18 and so on).
    """
    if path == "api" or path.startswith("api/"):
        raise HTTPException(404, "Not Found")
    root = config.WEB_DIST.resolve()
    index = root / "index.html"
    if not index.is_file():
        raise HTTPException(404, "The web app isn't built yet (npm run export, in app/)")
    target = (root / path).resolve()
    if path and target.is_file() and target.is_relative_to(root):
        return FileResponse(target)
    return FileResponse(index, headers={"Cache-Control": "no-cache"})
