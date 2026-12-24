"""
DecoyAuth — FastAPI Backend Server

Dual-database authentication backend using LSTM-only ONNX honeyword generation
with physically separated Auth DB (`DATABASE_URL`) and Honeychecker DB
(`HONEYCHECKER_DATABASE_URL`), linked solely via `user_id`.
"""

from __future__ import annotations

import json
import logging
import os
import sys
from collections import defaultdict
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

# Locate ml/ directory and add it directly to sys.path
_BACKEND_DIR = Path(__file__).resolve().parent
_CANDIDATE_ML_DIRS = [
    _BACKEND_DIR.parents[1] / "ml",
    _BACKEND_DIR.parents[2] / "ml",
]
ML_DIR: Path | None = None
for _cand in _CANDIDATE_ML_DIRS:
    if (_cand / "generate_honeywords.py").is_file():
        ML_DIR = _cand
        break

if ML_DIR is None:
    raise RuntimeError("Could not locate ml/generate_honeywords.py")

if str(ML_DIR) not in sys.path:
    sys.path.insert(0, str(ML_DIR))

from generate_honeywords import (  # noqa: E402
    ONNX_AVAILABLE,
    TORCH_AVAILABLE,
    generate_honeywords as _ml_generate_honeywords,
)

from database import (  # noqa: E402
    AUTH_BOOL_FALSE,
    AUTH_BOOL_TRUE,
    AUTH_DB_BACKEND,
    AUTH_LIKE_OP,
    HC_DB_BACKEND,
    HONEYWORD_COUNT,
    SWEETWORD_COUNT,
    check_databases_health,
    format_timestamp,
    get_auth_conn,
    get_sugarword_index,
    init_databases,
    log_security_event,
    seed_demo_data_if_empty,
    store_user_with_sweetwords,
    utc_now_iso,
)
from security import (  # noqa: E402
    ADMIN_PASSWORD,
    ADMIN_USERNAME,
    create_token,
    decode_token,
    verify_password,
)

STEALTH_LOGIN_ERROR = "Invalid username or password"
logger = logging.getLogger("decoyauth.demo")


def _resolve_engine_mode() -> str:
    """Default to ONNX Runtime (`lstm_model.onnx`); enable PyTorch only if explicitly requested."""
    forced = os.environ.get("DECOYAUTH_ENGINE", "").strip().lower()
    if forced == "pytorch":
        if TORCH_AVAILABLE and (ML_DIR / "lstm_model.pt").is_file():
            return "pytorch"
        raise RuntimeError(
            "DECOYAUTH_ENGINE=pytorch requested, but torch or ml/lstm_model.pt is unavailable."
        )
    if ONNX_AVAILABLE and (ML_DIR / "lstm_model.onnx").is_file():
        return "onnx"
    raise RuntimeError(
        "ONNX Runtime and ml/lstm_model.onnx are required for live LSTM inference."
    )


ENGINE_MODE = _resolve_engine_mode()


def _lstm_paths() -> tuple[str, str]:
    ext = "pt" if ENGINE_MODE == "pytorch" else "onnx"
    model_path = ML_DIR / f"lstm_model.{ext}"
    vocab_path = ML_DIR / "vocab.json"
    if not model_path.is_file():
        raise FileNotFoundError(f"Trained LSTM model not found: {model_path}")
    if not vocab_path.is_file():
        raise FileNotFoundError(f"Vocabulary file not found: {vocab_path}")
    return str(model_path), str(vocab_path)


def generate_real_honeywords(
    real_password: str, num_passwords: int = HONEYWORD_COUNT
) -> list[str]:
    """Invoke the LSTM model exclusively (Structure-Constrained Decoding + Edit Distance >= 2)."""
    model_path, vocab_path = _lstm_paths()
    return _ml_generate_honeywords(
        real_password=real_password,
        num_passwords=num_passwords,
        model_path=model_path,
        vocab_path=vocab_path,
        backend=ENGINE_MODE,
        min_edit_distance=2,
    )


_APP_INITIALIZED = False


def _ensure_initialized() -> None:
    global _APP_INITIALIZED
    if _APP_INITIALIZED:
        return
    init_databases()
    seed_demo_data_if_empty(generate_real_honeywords)
    _APP_INITIALIZED = True


@asynccontextmanager
async def lifespan(_: FastAPI):
    _ensure_initialized()
    yield


app = FastAPI(
    title="Authentication Service API",
    version="3.0.0",
    lifespan=lifespan,
)


@app.middleware("http")
async def ensure_startup_middleware(request: Request, call_next):
    _ensure_initialized()
    return await call_next(request)


