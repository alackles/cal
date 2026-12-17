"""The API process also serves the built web app at / (DECISIONS.md, 2026-12-17)."""

import pytest

from app import config


@pytest.fixture
def web_dist(tmp_path, monkeypatch):
    (tmp_path / "index.html").write_text("<html>cal app</html>")
    (tmp_path / "_expo").mkdir()
    (tmp_path / "_expo" / "app.js").write_text("console.log('cal')")
    (tmp_path.parent / "secret.txt").write_text("outside the web folder")
    monkeypatch.setattr(config, "WEB_DIST", tmp_path)
    return tmp_path


def test_app_pages_get_the_app_and_files_are_served_as_is(client, web_dist):
    assert client.get("/").text == "<html>cal app</html>"
    assert client.get("/day/2026-12-18").text == "<html>cal app</html>"
    assert client.get("/_expo/app.js").text == "console.log('cal')"


def test_unknown_api_paths_stay_json_404s_not_the_app(client, web_dist):
    r = client.get("/api/nope")
    assert r.status_code == 404
    assert r.headers["content-type"].startswith("application/json")


def test_no_path_reaches_outside_the_web_folder(client, web_dist):
    for path in ("/../secret.txt", "/%2e%2e/secret.txt", "/_expo/../../secret.txt"):
        assert "outside" not in client.get(path).text, path
