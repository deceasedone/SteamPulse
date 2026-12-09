"""Tests for catalogue refresh.

Regression cover for a bug that left 84% of the catalogue frozen at its first
fetch: the checkpoint only wrapped back to the start when discovery found no
new games, and discovery finds ~130 new releases every week, so known games
were never re-fetched.
"""
import os
import sys
from datetime import datetime, timedelta, timezone

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import ingest  # noqa: E402
from state_store import StateStore  # noqa: E402

TODAY = datetime.now(timezone.utc).date()


def steam_date(days_ago):
    return (TODAY - timedelta(days=days_ago)).strftime("%d %b, %Y")


class Resp:
    status_code = 200

    def __init__(self, payload):
        self._payload = payload

    def json(self):
        return self._payload

    def raise_for_status(self):
        pass


class CatalogueSession:
    """Answers any app id; records the order in which ids were requested."""

    def __init__(self, released_days_ago=None):
        self.released_days_ago = released_days_ago or {}
        self.calls = []

    def get(self, url, params=None, timeout=None):
        app_id = params["appids"]
        self.calls.append(app_id)
        data = {"type": "game", "name": f"Game {app_id}"}
        if app_id in self.released_days_ago:
            days = self.released_days_ago[app_id]
            data["release_date"] = (
                {"coming_soon": True, "date": "Coming soon"}
                if days is None
                else {"coming_soon": False, "date": steam_date(days)}
            )
        return Resp({str(app_id): {"success": True, "data": data}})


@pytest.fixture
def state(tmp_path, monkeypatch):
    monkeypatch.setattr(ingest.config, "WRITE_LOCAL_BATCHES", False)
    monkeypatch.setattr(ingest.config, "BATCH_SLEEP", 0)
    monkeypatch.setattr(ingest, "_get_bucket", lambda: None)
    monkeypatch.setattr(ingest.time, "sleep", lambda *_: None)
    store = StateStore(local_dir=str(tmp_path))
    store._gcs_ok = False
    return store


def checkpoint(state):
    return state.read_json(ingest.CHECKPOINT_FILE)


# --------------------------------------------------------------------------
# The regression
# --------------------------------------------------------------------------
def test_known_games_are_refreshed_when_new_games_are_discovered(state):
    state.write_json(ingest.CHECKPOINT_FILE, {"last_index": 3, "refresh_cursor": 0})
    session = CatalogueSession()

    ingest.fetch_details_and_store(state, session, [1, 2, 3, 4])

    # 4 is new; 1-3 are known and must be re-fetched, not left frozen.
    assert session.calls == [4, 1, 2, 3]


# --------------------------------------------------------------------------
# Rotation
# --------------------------------------------------------------------------
def test_rotation_takes_one_batch_and_wraps(state, monkeypatch):
    monkeypatch.setattr(ingest.config, "REFRESH_BATCH", 3)
    state.write_json(ingest.CHECKPOINT_FILE, {"last_index": 5, "refresh_cursor": 3})
    session = CatalogueSession()

    ingest.fetch_details_and_store(state, session, [1, 2, 3, 4, 5])

    assert session.calls == [4, 5, 1]
    assert checkpoint(state)["refresh_cursor"] == 1


def test_consecutive_runs_cover_the_whole_catalogue(state, monkeypatch):
    monkeypatch.setattr(ingest.config, "REFRESH_BATCH", 2)
    ids = [1, 2, 3, 4, 5]
    state.write_json(ingest.CHECKPOINT_FILE, {"last_index": 5, "refresh_cursor": 0})

    seen = []
    for _ in range(3):
        session = CatalogueSession()
        ingest.fetch_details_and_store(state, session, ids)
        seen += session.calls

    assert set(seen) == set(ids)


def test_legacy_checkpoint_starts_rotation_at_newest_known_games(state, monkeypatch):
    """State written by the old job has no cursor. Start with the most recently
    discovered games: the new releases that were frozen at launch day."""
    monkeypatch.setattr(ingest.config, "REFRESH_BATCH", 2)
    state.write_json(ingest.CHECKPOINT_FILE, {"last_index": 5})
    session = CatalogueSession()

    ingest.fetch_details_and_store(state, session, [1, 2, 3, 4, 5])

    assert session.calls == [4, 5]


