"""Pipeline configuration. Every value is overridable by environment variable."""
import os

from dotenv import load_dotenv

load_dotenv()


def _int(name: str, default: int) -> int:
    try:
        return int(os.getenv(name, default))
    except (TypeError, ValueError):
        return default


# --- GCP ---
PROJECT_ID = os.getenv("GCP_PROJECT_ID", "steampulse-data-eng")
BUCKET_NAME = os.getenv("GCS_BUCKET", "steampulse-raw-lake")
RAW_DATASET = os.getenv("BQ_RAW_DATASET", "steam_raw")
RAW_TABLE = os.getenv("BQ_RAW_TABLE", "gcs_raw_json")
MART_DATASET = os.getenv("BQ_MART_DATASET", "dbt_gsinha")

RAW_TABLE_FQN = f"{PROJECT_ID}.{RAW_DATASET}.{RAW_TABLE}"
STG_GAMES_FQN = f"{PROJECT_ID}.{MART_DATASET}.stg_games"
MART_TRENDS_FQN = f"{PROJECT_ID}.{MART_DATASET}.mart_trends"
MART_PUBLISHERS_FQN = f"{PROJECT_ID}.{MART_DATASET}.mart_publishers"
MART_VELOCITY_FQN = f"{PROJECT_ID}.{MART_DATASET}.mart_game_velocity"

# --- GCS layout ---
# The BigQuery external table globs raw_layer/*.
RAW_PREFIX = os.getenv("GCS_RAW_PREFIX", "raw_layer")
# State lives in GCS so Cloud Run Jobs can resume across executions.
STATE_PREFIX = os.getenv("GCS_STATE_PREFIX", "pipeline_state")

# --- Ingestion ---
TARGET_GAMES = _int("TARGET_GAMES", 10000)
BATCH_SIZE = _int("BATCH_SIZE", 10)
BATCH_SLEEP = float(os.getenv("BATCH_SLEEP", "2"))
REQUEST_TIMEOUT = _int("REQUEST_TIMEOUT", 15)
NEW_RELEASE_SCAN_PAGES = _int("NEW_RELEASE_SCAN_PAGES", 5)
MAX_RETRIES = _int("MAX_RETRIES", 4)
RATE_LIMIT_SLEEP = _int("RATE_LIMIT_SLEEP", 60)
# --- Refresh ---
# Known games re-fetched per run, cycling through the whole catalogue. Keep the
# cycle (catalogue size / REFRESH_BATCH weeks) shorter than any GCS retention
# rule, or a game's only snapshot can expire.
REFRESH_BATCH = _int("REFRESH_BATCH", 1500)
# Games released this recently are re-fetched every run, so a new release
# gains reviews in the warehouse instead of freezing at its launch-day count.
RECENT_DAYS = _int("RECENT_DAYS", 60)
# "Coming soon" games stay on the every-run list at most this long.
COMING_SOON_MAX_DAYS = _int("COMING_SOON_MAX_DAYS", 180)
# transform.py fails if the newest fetched record is older than this.
MAX_STALENESS_DAYS = _int("MAX_STALENESS_DAYS", 14)

# Drives the currency of price_overview.
STEAM_COUNTRY_CODE = os.getenv("STEAM_COUNTRY_CODE", "IN")
STEAM_API_KEY = os.getenv("STEAM_API_KEY")

# Local mirroring is useful on a workstation, pointless on ephemeral compute.
LOCAL_DATA_DIR = os.getenv("LOCAL_DATA_DIR", "data")
WRITE_LOCAL_BATCHES = os.getenv("WRITE_LOCAL_BATCHES", "true").lower() == "true"

USER_AGENT = os.getenv(
    "USER_AGENT",
    "SteamPulse/1.0 (+https://github.com/deceasedone/SteamPulse)",
)
