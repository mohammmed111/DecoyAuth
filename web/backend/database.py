"""
Physically separated dual-database persistence layer for DecoyAuth.

Operates two completely isolated database connections linked solely by `user_id`
inside FastAPI:
  1. Auth DB (`DATABASE_URL`, falling back locally to `auth_store.db`):
     - `users`: id (UUID TEXT PK), username (UNIQUE), is_banned, created_at
     - `sweetwords`: 10 salted hashes per user (1 real + 9 LSTM honeywords, shuffled, indices 0..9)
     - `security_events`: REGISTER, LOGIN_SUCCESS, LOGIN_FAILED, BREACH_DETECTED,
       ACCOUNT_BANNED, ACCOUNT_UNBANNED
  2. Honeychecker DB (`HONEYCHECKER_DATABASE_URL`, falling back locally to `honeychecker_store.db`):
     - `honeychecker_indices`: ONLY (user_id, sugarword_index, created_at)
       Strictly zero usernames, zero passwords, and zero hashes.
"""

from __future__ import annotations

import os
import secrets
import sqlite3
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Callable, Iterable

from security import hash_password

HONEYWORD_COUNT = 9
SWEETWORD_COUNT = 10  # 1 real password + 9 LSTM honeywords (indices 0..9)

AUTH_DATABASE_URL = os.environ.get("DATABASE_URL", "").strip()
HONEYCHECKER_DATABASE_URL = os.environ.get("HONEYCHECKER_DATABASE_URL", "").strip()

AUTH_USE_POSTGRES = bool(AUTH_DATABASE_URL)
HC_USE_POSTGRES = bool(HONEYCHECKER_DATABASE_URL)

AUTH_DB_BACKEND = "postgres" if AUTH_USE_POSTGRES else "sqlite"
HC_DB_BACKEND = "postgres" if HC_USE_POSTGRES else "sqlite"

if AUTH_USE_POSTGRES or HC_USE_POSTGRES:
    import psycopg2
    import psycopg2.extras

# SQL dialect helpers for Auth DB
AUTH_BOOL_TRUE = "TRUE" if AUTH_USE_POSTGRES else "1"
AUTH_BOOL_FALSE = "FALSE" if AUTH_USE_POSTGRES else "0"
AUTH_LIKE_OP = "ILIKE" if AUTH_USE_POSTGRES else "LIKE"

# Local SQLite paths (two completely separate database files when env vars are unset)
DATA_DIR = (
    Path("/tmp/decoyauth_data")
    if os.environ.get("VERCEL")
    else Path(__file__).resolve().parent / "data"
)
AUTH_DB_PATH = DATA_DIR / "auth_store.db"
HONEYCHECKER_DB_PATH = DATA_DIR / "honeychecker_store.db"


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def format_timestamp(value: Any) -> str:
    """Normalize datetime or string timestamps to UTC ISO-8601 strings."""
    if isinstance(value, datetime):
        dt = value if value.tzinfo else value.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    return str(value) if value is not None else utc_now_iso()


def _normalize_pg_url(url: str) -> str:
    if "sslmode=" not in url:
        sep = "&" if "?" in url else "?"
        return f"{url}{sep}sslmode=require"
    return url


class DBConnection:
    """Thin DB-API wrapper unifying SQLite and PostgreSQL with safe resource cleanup."""

    def __init__(self, conn: Any, is_postgres: bool) -> None:
        self._conn = conn
        self.is_postgres = is_postgres

    def _adapt_sql(self, sql: str) -> str:
        if not self.is_postgres:
            return sql
        return sql.replace("?", "%s")

    def execute(self, sql: str, params: Iterable[Any] = ()) -> Any:
        adapted = self._adapt_sql(sql)
        if self.is_postgres:
            cur = self._conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor)
            cur.execute(adapted, tuple(params))
            return cur
        return self._conn.execute(adapted, tuple(params))

    def executemany(self, sql: str, seq_of_params: Iterable[Iterable[Any]]) -> Any:
        adapted = self._adapt_sql(sql)
        if self.is_postgres:
            cur = self._conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor)
            psycopg2.extras.execute_batch(
                cur, adapted, [tuple(p) for p in seq_of_params], page_size=100
            )
            return cur
        return self._conn.executemany(adapted, seq_of_params)

    def commit(self) -> None:
        self._conn.commit()

    def rollback(self) -> None:
        self._conn.rollback()

    def close(self) -> None:
        self._conn.close()

    def __enter__(self) -> DBConnection:
        return self

    def __exit__(self, exc_type, exc, tb) -> None:
        try:
            if exc_type is not None:
                self._conn.rollback()
        finally:
            self._conn.close()


