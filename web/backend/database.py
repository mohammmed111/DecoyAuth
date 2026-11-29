"""
Dual-store persistence layer for DecoyAuth.

Supports two backends seamlessly:
  1. Supabase PostgreSQL (when `DATABASE_URL` is set — permanent cloud persistence):
     - `auth_store` schema: `users`, `sweetwords`, `events`, `bans`
     - `honeychecker_store` schema: isolated `sugarwords` (ONLY `user_id`, `sugarword_index`)
  2. Local SQLite (when `DATABASE_URL` is unset — offline local development):
     - `auth.db`: `users`, `sweetwords`, `security_logs`, `bans`
     - `honeychecker.db`: isolated `sugarwords` (ONLY `user_id`, `sugarword_index`)
"""

from __future__ import annotations

import os
import secrets
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Callable, Iterable

from security import hash_password

DATABASE_URL = os.environ.get("DATABASE_URL", "").strip()
USE_POSTGRES = bool(DATABASE_URL)
DB_BACKEND = "postgres" if USE_POSTGRES else "sqlite"

if USE_POSTGRES:
    import psycopg2
    import psycopg2.extras

# Table names & SQL dialect tokens
T_USERS = "auth_store.users" if USE_POSTGRES else "users"
T_SWEETWORDS = "auth_store.sweetwords" if USE_POSTGRES else "sweetwords"
T_EVENTS = "auth_store.events" if USE_POSTGRES else "security_logs"
T_BANS = "auth_store.bans" if USE_POSTGRES else "bans"
T_SUGARWORDS = "honeychecker_store.sugarwords" if USE_POSTGRES else "sugarwords"

BOOL_TRUE = "TRUE" if USE_POSTGRES else "1"
BOOL_FALSE = "FALSE" if USE_POSTGRES else "0"
LIKE_OP = "ILIKE" if USE_POSTGRES else "LIKE"

# Local SQLite paths (fallback when DATABASE_URL is not configured)
DATA_DIR = (
    Path("/tmp/decoyauth_data")
    if os.environ.get("VERCEL")
    else Path(__file__).resolve().parent / "data"
)
AUTH_DB_PATH = DATA_DIR / "auth.db"
HONEYCHECKER_DB_PATH = DATA_DIR / "honeychecker.db"


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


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


def _connect_postgres() -> DBConnection:
    conn = psycopg2.connect(
        _normalize_pg_url(DATABASE_URL),
        connect_timeout=10,
    )
    return DBConnection(conn, is_postgres=True)


