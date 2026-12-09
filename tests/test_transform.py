"""Tests for the SQL the transform layer generates.

These assert on SQL text rather than hitting BigQuery, so they run in CI with
no credentials. They exist to stop the non-determinism regressions coming back.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import config  # noqa: E402
import transform  # noqa: E402


def test_dedup_orders_by_ingestion_time_not_the_partition_key():
    """The original bug: ORDER BY steam_id inside PARTITION BY steam_id.

    Every row tied, so BigQuery kept an arbitrary snapshot per game and the
    result could change between rebuilds.
    """
    sql = transform.stg_games_sql(has_ingested_at=True)
    assert "PARTITION BY steam_id ORDER BY SAFE_CAST(ingested_at AS TIMESTAMP) DESC" in sql
    assert "ORDER BY steam_id" not in sql


def test_dedup_has_a_stable_fallback_without_ingested_at():
    sql = transform.stg_games_sql(has_ingested_at=False)
    assert "PARTITION BY steam_id ORDER BY name" in sql
    assert "ORDER BY steam_id" not in sql


def test_genre_and_publisher_picks_are_deterministic():
    """LIMIT 1 over UNNEST with no ORDER BY returns an arbitrary element."""
    sql = transform.stg_games_sql(has_ingested_at=True)
    assert "FROM UNNEST(genres) ORDER BY description LIMIT 1" in sql
    assert "FROM UNNEST(publishers) AS p ORDER BY p LIMIT 1" in sql


def test_negative_prices_are_filtered_before_they_reach_the_mart():
    sql = transform.stg_games_sql(has_ingested_at=True)
    assert "price_overview.final >= 0" in sql


def test_publisher_mart_exposes_consistency_not_just_average():
    assert "STDDEV_SAMP(metacritic)" in transform.MART_PUBLISHERS_SQL
    assert "high_quality_games" in transform.MART_PUBLISHERS_SQL


def test_quality_checks_cover_the_documented_guarantees():
    names = [name for name, _ in transform.QUALITY_CHECKS]
    assert any("unique" in n and "appid" in n for n in names)
    assert any("negative" in n for n in names)
    # Every check must project a column literally named `failures`.
    for name, sql in transform.QUALITY_CHECKS:
        assert "failures" in sql, name


def test_all_sql_targets_the_configured_project():
    for sql in (
        transform.stg_games_sql(True),
        transform.MART_TRENDS_SQL,
        transform.MART_PUBLISHERS_SQL,
    ):
        assert config.PROJECT_ID in sql


def test_min_row_guard_is_set():
    assert transform.MIN_EXPECTED_ROWS > 0


def test_freshness_check_fails_the_build_when_ingest_stops():
    """Transform kept succeeding on a frozen lake for a month. It must not."""
    checks = dict(transform.QUALITY_CHECKS)
    name = f"stg_games was fetched within {config.MAX_STALENESS_DAYS} days"
    assert name in checks
    sql = checks[name]
    assert "MAX(ingested_at)" in sql
    assert f"INTERVAL {config.MAX_STALENESS_DAYS} DAY" in sql


def test_velocity_compares_two_snapshots_not_lifetime_totals():
    sql = transform.MART_VELOCITY_SQL
    assert config.RAW_TABLE_FQN in sql, "snapshots live only in the raw lake"
    assert "l.reviews - b.reviews" in sql
    assert f"INTERVAL {transform.VELOCITY_MIN_GAP_DAYS} DAY" in sql


def test_velocity_collapses_duplicate_copies_of_a_fetch():
    sql = transform.MART_VELOCITY_SQL
    assert "PARTITION BY steam_id, DATE(SAFE_CAST(ingested_at AS TIMESTAMP))" in sql


def test_velocity_mart_has_a_uniqueness_check():
    names = [name for name, _ in transform.QUALITY_CHECKS]
    assert "mart_game_velocity.appid is unique" in names
