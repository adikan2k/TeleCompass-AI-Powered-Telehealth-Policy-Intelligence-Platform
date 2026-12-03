"""Moving rows between TeleCompass databases.

copy_all: everything, into an empty database (the move to Neon, D15; the move home, D28).
Rows keep their ids, so every link between tables, and every share link, still works.

publish: what the live site reads, from the working database on this machine into the serving
database (D28). The heavy columns (raw pages, law text) stay here; tables only the live site
writes are never touched. Rows are matched by id and sent again each time, so publishing twice
changes nothing. Nothing is fetched or re-run.
"""

from dataclasses import dataclass

from telecompass.db import Connection

# Parents before children, so every row's references already exist when it arrives.
TABLES = [
    "fetch_log",
    "snapshot",
    "parse_run",
    "entry",
    "glance_answer",
    "source_text",
    "diff_run",
    "entry_change",
    "source_change",
    "extraction_run",
    "model_batch",
    "batch_request",
    "model_call",
    "extraction_item",
    "rule",
    "change_proposal",
    "change_decision",
    "rule_retirement",
    "override_confirmation",
    "label_sample",
    "label",
    "auto_review",
    "reviewer_check",
    "rule_review",
    "decision",
    "rate_counter",
]

# LangGraph keeps its own checkpoint tables in the same database. They hold the paused state of
# a change review, which belongs to the database it was made in, so they are not copied.
CHECKPOINT_PREFIX = "checkpoint"

# Written only by the live API (share links, rate counters): publishing never touches them.
LIVE_ONLY = {"decision", "rate_counter"}

# The bulk of the database, never read by the live site: blanked in the serving copy. The full
# raw pages and law text stay in the working database, where quotes are checked (rules 10, 14).
SLIM = {
    "snapshot": {"raw_page": "''"},
    "source_text": {"text": "NULL::text", "raw_body": "NULL::bytea"},
}


class TargetNotEmpty(RuntimeError):
    """The target already holds rows, so nothing was copied."""


def row_counts(conn: Connection) -> dict[str, int]:
    return {
        table: conn.execute(f"SELECT count(*) AS n FROM {table}").fetchone()["n"]  # noqa: S608
        for table in TABLES
    }


def copy_all(source: Connection, target: Connection) -> dict[str, int]:
    """Copy every table. Returns the number of rows copied per table."""
    filled = {table: count for table, count in row_counts(target).items() if count}
    if filled:
        raise TargetNotEmpty(f"The target already has rows in: {', '.join(filled)}.")
    for table in TABLES:
        read = f"COPY {table} TO STDOUT (FORMAT BINARY)"
        write = f"COPY {table} FROM STDIN (FORMAT BINARY)"
        with source.cursor().copy(read) as out, target.cursor().copy(write) as into:
            for block in out:
                into.write(block)
        _advance_id(target, table)
    target.commit()
    source.rollback()
    return row_counts(target)


def _advance_id(conn: Connection, table: str) -> None:
    """Move a table's id counter past the copied rows, so new rows do not collide."""
    has_id = conn.execute(
        "SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' "
        "AND table_name = %s AND column_name = 'id'",
        (table,),
    ).fetchone()
    if not has_id:  # a table without an id column has no counter to move
        return
    sequence = conn.execute("SELECT pg_get_serial_sequence(%s, 'id') AS name", (table,)).fetchone()
    if sequence and sequence["name"]:
        conn.execute(
            f"SELECT setval(%s, greatest((SELECT coalesce(max(id), 0) FROM {table}), 1))",  # noqa: S608
            (sequence["name"],),
        )


@dataclass
class Published:
    rows: dict[str, int]  # rows sent per table
    bytes_sent: int  # what went over the wire to the serving database


def _columns(conn: Connection, table: str) -> list[str]:
    rows = conn.execute(
        "SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' "
        "AND table_name = %s ORDER BY ordinal_position",
        (table,),
    ).fetchall()
    return [row["column_name"] for row in rows]


def publish(
    source: Connection, target: Connection, fresh: bool = False, share_links: bool = False
) -> Published:
    """Send every row the live site reads, without the heavy columns, in one transaction.

    New rows are added and changed rows updated, matched by id. Data only flows into the
    target: nothing is read back from it but column names, so its transfer allowance is spared.

    fresh: first empty the published tables on the target, for when its rows came from a
    different working database whose ids mean other rows. Share links and counters stay.
    share_links: also add saved answers the target lacks, matched by their public id. They get
    new ids there; an answer already on the target is never changed.
    """
    rows: dict[str, int] = {}
    sent = 0
    published = [table for table in TABLES if table not in LIVE_ONLY]
    if fresh:
        # No CASCADE: if a live-only table ever referenced these, this fails instead of wiping it.
        target.execute(f"TRUNCATE {', '.join(published)} RESTART IDENTITY")
    for table in TABLES:
        if table in LIVE_ONLY:
            continue
        columns = _columns(source, table)
        blank = SLIM.get(table, {})
        picked = ", ".join(f"{blank[c]} AS {c}" if c in blank else c for c in columns)
        names = ", ".join(columns)
        staging = f"incoming_{table}"
        target.execute(f"CREATE TEMP TABLE {staging} (LIKE {table}) ON COMMIT DROP")
        read = f"COPY (SELECT {picked} FROM {table} ORDER BY id) TO STDOUT (FORMAT BINARY)"  # noqa: S608
        write = f"COPY {staging} ({names}) FROM STDIN (FORMAT BINARY)"
        with source.cursor().copy(read) as out, target.cursor().copy(write) as into:
            for block in out:
                sent += len(block)
                into.write(block)
        updates = ", ".join(f"{c} = EXCLUDED.{c}" for c in columns if c != "id")
        result = target.execute(
            f"INSERT INTO {table} ({names}) SELECT {names} FROM {staging} "  # noqa: S608
            f"ON CONFLICT (id) DO UPDATE SET {updates}"
        )
        rows[table] = result.rowcount
        _advance_id(target, table)
    if share_links:
        rows["decision"], links_sent = _add_share_links(source, target)
        sent += links_sent
    target.commit()
    source.rollback()
    return Published(rows, sent)


SHARE_COLUMNS = "public_id, visit, visit_date, answer, rule_ids, created_at"


def _add_share_links(source: Connection, target: Connection) -> tuple[int, int]:
    """Saved answers with a public id that the target lacks, added with new ids there."""
    target.execute(
        "CREATE TEMP TABLE incoming_decision ON COMMIT DROP AS "
        f"SELECT {SHARE_COLUMNS} FROM decision WITH NO DATA"  # noqa: S608
    )
    read = (
        f"COPY (SELECT {SHARE_COLUMNS} FROM decision WHERE public_id IS NOT NULL ORDER BY id) "  # noqa: S608
        "TO STDOUT (FORMAT BINARY)"
    )
    write = f"COPY incoming_decision ({SHARE_COLUMNS}) FROM STDIN (FORMAT BINARY)"
    sent = 0
    with source.cursor().copy(read) as out, target.cursor().copy(write) as into:
        for block in out:
            sent += len(block)
            into.write(block)
    added = target.execute(
        f"INSERT INTO decision ({SHARE_COLUMNS}) SELECT {SHARE_COLUMNS} FROM incoming_decision i "  # noqa: S608
        "WHERE NOT EXISTS (SELECT 1 FROM decision d WHERE d.public_id = i.public_id)"
    ).rowcount
    return added, sent
