"""Discover Steam app ids, fetch their metadata, land NDJSON batches in GCS.

Each run fetches new games, re-fetches recent releases, and refreshes a
rotating slice of the known catalogue. Checkpoint state lives in GCS so a run
on ephemeral compute resumes where the previous one stopped.
"""
import argparse
import json
import logging
import os
import sys
import time
from datetime import date, datetime, timedelta, timezone

import requests
from bs4 import BeautifulSoup
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

import config
from state_store import StateStore

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)-8s %(message)s",
    stream=sys.stdout,
)
log = logging.getLogger("ingest")

CHECKPOINT_FILE = "ingest_state.json"
DISCOVERY_FILE = "discovered_ids.json"

SEARCH_URL = "https://store.steampowered.com/search/"
APPDETAILS_URL = "https://store.steampowered.com/api/appdetails"


class RateLimited(Exception):
    """Raised on HTTP 429 so the caller can retry the same id."""

    def __init__(self, app_id):
        super().__init__(f"rate limited on app {app_id}")
        self.app_id = app_id


def build_session():
    """A session with connection pooling and transport-level retries."""
    session = requests.Session()
    retry = Retry(
        total=config.MAX_RETRIES,
        backoff_factor=1.5,
        status_forcelist=(500, 502, 503, 504),
        allowed_methods=frozenset(["GET"]),
        raise_on_status=False,
    )
    adapter = HTTPAdapter(max_retries=retry, pool_connections=10, pool_maxsize=10)
    session.mount("https://", adapter)
    session.headers.update({"User-Agent": config.USER_AGENT})
    return session


# --------------------------------------------------------------------------
# Discovery
# --------------------------------------------------------------------------
def _scrape_appids(session, sort_by, page):
    """Return the app ids listed on one storefront search page."""
    resp = session.get(
        SEARCH_URL,
        params={"sort_by": sort_by, "category1": 998, "page": page},
        timeout=config.REQUEST_TIMEOUT,
    )
    if resp.status_code != 200:
        log.warning(
            "Search page %s (%s) returned HTTP %s", page, sort_by, resp.status_code
        )
        return None

    soup = BeautifulSoup(resp.text, "html.parser")
    ids = []
    for row in soup.find_all(attrs={"data-ds-appid": True}):
        for raw in row["data-ds-appid"].split(","):
            try:
                ids.append(int(raw))
            except ValueError:
                continue
    return ids


def discover_new_releases(session, known):
    """Scan the newest and most-reviewed pages for unseen ids."""
    found = []
    seen = set(known)

    for sort_by in ("Released_DESC", "Reviews_DESC"):
        for page in range(1, config.NEW_RELEASE_SCAN_PAGES + 1):
            try:
                ids = _scrape_appids(session, sort_by, page)
            except requests.RequestException as exc:
                log.warning("Scan failed for %s page %s: %s", sort_by, page, exc)
                time.sleep(5)
                continue

            if ids is None:
                time.sleep(2)
                continue
            if not ids:
                break

            for app_id in ids:
                if app_id not in seen:
                    seen.add(app_id)
                    found.append(app_id)
            time.sleep(1)

    return found


def get_relevant_game_ids(state, session, target_count):
    known = state.read_json(DISCOVERY_FILE, default=[]) or []
    known_set = set(known)
    log.info("Loaded %s known app ids", len(known))

    log.info("Scanning first %s pages for new releases...", config.NEW_RELEASE_SCAN_PAGES)
    new_ids = discover_new_releases(session, known_set)
    if new_ids:
        log.info("Found %s new app id(s)", len(new_ids))
        known.extend(new_ids)
        known_set.update(new_ids)
    else:
        log.info("No new releases since last run")

    if len(known) < target_count:
        log.info("Below target (%s/%s), running full discovery", len(known), target_count)
        page = 1
        stalled = 0
        while len(known) < target_count and stalled < 3:
            try:
                ids = _scrape_appids(session, "Reviews_DESC", page)
            except requests.RequestException as exc:
                log.warning("Discovery page %s failed: %s", page, exc)
                time.sleep(5)
                stalled += 1
                continue

            if ids is None:
                time.sleep(2)
                stalled += 1
                continue
            if not ids:
                break

            added = 0
            for app_id in ids:
                if app_id not in known_set:
                    known_set.add(app_id)
                    known.append(app_id)
                    added += 1

            # Nothing new on this page: stop rather than paging forever.
            stalled = stalled + 1 if added == 0 else 0
            log.info("Discovery page %s: +%s (total %s)", page, added, len(known))
            page += 1
            time.sleep(1)

    state.write_json(DISCOVERY_FILE, known)
    log.info("Persisted %s app ids", len(known))
    return known