def _connect_postgres(url: str) -> DBConnection:
    conn = psycopg2.connect(
        _normalize_pg_url(url),
        connect_timeout=10,
    )
    return DBConnection(conn, is_postgres=True)


def get_auth_conn() -> DBConnection:
    """Connect to Database 1 — Auth DB (`DATABASE_URL` or local `auth_store.db`)."""
    if AUTH_USE_POSTGRES:
        return _connect_postgres(AUTH_DATABASE_URL)
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(AUTH_DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return DBConnection(conn, is_postgres=False)


def get_honeychecker_conn() -> DBConnection:
    """Connect to Database 2 — Honeychecker DB (`HONEYCHECKER_DATABASE_URL` or local `honeychecker_store.db`)."""
    if HC_USE_POSTGRES:
        return _connect_postgres(HONEYCHECKER_DATABASE_URL)
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(HONEYCHECKER_DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return DBConnection(conn, is_postgres=False)


def init_databases() -> None:
    """Initialize required schemas on both physically separated databases."""
    if not AUTH_USE_POSTGRES or not HC_USE_POSTGRES:
        DATA_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Initialize Auth DB (Database 1)
    with get_auth_conn() as auth:
        if AUTH_USE_POSTGRES:
            existing = auth.execute(
                """
                SELECT
                    to_regclass('public.users') AS u,
                    to_regclass('public.sweetwords') AS s,
                    to_regclass('public.security_events') AS e
                """
            ).fetchone()
            if not (existing and existing["u"] and existing["s"] and existing["e"]):
                auth.execute(
                    """
                    CREATE TABLE IF NOT EXISTS users (
                        id TEXT PRIMARY KEY,
                        username TEXT UNIQUE NOT NULL,
                        is_banned BOOLEAN NOT NULL DEFAULT FALSE,
                        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
                    );
                    """
                )
                auth.execute(
                    """
                    CREATE TABLE IF NOT EXISTS sweetwords (
                        id SERIAL PRIMARY KEY,
                        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                        sweetword_index INTEGER NOT NULL,
                        password_hash TEXT NOT NULL,
                        UNIQUE(user_id, sweetword_index)
                    );
                    """
                )
                auth.execute(
                    """
                    CREATE TABLE IF NOT EXISTS security_events (
                        id SERIAL PRIMARY KEY,
                        user_id TEXT,
                        username TEXT NOT NULL,
                        event_type TEXT NOT NULL,
                        ip_address TEXT NOT NULL,
                        user_agent TEXT NOT NULL DEFAULT '',
                        details TEXT NOT NULL,
                        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
                    );
                    """
                )
                auth.execute("CREATE INDEX IF NOT EXISTS idx_sweetwords_user_id ON sweetwords(user_id);")
                auth.execute("CREATE INDEX IF NOT EXISTS idx_security_events_created_at ON security_events(created_at);")
                auth.execute("CREATE INDEX IF NOT EXISTS idx_security_events_event_type ON security_events(event_type);")
                auth.execute("CREATE INDEX IF NOT EXISTS idx_security_events_user_id ON security_events(user_id);")
                auth.commit()
        else:
            auth._conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS users (
                    id TEXT PRIMARY KEY,
                    username TEXT UNIQUE NOT NULL,
                    is_banned BOOLEAN NOT NULL DEFAULT 0,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
                );

                CREATE TABLE IF NOT EXISTS sweetwords (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id TEXT NOT NULL,
                    sweetword_index INTEGER NOT NULL,
                    password_hash TEXT NOT NULL,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
                    UNIQUE(user_id, sweetword_index)
                );

                CREATE TABLE IF NOT EXISTS security_events (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id TEXT,
                    username TEXT NOT NULL,
                    event_type TEXT NOT NULL,
                    ip_address TEXT NOT NULL,
                    user_agent TEXT NOT NULL DEFAULT '',
                    details TEXT NOT NULL,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
                );

                CREATE INDEX IF NOT EXISTS idx_sweetwords_user_id ON sweetwords(user_id);
                CREATE INDEX IF NOT EXISTS idx_security_events_created_at ON security_events(created_at);
                CREATE INDEX IF NOT EXISTS idx_security_events_event_type ON security_events(event_type);
                CREATE INDEX IF NOT EXISTS idx_security_events_user_id ON security_events(user_id);
                """
            )
            auth.commit()

    # 2. Initialize Honeychecker DB (Database 2 — strictly isolated)
    with get_honeychecker_conn() as hc:
        if HC_USE_POSTGRES:
            hc_existing = hc.execute(
                "SELECT to_regclass('public.honeychecker_indices') AS h"
            ).fetchone()
            if not (hc_existing and hc_existing["h"]):
                hc.execute(
                    """
                    CREATE TABLE IF NOT EXISTS honeychecker_indices (
                        user_id TEXT PRIMARY KEY,
                        sugarword_index INTEGER NOT NULL,
                        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
                    );
                    """
                )
                hc.commit()
        else:
            hc.execute(
                """
                CREATE TABLE IF NOT EXISTS honeychecker_indices (
                    user_id TEXT PRIMARY KEY,
                    sugarword_index INTEGER NOT NULL,
                    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
                );
                """
            )
            hc.commit()


def check_databases_health() -> dict[str, bool]:
    """Probe live connectivity on both Auth DB and Honeychecker DB."""
    auth_ok = False
    hc_ok = False
    try:
        with get_auth_conn() as auth:
            auth.execute("SELECT 1").fetchone()
            auth_ok = True
    except Exception:
        auth_ok = False

    try:
        with get_honeychecker_conn() as hc:
            hc.execute("SELECT 1").fetchone()
            hc_ok = True
    except Exception:
        hc_ok = False

    return {
        "auth_db_connected": auth_ok,
        "honeychecker_db_connected": hc_ok,
    }


def log_security_event(
    auth: DBConnection,
    event_type: str,
    username: str,
    ip_address: str,
    details: str,
    user_id: str | None = None,
    user_agent: str = "",
    created_at: str | None = None,
) -> None:
    auth.execute(
        """
        INSERT INTO security_events (user_id, username, event_type, ip_address, user_agent, details, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (
            user_id,
            username,
            event_type,
            ip_address,
            user_agent or "",
            details,
            created_at or utc_now_iso(),
        ),
    )


def save_sugarword_index(
    user_id: str,
    sugarword_index: int,
    created_at: str | None = None,
) -> None:
    """Persist ONLY (user_id, sugarword_index, created_at) in Database 2 (Honeychecker DB)."""
    ts = created_at or utc_now_iso()
    with get_honeychecker_conn() as hc:
        if HC_USE_POSTGRES:
            hc.execute(
                """
                INSERT INTO honeychecker_indices (user_id, sugarword_index, created_at)
                VALUES (?, ?, ?)
                ON CONFLICT (user_id)
                DO UPDATE SET sugarword_index = EXCLUDED.sugarword_index
                """,
                (user_id, sugarword_index, ts),
            )
        else:
            hc.execute(
                """
                INSERT OR REPLACE INTO honeychecker_indices (user_id, sugarword_index, created_at)
                VALUES (?, ?, ?)
                """,
                (user_id, sugarword_index, ts),
            )
        hc.commit()


def delete_sugarword_index(user_id: str) -> None:
    """Compensating cleanup for Database 2 if Auth DB commit fails."""
    try:
        with get_honeychecker_conn() as hc:
            hc.execute("DELETE FROM honeychecker_indices WHERE user_id = ?", (user_id,))
            hc.commit()
    except Exception:
        pass


def get_sugarword_index(user_id: str) -> int | None:
    """Query Database 2 (Honeychecker DB) solely by user_id."""
    with get_honeychecker_conn() as hc:
        row = hc.execute(
            "SELECT sugarword_index FROM honeychecker_indices WHERE user_id = ?",
            (user_id,),
        ).fetchone()
        return int(row["sugarword_index"]) if row else None


def store_user_with_sweetwords(
    username: str,
    real_password: str,
    generate_fn: Callable[[str, int], list[str]],
    ip_address: str = "127.0.0.1",
    user_agent: str = "",
    created_at: str | None = None,
    log_event: bool = True,
    on_honeywords_generated: Callable[[str, list[str], int], None] | None = None,
) -> dict[str, Any]:
    """
    Generate 9 LSTM honeywords, shuffle with the real password into 10 sweetwords
    (indices 0..9) using secrets.SystemRandom(), and persist across Auth DB +
    Honeychecker DB with atomic rollback on cross-database failure.
    """
    honeywords = generate_fn(real_password, HONEYWORD_COUNT)
    if len(honeywords) < HONEYWORD_COUNT:
        raise RuntimeError(
            f"Expected {HONEYWORD_COUNT} honeywords from LSTM generator, received {len(honeywords)}."
        )

    generated_decoys = list(honeywords[:HONEYWORD_COUNT])
    sweetwords = [real_password, *generated_decoys]
    secrets.SystemRandom().shuffle(sweetwords)
    sugarword_index = sweetwords.index(real_password)

    if on_honeywords_generated is not None:
        on_honeywords_generated(username, generated_decoys, sugarword_index)

    hashed_sweetwords = [(idx, hash_password(sw)) for idx, sw in enumerate(sweetwords)]

    user_id = str(uuid.uuid4())
    ts = created_at or utc_now_iso()

    with get_auth_conn() as auth:
        auth.execute(
            f"""
            INSERT INTO users (id, username, is_banned, created_at)
            VALUES (?, ?, {AUTH_BOOL_FALSE}, ?)
            """,
            (user_id, username, ts),
        )
        auth.executemany(
            """
            INSERT INTO sweetwords (user_id, sweetword_index, password_hash)
            VALUES (?, ?, ?)
            """,
            [(user_id, idx, h) for idx, h in hashed_sweetwords],
        )
        if log_event:
            log_security_event(
                auth,
                event_type="REGISTER",
                username=username,
                user_id=user_id,
                ip_address=ip_address,
                user_agent=user_agent,
                details=f"Account registered and initialized with {SWEETWORD_COUNT} LSTM sweetwords",
                created_at=ts,
            )

        # Write to Database 2 (Honeychecker DB). If this fails for ANY reason,
        # immediately roll back Database 1 so no orphaned/broken account remains.
        try:
            save_sugarword_index(user_id=user_id, sugarword_index=sugarword_index, created_at=ts)
        except Exception:
            auth.rollback()
            raise

        # Commit Database 1; if committing DB 1 fails after DB 2 succeeded,
        # clean up the DB 2 entry to preserve cross-DB consistency.
        try:
            auth.commit()
        except Exception:
            delete_sugarword_index(user_id)
            raise

    return {
        "id": user_id,
        "username": username,
        "created_at": ts,
    }


def seed_demo_data_if_empty(generate_fn: Callable[[str, int], list[str]]) -> None:
    """Populate realistic starter data on first run only (LSTM-only, dual-DB)."""
    with get_auth_conn() as auth:
        count = int(auth.execute("SELECT COUNT(*) AS c FROM users").fetchone()["c"])
        if count > 0:
            return

    now = datetime.now(timezone.utc)

    def ago(hours: float) -> str:
        return (now - timedelta(hours=hours)).strftime("%Y-%m-%dT%H:%M:%SZ")

    demo_users = [
        ("ahmed", "Ahmed@2026", 144, "10.24.0.12"),
        ("sara", "Sara#2026", 120, "10.24.0.15"),
        ("omar", "Omar!9921", 96, "10.24.0.21"),
        ("layla", "Layla$404", 68, "10.24.0.34"),
        ("youssef", "Youssef_88", 32, "10.24.0.41"),
    ]

    user_ids: dict[str, str] = {}
    for uname, pw, hrs, reg_ip in demo_users:
        try:
            created = store_user_with_sweetwords(
                username=uname,
                real_password=pw,
                generate_fn=generate_fn,
                ip_address=reg_ip,
                user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
                created_at=ago(hrs),
                log_event=True,
            )
            user_ids[uname] = created["id"]
        except Exception:
            # Another concurrent cold start already seeded this user
            return

    youssef_sugar = get_sugarword_index(user_ids["youssef"])
    youssef_breach_idx = ((youssef_sugar if youssef_sugar is not None else 0) + 1) % SWEETWORD_COUNT
    ahmed_sugar = get_sugarword_index(user_ids["ahmed"])
    ahmed_breach_idx = ((ahmed_sugar if ahmed_sugar is not None else 0) + 2) % SWEETWORD_COUNT

    historical_events = [
        (138, "sara", "192.168.10.14", "LOGIN_SUCCESS", "Authenticated successfully"),
        (134, "omar", "192.168.10.22", "LOGIN_SUCCESS", "Authenticated successfully"),
        (130, "ahmed", "192.168.10.18", "LOGIN_FAILED", "Invalid password — no stored hash matched"),
        (116, "sara", "192.168.10.14", "LOGIN_SUCCESS", "Authenticated successfully"),
        (112, "ahmed", "192.168.10.18", "LOGIN_SUCCESS", "Authenticated successfully"),
        (108, "unknown_bot", "45.134.26.91", "LOGIN_FAILED", "Failed login attempt for unknown username"),
        (94, "omar", "192.168.10.22", "LOGIN_SUCCESS", "Authenticated successfully"),
        (90, "layla", "192.168.10.31", "LOGIN_SUCCESS", "Authenticated successfully"),
        (86, "sara", "192.168.10.14", "LOGIN_FAILED", "Invalid password — no stored hash matched"),
        (84, "sara", "192.168.10.14", "LOGIN_SUCCESS", "Authenticated successfully"),
        (80, "omar", "192.168.10.22", "LOGIN_SUCCESS", "Authenticated successfully"),
        (70, "layla", "192.168.10.31", "LOGIN_SUCCESS", "Authenticated successfully"),
        (65, "sara", "192.168.10.14", "LOGIN_SUCCESS", "Authenticated successfully"),
        (62, "omar", "91.215.85.142", "LOGIN_FAILED", "Invalid password — no stored hash matched"),
        (58, "youssef", "192.168.10.44", "LOGIN_SUCCESS", "Authenticated successfully"),
        (55, "layla", "192.168.10.31", "LOGIN_SUCCESS", "Authenticated successfully"),
        (46, "sara", "192.168.10.14", "LOGIN_SUCCESS", "Authenticated successfully"),
        (43, "youssef", "192.168.10.44", "LOGIN_SUCCESS", "Authenticated successfully"),
        (40, "omar", "192.168.10.22", "LOGIN_FAILED", "Invalid password — no stored hash matched"),
        (38, "omar", "192.168.10.22", "LOGIN_SUCCESS", "Authenticated successfully"),
        (34, "layla", "192.168.10.31", "LOGIN_SUCCESS", "Authenticated successfully"),
        (
            31,
            "youssef",
            "185.220.101.77",
            "BREACH_DETECTED",
            f'Honeyword breach detected for user "youssef" (matched index #{youssef_breach_idx}) — Account automatically banned',
        ),
        (28, "youssef", "10.24.0.1", "ACCOUNT_UNBANNED", "Account unbanned by security administrator"),
        (22, "sara", "192.168.10.14", "LOGIN_SUCCESS", "Authenticated successfully"),
        (20, "layla", "192.168.10.31", "LOGIN_SUCCESS", "Authenticated successfully"),
        (18, "omar", "192.168.10.22", "LOGIN_SUCCESS", "Authenticated successfully"),
        (16, "sara", "192.168.10.14", "LOGIN_SUCCESS", "Authenticated successfully"),
        (14, "ahmed", "185.220.101.42", "LOGIN_FAILED", "Invalid password — no stored hash matched"),
        (12, "youssef", "192.168.10.44", "LOGIN_SUCCESS", "Authenticated successfully"),
        (10, "layla", "192.168.10.31", "LOGIN_SUCCESS", "Authenticated successfully"),
        (6, "sara", "192.168.10.14", "LOGIN_SUCCESS", "Authenticated successfully"),
        (5, "omar", "192.168.10.22", "LOGIN_SUCCESS", "Authenticated successfully"),
        (4, "layla", "192.168.10.31", "LOGIN_SUCCESS", "Authenticated successfully"),
        (3, "youssef", "192.168.10.44", "LOGIN_SUCCESS", "Authenticated successfully"),
        (2.2, "sara", "192.168.10.14", "LOGIN_FAILED", "Invalid password — no stored hash matched"),
        (1.6, "sara", "192.168.10.14", "LOGIN_SUCCESS", "Authenticated successfully"),
        (
            0.7,
            "ahmed",
            "185.220.101.42",
            "BREACH_DETECTED",
            f'Honeyword breach detected for user "ahmed" (matched index #{ahmed_breach_idx}) — Account automatically banned',
        ),
        (0.3, "ahmed", "185.220.101.42", "LOGIN_FAILED", "Blocked login attempt for banned account"),
    ]

    with get_auth_conn() as auth:
        auth.executemany(
            """
            INSERT INTO security_events (user_id, username, event_type, ip_address, user_agent, details, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            [
                (
                    user_ids.get(uname),
                    uname,
                    etype,
                    ip,
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
                    details,
                    ago(hrs),
                )
                for hrs, uname, ip, etype, details in historical_events
            ],
        )

        auth.execute(
            f"UPDATE users SET is_banned = {AUTH_BOOL_TRUE} WHERE username = ?",
            ("ahmed",),
        )
        auth.commit()