def test_games_fetched_as_new_are_not_fetched_twice(state):
    session = CatalogueSession()

    ingest.fetch_details_and_store(state, session, [1, 2, 3])

    assert session.calls == [1, 2, 3]
    assert checkpoint(state)["last_index"] == 3


def test_checkpoint_past_end_of_list_is_clamped(state):
    state.write_json(ingest.CHECKPOINT_FILE, {"last_index": 9999})
    session = CatalogueSession()

    ingest.fetch_details_and_store(state, session, [1, 2])

    assert sorted(session.calls) == [1, 2]
    assert checkpoint(state)["last_index"] == 2


# --------------------------------------------------------------------------
# Recent releases
# --------------------------------------------------------------------------
def test_recent_release_is_tracked(state):
    session = CatalogueSession({1: 5, 2: 400})

    ingest.fetch_details_and_store(state, session, [1, 2])

    recent = checkpoint(state)["recent"]
    assert "1" in recent
    assert "2" not in recent


def test_recent_releases_are_refreshed_every_run(state, monkeypatch):
    monkeypatch.setattr(ingest.config, "REFRESH_BATCH", 1)
    state.write_json(
        ingest.CHECKPOINT_FILE,
        {
            "last_index": 3,
            "refresh_cursor": 0,
            "recent": {"3": {"released": (TODAY - timedelta(days=4)).isoformat(),
                             "seen": TODAY.isoformat()}},
        },
    )
    session = CatalogueSession({3: 4})

    ingest.fetch_details_and_store(state, session, [1, 2, 3])

    # Recent release first, then one rotation slot.
    assert session.calls == [3, 1]


def test_release_ageing_out_leaves_the_recent_list(state):
    state.write_json(
        ingest.CHECKPOINT_FILE,
        {
            "last_index": 1,
            "refresh_cursor": 0,
            "recent": {"1": {"released": (TODAY - timedelta(days=10)).isoformat(),
                             "seen": TODAY.isoformat()}},
        },
    )
    # Steam now reports an older date than we stored.
    session = CatalogueSession({1: 200})

    ingest.fetch_details_and_store(state, session, [1])

    assert "1" not in checkpoint(state)["recent"]


def test_coming_soon_games_stay_tracked(state):
    session = CatalogueSession({1: None})

    ingest.fetch_details_and_store(state, session, [1])

    assert "1" in checkpoint(state)["recent"]


def test_stale_coming_soon_entries_are_pruned(state):
    seen = (TODAY - timedelta(days=ingest.config.COMING_SOON_MAX_DAYS + 1)).isoformat()
    recent = {}
    recent["9"] = {"released": None, "seen": seen}

    ingest.prune_recent(recent, TODAY)

    assert recent == {}


# --------------------------------------------------------------------------
# Release-date parsing
# --------------------------------------------------------------------------
@pytest.mark.parametrize(
    "release, expected",
    [
        ({"coming_soon": False, "date": "21 Mar, 2019"}, ("2019-03-21", False)),
        ({"coming_soon": False, "date": "Mar 21, 2019"}, ("2019-03-21", False)),
        ({"coming_soon": True, "date": "Coming soon"}, (None, True)),
        ({"coming_soon": False, "date": "Q3 2027"}, (None, False)),
        ({}, (None, False)),
    ],
)
def test_parse_release(release, expected):
    assert ingest.parse_release({"release_date": release}) == expected


# --------------------------------------------------------------------------
# Smoke-test runs
# --------------------------------------------------------------------------
def test_limited_run_does_not_overwrite_real_checkpoint(state):
    state.write_json(ingest.CHECKPOINT_FILE, {"last_index": 500, "refresh_cursor": 42})

    ingest.fetch_details_and_store(state, CatalogueSession(), [1, 2], persist=False)

    assert checkpoint(state) == {"last_index": 500, "refresh_cursor": 42}
