"""The widget briefs' helpers (Phase 3). Two jobs:

    python3 docs/widget/make.py sample katie|acacia   # rebuild sample-<person>.json from dev
    python3 docs/widget/make.py paste                 # write the paste-ready briefs

`sample` reads dev's feed (127.0.0.1:8000, made-up events only; never production) and
adjusts a few entries so every look appears: Important, a maybe, and each kind of
"who's taking Charlie". `paste` fills in the real tailnet host (from `tailscale status`,
so it's never committed) and puts the sample inline, writing ~/apps/www/paste/, which
the hub serves on the tailnet so a phone can open it and copy it.
"""

import json
import subprocess
import sys
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
PASTE = Path.home() / "apps/www/paste"
BRIEFS = {"iphone": "katie", "android": "acacia"}  # brief -> whose feed it reads

# Dev's made-up week, adjusted per person so every look shows up in the sample.
TWEAKS = {
    "katie": {
        "Thesis committee": {"treatment": "important"},
        "Long run": {"maybe": True},
        "Speech therapy": {"taking": ["katie"], "treatment": "full"},
        "Winter farmers market": {"taking": ["acacia", "katie"], "treatment": "full"},
        "Musical storytime": {"maybe": True, "taking": ["acacia"], "treatment": "fyi"},
    },
    "acacia": {
        "Yoga": {"treatment": "important"},
        "Long run": {"maybe": True},
        "Speech therapy": {"taking": ["katie"], "treatment": "fyi"},
        "Winter farmers market": {"taking": ["acacia", "katie"], "treatment": "full"},
        "Musical storytime": {"maybe": True, "taking": ["acacia"], "treatment": "full"},
    },
}


def sample(person: str) -> None:
    d = json.load(urllib.request.urlopen(f"http://127.0.0.1:8000/api/widget/{person}"))
    tweaks, seen = TWEAKS[person], set()
    for e in d["events"]:
        if e["title"] in tweaks:
            e.update(tweaks[e["title"]])
            seen.add(e["title"])
    if missing := set(tweaks) - seen:
        sys.exit(f"dev's week no longer has: {sorted(missing)}; update TWEAKS")
    d["generated"] = d["today"] + "T14:00:00Z"
    out = HERE / f"sample-{person}.json"
    out.write_text(json.dumps(d, indent=1) + "\n")
    print(f"{out.name}: {len(d['events'])} entries")


def paste() -> None:
    status = json.loads(
        subprocess.run(
            ["tailscale", "status", "--json"], capture_output=True, text=True, check=True
        ).stdout
    )
    tailnet = status["MagicDNSSuffix"].removesuffix(".ts.net")
    PASTE.mkdir(parents=True, exist_ok=True)
    for brief, person in BRIEFS.items():
        text = (HERE / f"brief-{brief}.md").read_text()
        data = (HERE / f"sample-{person}.json").read_text().rstrip()
        marker = "<!-- sample -->"
        assert marker in text, f"brief-{brief}.md has no {marker} line"
        text = text.replace(marker, f"```json\n{data}\n```").replace("<tailnet>", tailnet)
        out = PASTE / f"cal-widget-{brief}.txt"
        out.write_text(text)
        print(f"{out}: {len(text)} characters")


if __name__ == "__main__":
    match sys.argv[1:]:
        case ["sample", person] if person in TWEAKS:
            sample(person)
        case ["paste"]:
            paste()
        case _:
            sys.exit(__doc__)
