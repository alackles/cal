"""Per-account preferences on /api/me. So far just the clock (12h or 24h)."""


def test_everyone_starts_on_a_12_hour_clock(client, acacia):
    assert client.get("/api/me", headers=acacia).json()["clock"] == "12h"


def test_you_can_switch_your_own_clock_without_touching_your_wifes(client, acacia, katie):
    r = client.patch("/api/me", json={"clock": "24h"}, headers=acacia)
    assert r.status_code == 200
    assert r.json()["clock"] == "24h"
    assert client.get("/api/me", headers=acacia).json()["clock"] == "24h"
    assert client.get("/api/me", headers=katie).json()["clock"] == "12h"


def test_only_known_clocks_and_fields_are_accepted(client, acacia):
    assert client.patch("/api/me", json={"clock": "25h"}, headers=acacia).status_code == 422
    # No sneaking other account fields through the preferences endpoint.
    assert (
        client.patch("/api/me", json={"email": "x@example.com"}, headers=acacia).status_code == 422
    )
    assert client.get("/api/me", headers=acacia).json()["clock"] == "12h"