def get_auth_conn() -> DBConnection:
    if USE_POSTGRES:
        return _connect_postgres()
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(AUTH_DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return DBConnection(conn, is_postgres=False)


def get_honeychecker_conn() -> DBConnection:
    """Separate connection to the isolated Honeychecker store."""
    if USE_POSTGRES:
        return _connect_postgres()
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(HONEYCHECKER_DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return DBConnection(conn, is_postgres=False)


def init_databases() -> None:
    if USE_POSTGRES:
        # Supabase schemas (`auth_store` and `honeychecker_store`) are managed via migrations;
        # verify connectivity on startup.
        with get_auth_conn() as auth:
            auth.execute("SELECT 1").fetchone()
        return

    DATA_DIR.mkdir(parents=True, exist_ok=True)

    with get_auth_conn() as auth:
        auth._conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                email TEXT NOT NULL,
                model_type TEXT NOT NULL DEFAULT 'LSTM',
                created_at TEXT NOT NULL,
                is_banned INTEGER NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS sweetwords (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                sweetword_index INTEGER NOT NULL,
                password_hash TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
                UNIQUE(user_id, sweetword_index)
            );

            CREATE TABLE IF NOT EXISTS security_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                timestamp TEXT NOT NULL,
                username TEXT NOT NULL,
                ip_address TEXT NOT NULL,
                event_type TEXT NOT NULL,
                severity TEXT NOT NULL,
                details TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS bans (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT,
                ip_address TEXT,
                reason TEXT NOT NULL,
                banned_at TEXT NOT NULL,
                active INTEGER NOT NULL DEFAULT 1
            );

            CREATE INDEX IF NOT EXISTS idx_sweetwords_user ON sweetwords(user_id);
            CREATE INDEX IF NOT EXISTS idx_logs_timestamp ON security_logs(timestamp);
            CREATE INDEX IF NOT EXISTS idx_logs_event_type ON security_logs(event_type);
            CREATE INDEX IF NOT EXISTS idx_bans_active ON bans(active);
            """
        )
        auth.commit()

    with get_honeychecker_conn() as hc:
        hc._conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS sugarwords (
                user_id INTEGER PRIMARY KEY,
                sugarword_index INTEGER NOT NULL
            );
            """
        )
        hc.commit()


def log_security_event(
    auth: DBConnection,
    username: str,
    ip_address: str,
    event_type: str,
    severity: str,
    details: str,
    timestamp: str | None = None,
) -> None:
    auth.execute(
        f"""
        INSERT INTO {T_EVENTS} (timestamp, username, ip_address, event_type, severity, details)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (timestamp or utc_now_iso(), username, ip_address, event_type, severity, details),
    )


def store_user_with_sweetwords(
    username: str,
    email: str,
    real_password: str,
    model_type: str,
    generate_fn: Callable[[str, int, str], list[str]],
    ip_address: str = "127.0.0.1",
    created_at: str | None = None,
    log_event: bool = True,
) -> dict[str, Any]:
    """Generate 19 honeywords, shuffle with real password into 20 sweetwords, persist across dual stores."""
    normalized_model = "RNN" if (model_type or "").upper() == "RNN" else "LSTM"
    honeywords = generate_fn(real_password, 19, normalized_model.lower())
    sweetwords = [real_password, *honeywords[:19]]

    rng = secrets.SystemRandom()
    rng.shuffle(sweetwords)
    sugarword_index = sweetwords.index(real_password)
    hashed_sweetwords = [(idx, hash_password(sw)) for idx, sw in enumerate(sweetwords)]

    ts = created_at or utc_now_iso()

    with get_auth_conn() as auth:
        if USE_POSTGRES:
            cur = auth.execute(
                f"""
                INSERT INTO {T_USERS} (username, email, model_type, created_at, is_banned)
                VALUES (?, ?, ?, ?, FALSE)
                RETURNING id
                """,
                (username, email, normalized_model, ts),
            )
            user_id = int(cur.fetchone()["id"])
        else:
            cur = auth.execute(
                f"""
                INSERT INTO {T_USERS} (username, email, model_type, created_at, is_banned)
                VALUES (?, ?, ?, ?, 0)
                """,
                (username, email, normalized_model, ts),
            )
            user_id = int(cur.lastrowid)

        auth.executemany(
            f"""
            INSERT INTO {T_SWEETWORDS} (user_id, sweetword_index, password_hash)
            VALUES (?, ?, ?)
            """,
            [(user_id, idx, h) for idx, h in hashed_sweetwords],
        )

        if log_event:
            log_security_event(
                auth,
                username=username,
                ip_address=ip_address,
                event_type="USER_REGISTERED",
                severity="INFO",
                details=f"Account created with 20 shuffled sweetwords ({normalized_model} model)",
                timestamp=ts,
            )
        auth.commit()

    with get_honeychecker_conn() as hc:
        if USE_POSTGRES:
            hc.execute(
                f"""
                INSERT INTO {T_SUGARWORDS} (user_id, sugarword_index)
                VALUES (?, ?)
                ON CONFLICT (user_id)
                DO UPDATE SET sugarword_index = EXCLUDED.sugarword_index
                """,
                (user_id, sugarword_index),
            )
        else:
            hc.execute(
                f"""
                INSERT OR REPLACE INTO {T_SUGARWORDS} (user_id, sugarword_index)
                VALUES (?, ?)
                """,
                (user_id, sugarword_index),
            )
        hc.commit()

    return {
        "id": user_id,
        "username": username,
        "email": email,
        "model_type": normalized_model,
        "created_at": ts,
        "is_banned": False,
        "sweetword_count": len(hashed_sweetwords),
    }


def is_banned_user_or_ip(auth: DBConnection, username: str, ip_address: str) -> Any | None:
    row = auth.execute(
        f"""
        SELECT id, username, ip_address, reason, banned_at
        FROM {T_BANS}
        WHERE active = {BOOL_TRUE}
          AND (
            (username IS NOT NULL AND LOWER(username) = LOWER(?))
            OR (ip_address IS NOT NULL AND ip_address = ?)
          )
        ORDER BY id DESC
        LIMIT 1
        """,
        (username, ip_address),
    ).fetchone()
    if row:
        return row

    user_row = auth.execute(
        f"SELECT id, username FROM {T_USERS} WHERE LOWER(username) = LOWER(?) AND is_banned = {BOOL_TRUE}",
        (username,),
    ).fetchone()
    return user_row


def get_sugarword_index(user_id: int) -> int | None:
    with get_honeychecker_conn() as hc:
        row = hc.execute(
            f"SELECT sugarword_index FROM {T_SUGARWORDS} WHERE user_id = ?",
            (user_id,),
        ).fetchone()
        return int(row["sugarword_index"]) if row else None


def seed_demo_data_if_empty(generate_fn: Callable[[str, int, str], list[str]]) -> None:
    """Populate realistic graduation-defense starter data on first run only."""
    with get_auth_conn() as auth:
        count = int(auth.execute(f"SELECT COUNT(*) AS c FROM {T_USERS}").fetchone()["c"])
        if count > 0:
            return

    now = datetime.now(timezone.utc)

    def ago(hours: float) -> str:
        return (now - timedelta(hours=hours)).strftime("%Y-%m-%dT%H:%M:%SZ")

    demo_users = [
        ("ahmed", "ahmed.hassan@decoyauth.edu", "Ahmed@2026", "LSTM", 144),
        ("sara", "sara.mahmoud@decoyauth.edu", "Sara#2026", "LSTM", 120),
        ("omar", "omar.khaled@decoyauth.edu", "Omar!9921", "RNN", 96),
        ("layla", "layla.nasser@decoyauth.edu", "Layla$404", "LSTM", 68),
        ("youssef", "youssef.adel@decoyauth.edu", "Youssef_88", "RNN", 32),
    ]

    for uname, email, pw, model, hrs in demo_users:
        try:
            store_user_with_sweetwords(
                username=uname,
                email=email,
                real_password=pw,
                model_type=model,
                generate_fn=generate_fn,
                ip_address="10.24.0.12",
                created_at=ago(hrs),
                log_event=True,
            )
        except Exception:
            # Another concurrent cold start already seeded this user
            return

    historical_events = [
        (138, "sara", "192.168.10.14", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (134, "omar", "192.168.10.22", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (130, "ahmed", "192.168.10.18", "FAILED_LOGIN", "WARNING", "Password did not match any stored sweetword"),
        (116, "sara", "192.168.10.14", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (112, "ahmed", "192.168.10.18", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (108, "unknown_bot", "45.134.26.91", "FAILED_LOGIN", "WARNING", "Unknown account credential probe"),
        (94, "omar", "192.168.10.22", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (90, "layla", "192.168.10.31", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (86, "sara", "192.168.10.14", "FAILED_LOGIN", "WARNING", "Typo detected — no sweetword match"),
        (84, "sara", "192.168.10.14", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (80, "omar", "192.168.10.22", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (70, "layla", "192.168.10.31", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (65, "sara", "192.168.10.14", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (62, "omar", "91.215.85.142", "FAILED_LOGIN", "WARNING", "External wrong-password attempt"),
        (58, "youssef", "192.168.10.44", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (55, "layla", "192.168.10.31", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (46, "sara", "192.168.10.14", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (43, "youssef", "192.168.10.44", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (40, "omar", "192.168.10.22", "FAILED_LOGIN", "WARNING", "No sweetword matched submitted password"),
        (38, "omar", "192.168.10.22", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (34, "layla", "192.168.10.31", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (31, "youssef", "185.220.101.77", "HONEYWORD_BREACH", "CRITICAL", "Honeyword trap triggered from Tor exit node — IP blocked"),
        (22, "sara", "192.168.10.14", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (20, "layla", "192.168.10.31", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (18, "omar", "192.168.10.22", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (16, "sara", "192.168.10.14", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (14, "ahmed", "185.220.101.42", "FAILED_LOGIN", "WARNING", "Suspicious login probe prior to credential stuffing"),
        (12, "youssef", "192.168.10.44", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (10, "layla", "192.168.10.31", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (6, "sara", "192.168.10.14", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (5, "omar", "192.168.10.22", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (4, "layla", "192.168.10.31", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (3, "youssef", "192.168.10.44", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (2.2, "sara", "192.168.10.14", "FAILED_LOGIN", "WARNING", "Password did not match any stored sweetword"),
        (1.6, "sara", "192.168.10.14", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (0.7, "ahmed", "185.220.101.42", "HONEYWORD_BREACH", "CRITICAL", 'Breach detected: user "ahmed" triggered a honeyword — Auto-Banned'),
        (0.3, "ahmed", "185.220.101.42", "BLOCKED_ACCESS", "WARNING", "Blocked repeat attempt from auto-banned account/IP"),
    ]

    with get_auth_conn() as auth:
        auth.executemany(
            f"""
            INSERT INTO {T_EVENTS} (timestamp, username, ip_address, event_type, severity, details)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            [
                (ago(hrs), uname, ip, etype, sev, details)
                for hrs, uname, ip, etype, sev, details in historical_events
            ],
        )

        auth.execute(f"UPDATE {T_USERS} SET is_banned = {BOOL_TRUE} WHERE username = 'ahmed'")
        auth.execute(
            f"""
            INSERT INTO {T_BANS} (username, ip_address, reason, banned_at, active)
            VALUES (?, ?, ?, ?, {BOOL_TRUE})
            """,
            (
                "ahmed",
                "185.220.101.42",
                "Honeyword trap triggered during credential stuffing — Auto-Banned",
                ago(0.7),
            ),
        )
        auth.execute(
            f"""
            INSERT INTO {T_BANS} (username, ip_address, reason, banned_at, active)
            VALUES (?, ?, ?, ?, {BOOL_TRUE})
            """,
            (
                None,
                "185.220.101.77",
                "Automated Tor honeyword breach attempt against youssef",
                ago(31),
            ),
        )
        auth.commit()