# --------------------------------------------------------------------------
# Fetch + land
# --------------------------------------------------------------------------
def to_ndjson(records):
    """BigQuery reads NEWLINE_DELIMITED_JSON: one object per line."""
    return "\n".join(json.dumps(r, ensure_ascii=False) for r in records)


def save_batch_locally(records, batch_index):
    if not config.WRITE_LOCAL_BATCHES:
        return
    os.makedirs(config.LOCAL_DATA_DIR, exist_ok=True)
    path = os.path.join(config.LOCAL_DATA_DIR, f"batch_{batch_index}.json")
    try:
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(to_ndjson(records))
    except OSError as exc:
        log.warning("Local write failed for batch %s: %s", batch_index, exc)


def upload_batch_to_gcs(bucket, records, batch_index):
    if bucket is None:
        return False
    date_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    name = f"{config.RAW_PREFIX}/{date_str}/batch_{batch_index}.json"
    try:
        bucket.blob(name).upload_from_string(
            to_ndjson(records), content_type="application/json"
        )
        log.info("Uploaded %s (%s records)", name, len(records))
        return True
    except Exception as exc:
        log.error("Upload failed for %s: %s (data kept locally)", name, exc)
        return False


def fetch_game(session, app_id):
    """Return the game dict, or None if not a game. Raises RateLimited on 429."""
    resp = session.get(
        APPDETAILS_URL,
        params={"appids": app_id, "cc": config.STEAM_COUNTRY_CODE, "l": "english"},
        timeout=config.REQUEST_TIMEOUT,
    )
    if resp.status_code == 429:
        raise RateLimited(app_id)
    resp.raise_for_status()

    payload = resp.json()
    entry = payload.get(str(app_id)) if payload else None
    if not entry or not entry.get("success"):
        return None

    game = entry.get("data") or {}
    if game.get("type") != "game":
        return None

    game["ingested_at"] = datetime.now(timezone.utc).isoformat()
    game["steam_id"] = app_id
    return game


def _get_bucket():
    try:
        from google.cloud import storage

        return storage.Client(project=config.PROJECT_ID).bucket(config.BUCKET_NAME)
    except Exception as exc:
        log.error("GCS client unavailable: %s (batches kept locally only)", exc)
        return None


RELEASE_DATE_FORMATS = ("%d %b, %Y", "%b %d, %Y", "%d %B, %Y", "%B %d, %Y")


def parse_release(game):
    """Return (release date as ISO string or None, coming_soon)."""
    release = game.get("release_date") or {}
    if release.get("coming_soon"):
        return None, True
    raw = (release.get("date") or "").strip()
    for fmt in RELEASE_DATE_FORMATS:
        try:
            return datetime.strptime(raw, fmt).date().isoformat(), False
        except ValueError:
            continue
    return None, False


def track_release(recent, app_id, game, today):
    """Keep `recent` to games released (or due) soon enough to refresh weekly."""
    key = str(app_id)
    released, coming_soon = parse_release(game)
    seen = (recent.get(key) or {}).get("seen", today.isoformat())
    if coming_soon:
        recent[key] = {"released": None, "seen": seen}
    elif released and (today - date.fromisoformat(released)).days <= config.RECENT_DAYS:
        recent[key] = {"released": released, "seen": seen}
    else:
        recent.pop(key, None)


def prune_recent(recent, today):
    release_cutoff = today - timedelta(days=config.RECENT_DAYS)
    seen_cutoff = today - timedelta(days=config.COMING_SOON_MAX_DAYS)
    for key, entry in list(recent.items()):
        if entry.get("released"):
            if date.fromisoformat(entry["released"]) < release_cutoff:
                del recent[key]
        elif date.fromisoformat(entry.get("seen", today.isoformat())) < seen_cutoff:
            del recent[key]


