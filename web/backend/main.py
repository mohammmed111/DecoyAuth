"""
DecoyAuth — FastAPI Backend Server

Intelligent Authentication System Using Honey Passwords.
Wired directly to the real trained PyTorch LSTM/RNN models in ml/generate_honeywords.py
and real evaluation metrics from ml/training_history.json.
"""

from __future__ import annotations

import json
import os
import secrets
import sys
import time
from collections import defaultdict
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Literal

try:
    import torch
except ImportError:
    torch = None  # type: ignore[assignment]

from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

# Locate ml/ directory and add it directly to sys.path
_BACKEND_DIR = Path(__file__).resolve().parent
_CANDIDATE_ML_DIRS = [
    _BACKEND_DIR.parents[1] / "ml",  # d:\test\decoyDecoyAuth\ml
    _BACKEND_DIR.parents[2] / "ml",  # d:\test\ml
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
    BOOL_FALSE,
    BOOL_TRUE,
    DB_BACKEND,
    LIKE_OP,
    T_BANS,
    T_EVENTS,
    T_SWEETWORDS,
    T_USERS,
    get_auth_conn,
    get_sugarword_index,
    init_databases,
    is_banned_user_or_ip,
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


def _resolve_engine_mode() -> str:
    forced = os.environ.get("DECOYAUTH_ENGINE", "").strip().lower()
    if forced in ("onnx", "pytorch"):
        return forced
    if TORCH_AVAILABLE and (ML_DIR / "lstm_model.pt").is_file():
        return "pytorch"
    if ONNX_AVAILABLE and (ML_DIR / "lstm_model.onnx").is_file():
        return "onnx"
    raise RuntimeError(
        "No supported ML inference backend available (install torch with *.pt or onnxruntime with *.onnx)."
    )


ENGINE_MODE = _resolve_engine_mode()


def _ml_paths(model_type: str) -> tuple[str, str, str]:
    mt = "rnn" if (model_type or "").strip().lower() == "rnn" else "lstm"
    ext = "onnx" if ENGINE_MODE == "onnx" else "pt"
    model_path = ML_DIR / f"{mt}_model.{ext}"
    vocab_path = ML_DIR / "vocab.json"
    if not model_path.is_file():
        raise FileNotFoundError(f"Trained model not found: {model_path}")
    if not vocab_path.is_file():
        raise FileNotFoundError(f"Vocabulary file not found: {vocab_path}")
    return mt, str(model_path), str(vocab_path)


def generate_real_honeywords(
    real_password: str,
    num_passwords: int = 19,
    model_type: str = "lstm",
) -> list[str]:
    """Invoke the real LSTM/RNN generator via PyTorch (local) or ONNX Runtime (cloud)."""
    mt, model_path, vocab_path = _ml_paths(model_type)
    return _ml_generate_honeywords(
        real_password=real_password,
        num_passwords=num_passwords,
        model_type=mt,
        model_path=model_path,
        vocab_path=vocab_path,
        backend=ENGINE_MODE,
    )


def load_training_metrics() -> dict[str, Any]:
    """Read real test metrics directly from ml/training_history.json."""
    history_path = ML_DIR / "training_history.json"
    if not history_path.is_file():
        raise FileNotFoundError(f"Training history file not found: {history_path}")

    with open(history_path, "r", encoding="utf-8") as f:
        raw = json.load(f)

    def extract(key: str) -> dict[str, Any]:
        entry = raw[key]
        test = entry["test"]
        return {
            "test_acc": round(float(test["acc"]) * 100.0, 2),
            "test_loss": round(float(test["loss"]), 4),
            "perplexity": round(float(test["perplexity"]), 2),
            "best_epoch": int(entry.get("best_epoch", len(entry.get("val_loss", [])))),
        }

    ext = "onnx" if ENGINE_MODE == "onnx" else "pt"
    device = (
        "cuda"
        if (ENGINE_MODE == "pytorch" and torch is not None and torch.cuda.is_available())
        else "cpu"
    )
    return {
        "mode": ENGINE_MODE,
        "device": device,
        "lstm": extract("lstm"),
        "rnn": extract("rnn"),
        "models_present": {
            "lstm": (ML_DIR / f"lstm_model.{ext}").is_file(),
            "rnn": (ML_DIR / f"rnn_model.{ext}").is_file(),
            "vocab": (ML_DIR / "vocab.json").is_file(),
            "history": history_path.is_file(),
        },
    }


_TRAINING_METRICS = load_training_metrics()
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
    title="DecoyAuth API",
    description="Intelligent Authentication System Using Honey Passwords (PyTorch LSTM/RNN)",
    version="2.0.0",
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
    email: str = Field(..., min_length=4, max_length=120)
    password: str = Field(..., min_length=4, max_length=128)
    model_type: Literal["LSTM", "RNN", "lstm", "rnn"] = "LSTM"


class LoginRequest(BaseModel):
    username: str = Field(..., min_length=1, max_length=64)
    password: str = Field(..., min_length=1, max_length=128)


class AdminLoginRequest(BaseModel):
    username: str
    password: str


class BanUserRequest(BaseModel):
    reason: str = "Manually banned by security administrator"
    ip_address: str | None = None


class SimulateGenerateRequest(BaseModel):
    password: str = Field(..., min_length=3, max_length=128)
    model_type: Literal["LSTM", "RNN", "lstm", "rnn"] = "LSTM"


class SimulateBreachRequest(BaseModel):
    username: str = Field(..., min_length=1, max_length=64)
    ip_address: str = Field(default="185.220.101.99", min_length=3, max_length=64)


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


# ---------------------------------------------------------------------------
# Public / User Auth Routes
# ---------------------------------------------------------------------------

@app.get("/")
@app.get("/api/health")
def health_check() -> dict[str, Any]:
    return {
        "status": "ok",
        "service": "DecoyAuth API",
        "database": DB_BACKEND,
        "ml": _TRAINING_METRICS,
        "timestamp": utc_now_iso(),
    }


@app.post("/api/register")
def register_user(body: RegisterRequest, request: Request) -> dict[str, Any]:
    username = body.username.strip()
    email = body.email.strip()
    ip_address = get_client_ip(request)

    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(status_code=400, detail="Please enter a valid email address")

    with get_auth_conn() as auth:
        existing = auth.execute(
            f"SELECT id FROM {T_USERS} WHERE LOWER(username) = LOWER(?)",
            (username,),
        ).fetchone()
        if existing:
            raise HTTPException(status_code=409, detail="Username is already taken")

    user = store_user_with_sweetwords(
        username=username,
        email=email,
        real_password=body.password,
        model_type=body.model_type.upper(),
        generate_fn=generate_real_honeywords,
        ip_address=ip_address,
    )
    return {
        "message": "Account registered and protected with 20 sweetwords.",
        "user": user,
    }


@app.post("/api/login")
def login_user(body: LoginRequest, request: Request) -> dict[str, Any]:
    username = body.username.strip()
    ip_address = get_client_ip(request)

    with get_auth_conn() as auth:
        # 1. Check if user or IP is already banned
        ban = is_banned_user_or_ip(auth, username, ip_address)
        if ban is not None:
            log_security_event(
                auth,
                username=username,
                ip_address=ip_address,
                event_type="BLOCKED_ACCESS",
                severity="WARNING",
                details=f"Blocked login attempt from banned account/IP ({ip_address})",
            )
            auth.commit()
            raise HTTPException(
                status_code=403,
                detail="Access blocked. This account or IP address has been suspended.",
            )

        # 2. Fetch user
        user = auth.execute(
            f"SELECT id, username, email, model_type, created_at, is_banned FROM {T_USERS} WHERE LOWER(username) = LOWER(?)",
            (username,),
        ).fetchone()

        if user is None:
            log_security_event(
                auth,
                username=username,
                ip_address=ip_address,
                event_type="FAILED_LOGIN",
                severity="WARNING",
                details="Failed login attempt for non-existent username",
            )
            auth.commit()
            raise HTTPException(status_code=401, detail="Invalid credentials")

        # 3. Verify against all 20 hashed sweetwords in auth store
        rows = auth.execute(
            f"SELECT sweetword_index, password_hash FROM {T_SWEETWORDS} WHERE user_id = ? ORDER BY sweetword_index ASC",
            (user["id"],),
        ).fetchall()

        matched_index: int | None = None
        for row in rows:
            if verify_password(body.password, row["password_hash"]):
                matched_index = int(row["sweetword_index"])
                break

        # 4. No sweetword matched -> ordinary FAILED_LOGIN (no honeyword breach)
        if matched_index is None:
            log_security_event(
                auth,
                username=user["username"],
                ip_address=ip_address,
                event_type="FAILED_LOGIN",
                severity="WARNING",
                details="Password did not match any stored sweetword",
            )
            auth.commit()
            raise HTTPException(status_code=401, detail="Invalid credentials")

        # 5. Query isolated honeychecker store to compare matched_index vs sugarword_index
        sugarword_index = get_sugarword_index(int(user["id"]))

        if sugarword_index is not None and matched_index == sugarword_index:
            log_security_event(
                auth,
                username=user["username"],
                ip_address=ip_address,
                event_type="LOGIN_SUCCESS",
                severity="INFO",
                details="Sugarword verified by Honeychecker — session granted",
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
                    "email": user["email"],
                    "model_type": user["model_type"],
                    "created_at": user["created_at"],
                },
            }

        # 6. HONEYWORD MATCH -> CRITICAL BREACH -> silent log + auto-ban + generic error
        breach_msg = (
            f'Breach detected: user "{user["username"]}" triggered a honeyword '
            f"(index #{matched_index}) — Auto-Banned"
        )
        log_security_event(
            auth,
            username=user["username"],
            ip_address=ip_address,
            event_type="HONEYWORD_BREACH",
            severity="CRITICAL",
            details=breach_msg,
        )
        auth.execute(f"UPDATE {T_USERS} SET is_banned = {BOOL_TRUE} WHERE id = ?", (user["id"],))
        auth.execute(
            f"""
            INSERT INTO {T_BANS} (username, ip_address, reason, banned_at, active)
            VALUES (?, ?, ?, ?, {BOOL_TRUE})
            """,
            (
                user["username"],
                ip_address,
                f"Honeyword trap triggered (index #{matched_index}) — Auto-Banned",
                utc_now_iso(),
            ),
        )
        auth.commit()

        raise HTTPException(status_code=401, detail="Invalid credentials")


