"""
Dual-database storage layer for DecoyAuth.

Strictly separates:
  1. auth.db          — users, 20 hashed sweetwords per user, security_logs, bans
  2. honeychecker.db  — ONLY user_id and sugarword_index (isolated verification oracle)
"""

from __future__ import annotations

import os
import secrets
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Callable

from security import hash_password

DATA_DIR = (
    Path("/tmp/decoyauth_data")
    if os.environ.get("VERCEL")
    else Path(__file__).resolve().parent / "data"
)
AUTH_DB_PATH = DATA_DIR / "auth.db"
HONEYCHECKER_DB_PATH = DATA_DIR / "honeychecker.db"


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def get_auth_conn() -> sqlite3.Connection:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(AUTH_DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def get_honeychecker_conn() -> sqlite3.Connection:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(HONEYCHECKER_DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def init_databases() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)

    with get_auth_conn() as auth:
        auth.executescript(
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

    with get_honeychecker_conn() as hc:
        hc.executescript(
            """
            CREATE TABLE IF NOT EXISTS sugarwords (
                user_id INTEGER PRIMARY KEY,
                sugarword_index INTEGER NOT NULL
            );
            """
        )


def log_security_event(
    auth: sqlite3.Connection,
    username: str,
    ip_address: str,
    event_type: str,
    severity: str,
    details: str,
    timestamp: str | None = None,
) -> None:
    auth.execute(
        """
        INSERT INTO security_logs (timestamp, username, ip_address, event_type, severity, details)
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
    """Generate 19 honeywords, shuffle with real password into 20 sweetwords, persist across dual DBs."""
    normalized_model = "RNN" if (model_type or "").upper() == "RNN" else "LSTM"
    honeywords = generate_fn(real_password, 19, normalized_model.lower())
    sweetwords = [real_password, *honeywords[:19]]

    rng = secrets.SystemRandom()
    rng.shuffle(sweetwords)
    sugarword_index = sweetwords.index(real_password)
    hashed_sweetwords = [(idx, hash_password(sw)) for idx, sw in enumerate(sweetwords)]

    ts = created_at or utc_now_iso()

    with get_auth_conn() as auth:
        cur = auth.execute(
            """
            INSERT INTO users (username, email, model_type, created_at, is_banned)
            VALUES (?, ?, ?, ?, 0)
            """,
            (username, email, normalized_model, ts),
        )
        user_id = int(cur.lastrowid)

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
                username=username,
                ip_address=ip_address,
                event_type="USER_REGISTERED",
                severity="INFO",
                details=f"Account created with 20 shuffled sweetwords ({normalized_model} model)",
                timestamp=ts,
            )
        auth.commit()

    with get_honeychecker_conn() as hc:
        hc.execute(
            """
            INSERT OR REPLACE INTO sugarwords (user_id, sugarword_index)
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


def is_banned_user_or_ip(auth: sqlite3.Connection, username: str, ip_address: str) -> sqlite3.Row | None:
    row = auth.execute(
        """
        SELECT id, username, ip_address, reason, banned_at
        FROM bans
        WHERE active = 1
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
        "SELECT id, username FROM users WHERE LOWER(username) = LOWER(?) AND is_banned = 1",
        (username,),
    ).fetchone()
    return user_row


def get_sugarword_index(user_id: int) -> int | None:
    with get_honeychecker_conn() as hc:
        row = hc.execute(
            "SELECT sugarword_index FROM sugarwords WHERE user_id = ?",
            (user_id,),
        ).fetchone()
        return int(row["sugarword_index"]) if row else None


def seed_demo_data_if_empty(generate_fn: Callable[[str, int, str], list[str]]) -> None:
    """Populate realistic graduation-defense starter data on first run only."""
    with get_auth_conn() as auth:
        count = auth.execute("SELECT COUNT(*) AS c FROM users").fetchone()["c"]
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

    # Seed realistic chronological auth telemetry across the last 7 days
    historical_events = [
        # Day -6
        (138, "sara", "192.168.10.14", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (134, "omar", "192.168.10.22", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (130, "ahmed", "192.168.10.18", "FAILED_LOGIN", "WARNING", "Password did not match any stored sweetword"),
        # Day -5
        (116, "sara", "192.168.10.14", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (112, "ahmed", "192.168.10.18", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (108, "unknown_bot", "45.134.26.91", "FAILED_LOGIN", "WARNING", "Unknown account credential probe"),
        # Day -4
        (94, "omar", "192.168.10.22", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (90, "layla", "192.168.10.31", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (86, "sara", "192.168.10.14", "FAILED_LOGIN", "WARNING", "Typo detected — no sweetword match"),
        (84, "sara", "192.168.10.14", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (80, "omar", "192.168.10.22", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        # Day -3
        (70, "layla", "192.168.10.31", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (65, "sara", "192.168.10.14", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (62, "omar", "91.215.85.142", "FAILED_LOGIN", "WARNING", "External wrong-password attempt"),
        (58, "youssef", "192.168.10.44", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (55, "layla", "192.168.10.31", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        # Day -2
        (46, "sara", "192.168.10.14", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (43, "youssef", "192.168.10.44", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (40, "omar", "192.168.10.22", "FAILED_LOGIN", "WARNING", "No sweetword matched submitted password"),
        (38, "omar", "192.168.10.22", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (34, "layla", "192.168.10.31", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (31, "youssef", "185.220.101.77", "HONEYWORD_BREACH", "CRITICAL", "Honeyword trap triggered from Tor exit node — IP blocked"),
        # Day -1
        (22, "sara", "192.168.10.14", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (20, "layla", "192.168.10.31", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (18, "omar", "192.168.10.22", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (16, "sara", "192.168.10.14", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (14, "ahmed", "185.220.101.42", "FAILED_LOGIN", "WARNING", "Suspicious login probe prior to credential stuffing"),
        (12, "youssef", "192.168.10.44", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        (10, "layla", "192.168.10.31", "LOGIN_SUCCESS", "INFO", "Verified sugarword index via Honeychecker"),
        # Today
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
        for hrs, uname, ip, etype, sev, details in historical_events:
            log_security_event(auth, uname, ip, etype, sev, details, timestamp=ago(hrs))

        # Auto-ban ahmed and external attacker IP from the seeded breach
        auth.execute("UPDATE users SET is_banned = 1 WHERE username = 'ahmed'")
        auth.execute(
            """
            INSERT INTO bans (username, ip_address, reason, banned_at, active)
            VALUES (?, ?, ?, ?, 1)
            """,
            (
                "ahmed",
                "185.220.101.42",
                "Honeyword trap triggered during credential stuffing — Auto-Banned",
                ago(0.7),
            ),
        )
        auth.execute(
            """
            INSERT INTO bans (username, ip_address, reason, banned_at, active)
            VALUES (?, ?, ?, ?, 1)
            """,
            (
                None,
                "185.220.101.77",
                "Honeyword trap triggered from external IP — Auto-Banned",
                ago(31),
            ),
        )
        auth.commit()