def fetch_details_and_store(state, session, all_ids, persist=True):
    """Fetch this run's games in three phases, each resumable:

    1. new     - ids never fetched (all_ids[last_index:])
    2. recent  - games released within RECENT_DAYS, re-fetched every run
    3. refresh - the next REFRESH_BATCH known ids, wrapping, so the whole
                 catalogue is re-fetched on a fixed cycle
    """
    checkpoint = state.read_json(CHECKPOINT_FILE, default={}) or {}
    frontier = min(checkpoint.get("last_index", 0), len(all_ids))
    cursor = checkpoint.get("refresh_cursor")
    if cursor is None:
        # State from before rotation existed: start with the most recently
        # discovered games, the new releases frozen at launch-day values.
        cursor = max(0, frontier - config.REFRESH_BATCH)
    recent = dict(checkpoint.get("recent") or {})
    progress = {"last_index": frontier, "refresh_cursor": cursor}

    now = datetime.now(timezone.utc)
    today = now.date()
    run_id = now.strftime("run%H%M%S")
    bucket = _get_bucket()
    stats = {"ok": 0, "skipped": 0, "failed": 0, "rate_limited": 0}
    phase_counts = {"new": 0, "recent": 0, "refresh": 0}
    fetched_this_run = set()
    batch = []
    seq = 0

    def save_checkpoint():
        if persist:
            state.write_json(CHECKPOINT_FILE, {**progress, "recent": recent})

    def flush():
        nonlocal batch, seq
        if not batch:
            return
        seq += 1
        name = f"{run_id}_{seq:05d}"
        save_batch_locally(batch, name)
        upload_batch_to_gcs(bucket, batch, name)
        batch = []
        save_checkpoint()
        log.info(
            "Progress %s | ok=%s skipped=%s failed=%s",
            phase_counts, stats["ok"], stats["skipped"], stats["failed"],
        )
        time.sleep(config.BATCH_SLEEP)

    def fetch(app_id, phase):
        fetched_this_run.add(app_id)
        phase_counts[phase] += 1
        while True:
            try:
                game = fetch_game(session, app_id)
                break
            except RateLimited:
                stats["rate_limited"] += 1
                log.warning(
                    "Rate limited on app %s; sleeping %ss then retrying the same id",
                    app_id, config.RATE_LIMIT_SLEEP,
                )
                time.sleep(config.RATE_LIMIT_SLEEP)
            except (requests.RequestException, ValueError) as exc:
                # Logged, not swallowed: an outage must not look like "no new games".
                stats["failed"] += 1
                log.warning("app %s failed: %s", app_id, exc)
                return
        if game is None:
            stats["skipped"] += 1
            recent.pop(str(app_id), None)
            return
        stats["ok"] += 1
        track_release(recent, app_id, game, today)
        batch.append(game)
        if len(batch) >= config.BATCH_SIZE:
            flush()

    log.info(
        "Plan: %s new, %s recent, refresh %s from position %s of %s",
        len(all_ids) - frontier, len(recent),
        min(config.REFRESH_BATCH, len(all_ids)), cursor, len(all_ids),
    )

    for index in range(frontier, len(all_ids)):
        fetch(all_ids[index], "new")
        progress["last_index"] = index + 1

    known = set(all_ids)
    by_newest = sorted(
        recent.items(), key=lambda kv: kv[1].get("released") or "9999", reverse=True
    )
    for key, _ in by_newest:
        app_id = int(key)
        if app_id in known and app_id not in fetched_this_run:
            fetch(app_id, "recent")

    pool = progress["last_index"]
    position = cursor % pool if pool else 0
    for _ in range(min(config.REFRESH_BATCH, pool)):
        app_id = all_ids[position]
        if app_id not in fetched_this_run:
            fetch(app_id, "refresh")
        position = (position + 1) % pool
        progress["refresh_cursor"] = position

    flush()
    prune_recent(recent, today)
    save_checkpoint()
    log.info(
        "Ingestion complete: %s | ok=%s skipped=%s failed=%s rate_limited=%s",
        phase_counts, stats["ok"], stats["skipped"], stats["failed"],
        stats["rate_limited"],
    )

    # Fail the job rather than report success on an effectively empty load.
    attempted = stats["ok"] + stats["skipped"] + stats["failed"]
    if attempted and stats["failed"] / attempted > 0.5:
        raise RuntimeError(
            f"{stats['failed']}/{attempted} fetches failed - aborting as unhealthy"
        )
    return stats


def main():
    parser = argparse.ArgumentParser(description="Ingest Steam game metadata.")
    parser.add_argument(
        "--target", type=int, default=config.TARGET_GAMES, help="games to discover"
    )
    parser.add_argument("--reset", action="store_true", help="ignore saved checkpoint")
    parser.add_argument(
        "--limit", type=int, default=0, help="stop after N ids (smoke testing)"
    )
    args = parser.parse_args()

    state = StateStore()
    if args.reset:
        log.info("--reset: clearing checkpoint")
        state.write_json(CHECKPOINT_FILE, {"last_index": 0})

    session = build_session()
    ids = get_relevant_game_ids(state, session, args.target)
    if args.limit:
        ids = ids[: args.limit]
        log.info("--limit: processing only the first %s ids; checkpoint untouched", len(ids))
    fetch_details_and_store(state, session, ids, persist=not args.limit)


if __name__ == "__main__":
    main()
