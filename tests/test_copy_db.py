"""Moving the database: every row arrives, ids are kept, and new rows do not collide."""

from collections.abc import Iterator
from datetime import date

import psycopg
import pytest

from fakes import AT, CODE_59_1, LAW_59_1, save_source
from telecompass import copy_db, preflight
from telecompass.db import Connection, connect, migrate
from test_preflight import seed_rules


@pytest.fixture
def target(postgres_url: str) -> Iterator[Connection]:
    """A second, empty, migrated database in the same test container."""
    base = postgres_url.rsplit("/", 1)[0]
    with psycopg.connect(postgres_url, autocommit=True) as admin:
        admin.execute("DROP DATABASE IF EXISTS copy_target")
        admin.execute("CREATE DATABASE copy_target")
    with connect(f"{base}/copy_target") as connection:
        migrate(connection)
        yield connection


def test_every_row_arrives_with_its_id_and_new_rows_do_not_collide(
    conn: Connection, target: Connection
) -> None:
    seed_rules(conn)
    _, decision_id, public_id = preflight.run_preflight(
        conn, preflight.demo_visit(date(2026, 12, 1)), AT
    )

    copied = copy_db.copy_all(conn, target)

    assert copied == copy_db.row_counts(conn)
    assert copied["rule"] == 2 and copied["decision"] == 1 and copied["entry"] > 0
    moved = target.execute("SELECT id FROM decision WHERE public_id = %s", (public_id,)).fetchone()
    assert moved["id"] == decision_id  # the share link still points at the same decision
    _, new_id, _ = preflight.run_preflight(target, preflight.demo_visit(date(2026, 12, 2)), AT)
    assert new_id == decision_id + 1


def test_copy_refuses_a_target_that_already_has_rows(conn: Connection, target: Connection) -> None:
    seed_rules(conn)
    copy_db.copy_all(conn, target)

    with pytest.raises(copy_db.TargetNotEmpty, match="already has rows"):
        copy_db.copy_all(conn, target)


def test_publish_sends_what_the_site_reads_without_the_heavy_columns(
    conn: Connection, target: Connection
) -> None:
    seed_rules(conn)
    save_source(conn, CODE_59_1, LAW_59_1)
    live = date(2026, 12, 1)
    _, _, public_id = preflight.run_preflight(target, preflight.demo_visit(live), AT)

    published = copy_db.publish(conn, target)

    assert published.rows["rule"] == 2 and published.bytes_sent > 0
    assert "decision" not in published.rows
    pages = target.execute("SELECT raw_page FROM snapshot").fetchall()
    assert pages and all(page["raw_page"] == "" for page in pages)
    law = target.execute("SELECT text, raw_body FROM source_text").fetchall()
    assert law and all(row["text"] is None and row["raw_body"] is None for row in law)
    # the live site's own rows are untouched, and the published rules decide the same way
    kept = target.execute("SELECT 1 FROM decision WHERE public_id = %s", (public_id,)).fetchone()
    assert kept is not None
    here = preflight.run_preflight(conn, preflight.demo_visit(live), AT)[0]
    there = preflight.run_preflight(target, preflight.demo_visit(live), AT)[0]
    assert there.model_dump(exclude={"decision_id"}) == here.model_dump(exclude={"decision_id"})


def test_publishing_twice_changes_nothing_and_carries_updates(
    conn: Connection, target: Connection
) -> None:
    seed_rules(conn)
    copy_db.publish(conn, target)
    conn.execute("UPDATE rule SET summary = 'Reworded.' WHERE id = (SELECT min(id) FROM rule)")
    conn.commit()

    copy_db.publish(conn, target)

    counts = {t: n for t, n in copy_db.row_counts(target).items() if t not in copy_db.LIVE_ONLY}
    mine = {t: n for t, n in copy_db.row_counts(conn).items() if t not in copy_db.LIVE_ONLY}
    assert counts == mine
    summary = target.execute("SELECT summary FROM rule ORDER BY id LIMIT 1").fetchone()["summary"]
    assert summary == "Reworded."


def test_every_table_with_data_is_on_the_copy_list(conn: Connection) -> None:
    rows = conn.execute(
        "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'"
    ).fetchall()
    names = {row["table_name"] for row in rows} - {"schema_migration"}
    names = {name for name in names if not name.startswith(copy_db.CHECKPOINT_PREFIX)}
    assert names == set(copy_db.TABLES)


def test_fresh_publish_drops_rows_from_another_working_database(
    conn: Connection, target: Connection
) -> None:
    seed_rules(conn)
    copy_db.publish(conn, target)
    # a rule id the working database never had, as if published from another one
    target.execute("UPDATE rule SET id = id + 1000 WHERE id = (SELECT min(id) FROM rule)")
    target.commit()
    _, _, public_id = preflight.run_preflight(target, preflight.demo_visit(date(2026, 12, 1)), AT)

    copy_db.publish(conn, target, fresh=True)

    ids = {row["id"] for row in target.execute("SELECT id FROM rule").fetchall()}
    assert ids == {row["id"] for row in conn.execute("SELECT id FROM rule").fetchall()}
    kept = target.execute("SELECT 1 FROM decision WHERE public_id = %s", (public_id,)).fetchone()
    assert kept is not None  # a share link made on the live site survives


def test_share_links_are_added_by_public_id_without_touching_existing_ones(
    conn: Connection, target: Connection
) -> None:
    seed_rules(conn)
    _, _, old_link = preflight.run_preflight(conn, preflight.demo_visit(date(2026, 12, 1)), AT)
    copy_db.publish(conn, target)
    _, live_id, live_link = preflight.run_preflight(
        target, preflight.demo_visit(date(2026, 12, 2)), AT
    )

    first = copy_db.publish(conn, target, share_links=True)
    again = copy_db.publish(conn, target, share_links=True)

    assert (first.rows["decision"], again.rows["decision"]) == (1, 0)
    links = {r["public_id"] for r in target.execute("SELECT public_id FROM decision").fetchall()}
    assert links == {old_link, live_link}
    live = target.execute("SELECT id FROM decision WHERE public_id = %s", (live_link,)).fetchone()
    assert live["id"] == live_id