@app.get("/api/me")
def get_current_user(session: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    with get_auth_conn() as auth:
        user = auth.execute(
            f"SELECT id, username, email, model_type, created_at, is_banned FROM {T_USERS} WHERE id = ?",
            (session["user_id"],),
        ).fetchone()
        if not user or bool(user["is_banned"]):
            raise HTTPException(status_code=401, detail="Session no longer active")
        sw_count = int(
            auth.execute(
                f"SELECT COUNT(*) AS c FROM {T_SWEETWORDS} WHERE user_id = ?",
                (user["id"],),
            ).fetchone()["c"]
        )
        return {
            "user": {
                "id": user["id"],
                "username": user["username"],
                "email": user["email"],
                "model_type": user["model_type"],
                "created_at": user["created_at"],
                "sweetword_count": sw_count,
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
    metrics = load_training_metrics()
    now = datetime.now(timezone.utc)

    with get_auth_conn() as auth:
        registered_users = int(auth.execute(f"SELECT COUNT(*) AS c FROM {T_USERS}").fetchone()["c"])
        banned_users = int(
            auth.execute(
                f"SELECT COUNT(*) AS c FROM {T_USERS} WHERE is_banned = {BOOL_TRUE}"
            ).fetchone()["c"]
        )
        active_bans = int(
            auth.execute(
                f"SELECT COUNT(*) AS c FROM {T_BANS} WHERE active = {BOOL_TRUE}"
            ).fetchone()["c"]
        )
        breach_attempts = int(
            auth.execute(
                f"SELECT COUNT(*) AS c FROM {T_EVENTS} WHERE event_type = 'HONEYWORD_BREACH'"
            ).fetchone()["c"]
        )
        total_attempts = int(
            auth.execute(
                f"""
                SELECT COUNT(*) AS c FROM {T_EVENTS}
                WHERE event_type IN ('LOGIN_SUCCESS', 'FAILED_LOGIN', 'HONEYWORD_BREACH', 'BLOCKED_ACCESS')
                """
            ).fetchone()["c"]
        )

        day_buckets: list[tuple[str, str]] = []
        for offset in range(6, -1, -1):
            day = now - timedelta(days=offset)
            key = day.strftime("%Y-%m-%d")
            label = "Today" if offset == 0 else day.strftime("%b %d")
            day_buckets.append((key, label))

        bucket_stats: dict[str, dict[str, int]] = defaultdict(
            lambda: {"attempts": 0, "breaches": 0, "logins": 0, "failed": 0}
        )

        logs = auth.execute(
            f"""
            SELECT timestamp, event_type FROM {T_EVENTS}
            WHERE event_type IN ('LOGIN_SUCCESS', 'FAILED_LOGIN', 'HONEYWORD_BREACH', 'BLOCKED_ACCESS')
            """
        ).fetchall()

        for row in logs:
            day_key = str(row["timestamp"])[:10]
            et = row["event_type"]
            bucket_stats[day_key]["attempts"] += 1
            if et == "HONEYWORD_BREACH":
                bucket_stats[day_key]["breaches"] += 1
            elif et == "LOGIN_SUCCESS":
                bucket_stats[day_key]["logins"] += 1
            else:
                bucket_stats[day_key]["failed"] += 1

        analytics = [
            {
                "date": key,
                "label": label,
                "attempts": bucket_stats[key]["attempts"],
                "breaches": bucket_stats[key]["breaches"],
                "logins": bucket_stats[key]["logins"],
                "failed": bucket_stats[key]["failed"],
            }
            for key, label in day_buckets
        ]

        recent = analytics[-1]["attempts"] + analytics[-2]["attempts"]
        prior = max(1, analytics[-3]["attempts"] + analytics[-4]["attempts"])
        attempts_change_pct = round(((recent - prior) / prior) * 100)

        latest_breach = auth.execute(
            f"""
            SELECT id, timestamp, username, ip_address, event_type, severity, details
            FROM {T_EVENTS}
            WHERE event_type = 'HONEYWORD_BREACH'
            ORDER BY id DESC
            LIMIT 1
            """
        ).fetchone()

        if not latest_breach:
            latest_breach = auth.execute(
                f"""
                SELECT id, timestamp, username, ip_address, event_type, severity, details
                FROM {T_EVENTS}
                ORDER BY id DESC
                LIMIT 1
                """
            ).fetchone()

        recent_alerts = auth.execute(
            f"""
            SELECT id, timestamp, username, ip_address, event_type, severity, details
            FROM {T_EVENTS}
            WHERE severity IN ('CRITICAL', 'WARNING')
            ORDER BY id DESC
            LIMIT 5
            """
        ).fetchall()

    return {
        "kpis": {
            "total_attempts": total_attempts,
            "attempts_change_pct": attempts_change_pct,
            "registered_users": registered_users,
            "breach_attempts": breach_attempts,
            "banned_accounts": max(banned_users, active_bans),
            "active_bans": active_bans,
            "lstm_test_accuracy": metrics["lstm"]["test_acc"],
            "ml_mode": ENGINE_MODE,
            "device": metrics["device"],
        },
        "model_metrics": {
            "lstm": metrics["lstm"],
            "rnn": metrics["rnn"],
            "device": metrics["device"],
        },
        "analytics": analytics,
        "latest_alert": dict(latest_breach) if latest_breach else None,
        "recent_alerts": [dict(r) for r in recent_alerts],
    }


@app.get("/api/admin/events")
def admin_events(
    event_type: str = Query(default="All"),
    search: str = Query(default=""),
    limit: int = Query(default=100, ge=1, le=500),
    _: dict[str, Any] = Depends(require_admin),
) -> dict[str, Any]:
    clauses: list[str] = []
    params: list[Any] = []

    if event_type and event_type != "All":
        clauses.append("event_type = ?")
        params.append(event_type)

    if search.strip():
        q = f"%{search.strip()}%"
        clauses.append(
            f"(username {LIKE_OP} ? OR ip_address {LIKE_OP} ? OR event_type {LIKE_OP} ? OR details {LIKE_OP} ?)"
        )
        params.extend([q, q, q, q])

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""

    with get_auth_conn() as auth:
        rows = auth.execute(
            f"""
            SELECT id, timestamp, username, ip_address, event_type, severity, details
            FROM {T_EVENTS}
            {where_sql}
            ORDER BY id DESC
            LIMIT ?
            """,
            [*params, limit],
        ).fetchall()

    return {"events": [dict(r) for r in rows]}


@app.get("/api/admin/users")
def admin_users(_: dict[str, Any] = Depends(require_admin)) -> dict[str, Any]:
    with get_auth_conn() as auth:
        rows = auth.execute(
            f"""
            SELECT
                u.id,
                u.username,
                u.email,
                u.model_type,
                u.created_at,
                u.is_banned,
                (SELECT COUNT(*) FROM {T_SWEETWORDS} s WHERE s.user_id = u.id) AS sweetword_count
            FROM {T_USERS} u
            ORDER BY u.id DESC
            """
        ).fetchall()

    return {
        "users": [
            {
                **dict(r),
                "is_banned": bool(r["is_banned"]),
            }
            for r in rows
        ]
    }


@app.post("/api/admin/users/{user_id}/ban")
def admin_ban_user(
    user_id: int,
    body: BanUserRequest,
    request: Request,
    _: dict[str, Any] = Depends(require_admin),
) -> dict[str, Any]:
    with get_auth_conn() as auth:
        user = auth.execute(
            f"SELECT id, username, is_banned FROM {T_USERS} WHERE id = ?",
            (user_id,),
        ).fetchone()
        if not user:
            raise HTTPException(status_code=404, detail="User not found")

        auth.execute(f"UPDATE {T_USERS} SET is_banned = {BOOL_TRUE} WHERE id = ?", (user_id,))
        auth.execute(
            f"""
            INSERT INTO {T_BANS} (username, ip_address, reason, banned_at, active)
            VALUES (?, ?, ?, ?, {BOOL_TRUE})
            """,
            (user["username"], body.ip_address, body.reason, utc_now_iso()),
        )
        log_security_event(
            auth,
            username=user["username"],
            ip_address=body.ip_address or get_client_ip(request),
            event_type="USER_BANNED",
            severity="WARNING",
            details=body.reason,
        )
        auth.commit()

    return {"message": f'User "{user["username"]}" has been banned.'}


@app.post("/api/admin/users/{user_id}/unban")
def admin_unban_user(
    user_id: int,
    request: Request,
    _: dict[str, Any] = Depends(require_admin),
) -> dict[str, Any]:
    with get_auth_conn() as auth:
        user = auth.execute(
            f"SELECT id, username FROM {T_USERS} WHERE id = ?",
            (user_id,),
        ).fetchone()
        if not user:
            raise HTTPException(status_code=404, detail="User not found")

        auth.execute(f"UPDATE {T_USERS} SET is_banned = {BOOL_FALSE} WHERE id = ?", (user_id,))
        auth.execute(
            f"UPDATE {T_BANS} SET active = {BOOL_FALSE} WHERE LOWER(username) = LOWER(?) AND active = {BOOL_TRUE}",
            (user["username"],),
        )
        log_security_event(
            auth,
            username=user["username"],
            ip_address=get_client_ip(request),
            event_type="USER_UNBANNED",
            severity="INFO",
            details="Account unbanned by security administrator",
        )
        auth.commit()

    return {"message": f'User "{user["username"]}" has been unbanned.'}


@app.get("/api/admin/bans")
def admin_bans(_: dict[str, Any] = Depends(require_admin)) -> dict[str, Any]:
    with get_auth_conn() as auth:
        rows = auth.execute(
            f"""
            SELECT id, username, ip_address, reason, banned_at, active
            FROM {T_BANS}
            WHERE active = {BOOL_TRUE}
            ORDER BY id DESC
            """
        ).fetchall()

    return {
        "bans": [
            {
                **dict(r),
                "active": bool(r["active"]),
            }
            for r in rows
        ]
    }


@app.post("/api/admin/bans/{ban_id}/unban")
def admin_unban_entry(
    ban_id: int,
    request: Request,
    _: dict[str, Any] = Depends(require_admin),
) -> dict[str, Any]:
    with get_auth_conn() as auth:
        ban = auth.execute(
            f"SELECT id, username, ip_address FROM {T_BANS} WHERE id = ?",
            (ban_id,),
        ).fetchone()
        if not ban:
            raise HTTPException(status_code=404, detail="Ban record not found")

        auth.execute(f"UPDATE {T_BANS} SET active = {BOOL_FALSE} WHERE id = ?", (ban_id,))

        if ban["username"]:
            remaining = int(
                auth.execute(
                    f"SELECT COUNT(*) AS c FROM {T_BANS} WHERE LOWER(username) = LOWER(?) AND active = {BOOL_TRUE}",
                    (ban["username"],),
                ).fetchone()["c"]
            )
            if remaining == 0:
                auth.execute(
                    f"UPDATE {T_USERS} SET is_banned = {BOOL_FALSE} WHERE LOWER(username) = LOWER(?)",
                    (ban["username"],),
                )

        log_security_event(
            auth,
            username=ban["username"] or "IP-Block",
            ip_address=ban["ip_address"] or get_client_ip(request),
            event_type="USER_UNBANNED",
            severity="INFO",
            details=f"Ban #{ban_id} lifted by security administrator",
        )
        auth.commit()

    return {"message": "Ban record lifted."}


@app.post("/api/admin/simulate/generate")
def admin_simulate_generate(
    body: SimulateGenerateRequest,
    _: dict[str, Any] = Depends(require_admin),
) -> dict[str, Any]:
    model_type = "RNN" if body.model_type.upper() == "RNN" else "LSTM"
    t0 = time.perf_counter()
    honeywords = generate_real_honeywords(body.password, 19, model_type.lower())
    elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)

    sweetwords = [body.password, *honeywords[:19]]
    secrets.SystemRandom().shuffle(sweetwords)
    sugarword_index = sweetwords.index(body.password)

    return {
        "model_type": model_type,
        "engine_mode": ENGINE_MODE,
        "device": _TRAINING_METRICS["device"],
        "latency_ms": elapsed_ms,
        "sugarword_index": sugarword_index,
        "sweetwords": [
            {
                "index": idx,
                "value": sw,
                "is_sugarword": idx == sugarword_index,
            }
            for idx, sw in enumerate(sweetwords)
        ],
    }


@app.post("/api/admin/simulate/breach")
def admin_simulate_breach(
    body: SimulateBreachRequest,
    _: dict[str, Any] = Depends(require_admin),
) -> dict[str, Any]:
    username = body.username.strip()
    attacker_ip = body.ip_address.strip() or "185.220.101.99"

    with get_auth_conn() as auth:
        user = auth.execute(
            f"SELECT id, username, model_type FROM {T_USERS} WHERE LOWER(username) = LOWER(?)",
            (username,),
        ).fetchone()
        if not user:
            raise HTTPException(status_code=404, detail=f'User "{username}" not found')

        sugarword_index = get_sugarword_index(int(user["id"]))
        if sugarword_index is None:
            raise HTTPException(status_code=500, detail="Honeychecker record missing for user")

        decoy_indices = [i for i in range(20) if i != sugarword_index]
        matched_index = secrets.choice(decoy_indices)

        breach_msg = (
            f'Breach detected: user "{user["username"]}" triggered a honeyword '
            f"(index #{matched_index}) — Auto-Banned"
        )
        log_security_event(
            auth,
            username=user["username"],
            ip_address=attacker_ip,
            event_type="HONEYWORD_BREACH",
            severity="CRITICAL",
            details=breach_msg,
        )
        auth.execute(f"UPDATE {T_USERS} SET is_banned = {BOOL_TRUE} WHERE id = ?", (user["id"],))
        auth.execute(
            f"""
            INSERT INTO {T_BANS} (username, ip_address, reason, banned_at, active)
            VALUES (?, ?, ?, ?, {BOOL_TRUE})
            """,
            (
                user["username"],
                attacker_ip,
                f"Simulated honeyword breach (index #{matched_index}) — Auto-Banned",
                utc_now_iso(),
            ),
        )
        auth.commit()

    return {
        "status": "CRITICAL_BREACH_DETECTED",
        "username": user["username"],
        "ip_address": attacker_ip,
        "matched_index": matched_index,
        "sugarword_index": sugarword_index,
        "attacker_response": "Invalid credentials",
        "auto_banned": True,
        "message": breach_msg,
    }


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)