app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://decoyauth.vercel.app",
        "http://localhost:5173",
        "http://localhost:5174",
        "http://localhost:5175",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:5174",
        "http://127.0.0.1:5175",
    ],
    allow_origin_regex=r"^https://.*\.vercel\.app$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Request Schemas
# ---------------------------------------------------------------------------

class RegisterRequest(BaseModel):
    username: str = Field(..., min_length=2, max_length=64)
    password: str = Field(..., min_length=4, max_length=128)


class LoginRequest(BaseModel):
    username: str = Field(..., min_length=1, max_length=64)
    password: str = Field(..., min_length=1, max_length=128)


class AdminLoginRequest(BaseModel):
    username: str
    password: str


class BanUserRequest(BaseModel):
    reason: str = "Manually banned by security administrator"


# ---------------------------------------------------------------------------
# Helpers & Auth Dependencies
# ---------------------------------------------------------------------------

def get_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    if request.client and request.client.host:
        return request.client.host
    return "127.0.0.1"


def get_user_agent(request: Request) -> str:
    return (request.headers.get("user-agent") or "")[:300]


def require_user(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Authentication required")
    payload = decode_token(authorization.removeprefix("Bearer ").strip())
    if not payload or payload.get("role") != "user":
        raise HTTPException(status_code=401, detail="Invalid or expired session")
    return payload


def require_admin(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Admin authentication required")
    payload = decode_token(authorization.removeprefix("Bearer ").strip())
    if not payload or payload.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    return payload


def _serialize_event(row: Any) -> dict[str, Any]:
    return {
        "id": int(row["id"]),
        "user_id": row["user_id"],
        "username": row["username"],
        "event_type": row["event_type"],
        "ip_address": row["ip_address"],
        "user_agent": row["user_agent"] or "",
        "details": row["details"],
        "created_at": format_timestamp(row["created_at"]),
    }


# ---------------------------------------------------------------------------
# Health Check & Public Stealth Auth Routes
# ---------------------------------------------------------------------------

@app.get("/")
@app.get("/api/health")
def health_check() -> dict[str, Any]:
    db_health = check_databases_health()
    all_connected = db_health["auth_db_connected"] and db_health["honeychecker_db_connected"]
    return {
        "status": "ok" if all_connected else "degraded",
        "auth_db": AUTH_DB_BACKEND,
        "honeychecker_db": HC_DB_BACKEND,
        "auth_db_connected": db_health["auth_db_connected"],
        "honeychecker_db_connected": db_health["honeychecker_db_connected"],
        "model": "lstm",
        "mode": ENGINE_MODE,
        "timestamp": utc_now_iso(),
    }


@app.post("/api/register")
def register_user(body: RegisterRequest, request: Request) -> dict[str, Any]:
    username = body.username.strip()
    if len(username) < 2:
        raise HTTPException(status_code=400, detail="Username must be at least 2 characters long")

    ip_address = get_client_ip(request)
    user_agent = get_user_agent(request)

    with get_auth_conn() as auth:
        existing = auth.execute(
            "SELECT id FROM users WHERE LOWER(username) = LOWER(?)",
            (username,),
        ).fetchone()
        if existing:
            raise HTTPException(status_code=409, detail="Username is already taken")

    def _demo_log_honeywords(uname: str, honeywords: list[str], sugarword_index: int) -> None:
        if os.getenv("DEMO_LOG_HONEYWORDS", "false").strip().lower() == "true":
            payload = {
                "event": "DEMO_HONEYWORDS_GENERATED",
                "username": uname,
                "sugarword_index": sugarword_index,
                "honeywords": honeywords,
            }
            line = f"[DECOYAUTH DEMO] {json.dumps(payload, ensure_ascii=False)}"
            logger.info(line)
            print(line, flush=True)

    try:
        user = store_user_with_sweetwords(
            username=username,
            real_password=body.password,
            generate_fn=generate_real_honeywords,
            ip_address=ip_address,
            user_agent=user_agent,
            on_honeywords_generated=_demo_log_honeywords,
        )
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to complete registration. Please try again.",
        )

    # Strict stealth response: standard user payload only
    return {
        "message": "Account created successfully.",
        "user": {
            "id": user["id"],
            "username": user["username"],
            "created_at": user["created_at"],
        },
    }


@app.post("/api/login")
def login_user(body: LoginRequest, request: Request) -> dict[str, Any]:
    username = body.username.strip()
    ip_address = get_client_ip(request)
    user_agent = get_user_agent(request)

    with get_auth_conn() as auth:
        # 1. Look up user in Database 1 (Auth DB)
        user = auth.execute(
            "SELECT id, username, is_banned, created_at FROM users WHERE LOWER(username) = LOWER(?)",
            (username,),
        ).fetchone()

        if user is None:
            log_security_event(
                auth,
                event_type="LOGIN_FAILED",
                username=username,
                user_id=None,
                ip_address=ip_address,
                user_agent=user_agent,
                details="Failed login attempt for unknown username",
            )
            auth.commit()
            raise HTTPException(status_code=401, detail=STEALTH_LOGIN_ERROR)

        # 2. If account is banned, log the attempt and return generic stealth error
        if bool(user["is_banned"]):
            log_security_event(
                auth,
                event_type="LOGIN_FAILED",
                username=user["username"],
                user_id=user["id"],
                ip_address=ip_address,
                user_agent=user_agent,
                details="Blocked login attempt for banned account",
            )
            auth.commit()
            raise HTTPException(status_code=401, detail=STEALTH_LOGIN_ERROR)

        # 3. Verify submitted password against all 10 stored hashes (indices 0..9) in Database 1
        rows = auth.execute(
            "SELECT sweetword_index, password_hash FROM sweetwords WHERE user_id = ? ORDER BY sweetword_index ASC",
            (user["id"],),
        ).fetchall()

        matched_index: int | None = None
        for row in rows:
            if verify_password(body.password, row["password_hash"]):
                matched_index = int(row["sweetword_index"])
                break

        # 4. No hash matched -> ordinary LOGIN_FAILED
        if matched_index is None:
            log_security_event(
                auth,
                event_type="LOGIN_FAILED",
                username=user["username"],
                user_id=user["id"],
                ip_address=ip_address,
                user_agent=user_agent,
                details="Invalid password — no stored hash matched",
            )
            auth.commit()
            raise HTTPException(status_code=401, detail=STEALTH_LOGIN_ERROR)

        # 5. Query isolated Database 2 (Honeychecker DB) solely by user_id
        try:
            sugarword_index = get_sugarword_index(str(user["id"]))
        except Exception:
            raise HTTPException(
                status_code=503,
                detail="Authentication service temporarily unavailable. Please try again.",
            )

        if sugarword_index is None:
            log_security_event(
                auth,
                event_type="LOGIN_FAILED",
                username=user["username"],
                user_id=user["id"],
                ip_address=ip_address,
                user_agent=user_agent,
                details="Verification record unavailable for account",
            )
            auth.commit()
            raise HTTPException(status_code=401, detail=STEALTH_LOGIN_ERROR)

        # 6A. Match (Real Password) -> allow standard login
        if matched_index == sugarword_index:
            log_security_event(
                auth,
                event_type="LOGIN_SUCCESS",
                username=user["username"],
                user_id=user["id"],
                ip_address=ip_address,
                user_agent=user_agent,
                details="Authenticated successfully",
            )
            auth.commit()
            token = create_token(
                subject=user["username"],
                role="user",
                extra={"user_id": user["id"]},
            )
            return {
                "token": token,
                "user": {
                    "id": user["id"],
                    "username": user["username"],
                    "created_at": format_timestamp(user["created_at"]),
                },
            }

        # 6B. Mismatch (Honeyword — Confirmed Breach) -> auto-ban + critical log + stealth error
        breach_ts = utc_now_iso()
        breach_details = (
            f'Honeyword breach detected for user "{user["username"]}" '
            f"(matched index #{matched_index}) — Account automatically banned"
        )
        auth.execute(
            f"UPDATE users SET is_banned = {AUTH_BOOL_TRUE} WHERE id = ?",
            (user["id"],),
        )
        log_security_event(
            auth,
            event_type="BREACH_DETECTED",
            username=user["username"],
            user_id=user["id"],
            ip_address=ip_address,
            user_agent=user_agent,
            details=breach_details,
            created_at=breach_ts,
        )
        auth.commit()
        raise HTTPException(status_code=401, detail=STEALTH_LOGIN_ERROR)


@app.get("/api/me")
def get_current_user(session: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    with get_auth_conn() as auth:
        user = auth.execute(
            "SELECT id, username, is_banned, created_at FROM users WHERE id = ?",
            (session["user_id"],),
        ).fetchone()
        if not user or bool(user["is_banned"]):
            raise HTTPException(status_code=401, detail="Session no longer active")
        return {
            "user": {
                "id": user["id"],
                "username": user["username"],
                "created_at": format_timestamp(user["created_at"]),
            }
        }


# ---------------------------------------------------------------------------
# Admin Routes (Protected — Separate from User Auth)
# ---------------------------------------------------------------------------

@app.post("/api/admin/login")
def admin_login(body: AdminLoginRequest) -> dict[str, Any]:
    if body.username.strip() != ADMIN_USERNAME or body.password != ADMIN_PASSWORD:
        raise HTTPException(status_code=401, detail="Invalid administrator credentials")
    token = create_token(subject=ADMIN_USERNAME, role="admin")
    return {
        "token": token,
        "admin": {"username": ADMIN_USERNAME, "role": "Security Administrator"},
    }


@app.get("/api/admin/overview")
def admin_overview(_: dict[str, Any] = Depends(require_admin)) -> dict[str, Any]:
    now = datetime.now(timezone.utc)

    with get_auth_conn() as auth:
        total_users = int(auth.execute("SELECT COUNT(*) AS c FROM users").fetchone()["c"])
        banned_accounts = int(
            auth.execute(
                f"SELECT COUNT(*) AS c FROM users WHERE is_banned = {AUTH_BOOL_TRUE}"
            ).fetchone()["c"]
        )
        total_registrations = int(
            auth.execute(
                "SELECT COUNT(*) AS c FROM security_events WHERE event_type = 'REGISTER'"
            ).fetchone()["c"]
        )
        successful_logins = int(
            auth.execute(
                "SELECT COUNT(*) AS c FROM security_events WHERE event_type = 'LOGIN_SUCCESS'"
            ).fetchone()["c"]
        )
        failed_logins = int(
            auth.execute(
                "SELECT COUNT(*) AS c FROM security_events WHERE event_type = 'LOGIN_FAILED'"
            ).fetchone()["c"]
        )
        detected_breaches = int(
            auth.execute(
                "SELECT COUNT(*) AS c FROM security_events WHERE event_type = 'BREACH_DETECTED'"
            ).fetchone()["c"]
        )

        # Build 7-day activity series (Registrations, Logins, Failed, Breaches)
        day_buckets: list[tuple[str, str]] = []
        for offset in range(6, -1, -1):
            day = now - timedelta(days=offset)
            key = day.strftime("%Y-%m-%d")
            label = "Today" if offset == 0 else day.strftime("%b %d")
            day_buckets.append((key, label))

        bucket_stats: dict[str, dict[str, int]] = defaultdict(
            lambda: {"registrations": 0, "logins": 0, "failed": 0, "breaches": 0}
        )

        events_rows = auth.execute(
            """
            SELECT created_at, event_type FROM security_events
            WHERE event_type IN ('REGISTER', 'LOGIN_SUCCESS', 'LOGIN_FAILED', 'BREACH_DETECTED')
            """
        ).fetchall()

        for row in events_rows:
            day_key = format_timestamp(row["created_at"])[:10]
            et = row["event_type"]
            if et == "REGISTER":
                bucket_stats[day_key]["registrations"] += 1
            elif et == "LOGIN_SUCCESS":
                bucket_stats[day_key]["logins"] += 1
            elif et == "LOGIN_FAILED":
                bucket_stats[day_key]["failed"] += 1
            elif et == "BREACH_DETECTED":
                bucket_stats[day_key]["breaches"] += 1

        analytics = [
            {
                "date": key,
                "label": label,
                "registrations": bucket_stats[key]["registrations"],
                "logins": bucket_stats[key]["logins"],
                "failed": bucket_stats[key]["failed"],
                "breaches": bucket_stats[key]["breaches"],
                "total": (
                    bucket_stats[key]["registrations"]
                    + bucket_stats[key]["logins"]
                    + bucket_stats[key]["failed"]
                    + bucket_stats[key]["breaches"]
                ),
            }
            for key, label in day_buckets
        ]

        # Real-time breach alerts feed with account ban state
        breach_rows = auth.execute(
            f"""
            SELECT
                e.id,
                e.user_id,
                e.username,
                e.event_type,
                e.ip_address,
                e.user_agent,
                e.details,
                e.created_at,
                COALESCE(u.is_banned, {AUTH_BOOL_FALSE}) AS account_is_banned
            FROM security_events e
            LEFT JOIN users u ON u.id = e.user_id
            WHERE e.event_type = 'BREACH_DETECTED'
            ORDER BY e.id DESC
            LIMIT 50
            """
        ).fetchall()

        breach_alerts = [
            {
                **_serialize_event(r),
                "auto_banned": True,
                "account_is_banned": bool(r["account_is_banned"]),
            }
            for r in breach_rows
        ]

    return {
        "kpis": {
            "total_users": total_users,
            "total_registrations": total_registrations,
            "successful_logins": successful_logins,
            "failed_logins": failed_logins,
            "detected_breaches": detected_breaches,
            "banned_accounts": banned_accounts,
        },
        "system": {
            "auth_db": AUTH_DB_BACKEND,
            "honeychecker_db": HC_DB_BACKEND,
            "model": "lstm",
            "mode": ENGINE_MODE,
        },
        "analytics": analytics,
        "breach_alerts": breach_alerts,
    }


@app.get("/api/admin/events")
def admin_events(
    event_type: str = Query(default="All"),
    search: str = Query(default=""),
    limit: int = Query(default=200, ge=1, le=500),
    _: dict[str, Any] = Depends(require_admin),
) -> dict[str, Any]:
    clauses: list[str] = []
    params: list[Any] = []

    if event_type and event_type != "All":
        types = [et.strip() for et in event_type.split(",") if et.strip()]
        if len(types) == 1:
            clauses.append("event_type = ?")
            params.append(types[0])
        elif len(types) > 1:
            placeholders = ", ".join("?" for _ in types)
            clauses.append(f"event_type IN ({placeholders})")
            params.extend(types)

    if search.strip():
        q = f"%{search.strip()}%"
        clauses.append(
            f"(username {AUTH_LIKE_OP} ? OR ip_address {AUTH_LIKE_OP} ? OR event_type {AUTH_LIKE_OP} ? OR details {AUTH_LIKE_OP} ?)"
        )
        params.extend([q, q, q, q])

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""

    with get_auth_conn() as auth:
        rows = auth.execute(
            f"""
            SELECT id, user_id, username, event_type, ip_address, user_agent, details, created_at
            FROM security_events
            {where_sql}
            ORDER BY id DESC
            LIMIT ?
            """,
            [*params, limit],
        ).fetchall()

    return {"events": [_serialize_event(r) for r in rows]}


@app.get("/api/admin/users")
def admin_users(_: dict[str, Any] = Depends(require_admin)) -> dict[str, Any]:
    with get_auth_conn() as auth:
        rows = auth.execute(
            """
            SELECT
                u.id,
                u.username,
                u.is_banned,
                u.created_at,
                (SELECT COUNT(*) FROM sweetwords s WHERE s.user_id = u.id) AS sweetword_count,
                (SELECT COUNT(*) FROM security_events e WHERE e.user_id = u.id AND e.event_type = 'BREACH_DETECTED') AS breach_count
            FROM users u
            ORDER BY u.created_at DESC
            """
        ).fetchall()

    return {
        "users": [
            {
                "id": r["id"],
                "username": r["username"],
                "is_banned": bool(r["is_banned"]),
                "created_at": format_timestamp(r["created_at"]),
                "sweetword_count": int(r["sweetword_count"]),
                "protection_initialized": int(r["sweetword_count"]) == SWEETWORD_COUNT,
                "breach_count": int(r["breach_count"]),
            }
            for r in rows
        ]
    }


@app.post("/api/admin/users/{user_id}/ban")
def admin_ban_user(
    user_id: str,
    body: BanUserRequest,
    request: Request,
    _: dict[str, Any] = Depends(require_admin),
) -> dict[str, Any]:
    with get_auth_conn() as auth:
        user = auth.execute(
            "SELECT id, username, is_banned FROM users WHERE id = ?",
            (user_id,),
        ).fetchone()
        if not user:
            raise HTTPException(status_code=404, detail="User not found")

        auth.execute(
            f"UPDATE users SET is_banned = {AUTH_BOOL_TRUE} WHERE id = ?",
            (user_id,),
        )
        log_security_event(
            auth,
            event_type="ACCOUNT_BANNED",
            username=user["username"],
            user_id=user["id"],
            ip_address=get_client_ip(request),
            user_agent=get_user_agent(request),
            details=body.reason,
        )
        auth.commit()

    return {"message": f'User "{user["username"]}" has been banned.'}


@app.post("/api/admin/users/{user_id}/unban")
def admin_unban_user(
    user_id: str,
    request: Request,
    _: dict[str, Any] = Depends(require_admin),
) -> dict[str, Any]:
    with get_auth_conn() as auth:
        user = auth.execute(
            "SELECT id, username FROM users WHERE id = ?",
            (user_id,),
        ).fetchone()
        if not user:
            raise HTTPException(status_code=404, detail="User not found")

        auth.execute(
            f"UPDATE users SET is_banned = {AUTH_BOOL_FALSE} WHERE id = ?",
            (user_id,),
        )
        log_security_event(
            auth,
            event_type="ACCOUNT_UNBANNED",
            username=user["username"],
            user_id=user["id"],
            ip_address=get_client_ip(request),
            user_agent=get_user_agent(request),
            details="Account unbanned by security administrator",
        )
        auth.commit()

    return {"message": f'User "{user["username"]}" has been unbanned.'}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)
