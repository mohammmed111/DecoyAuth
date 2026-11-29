# DecoyAuth — An Intelligent Authentication System Using Honey Passwords

**DecoyAuth** is a cybersecurity graduation project that defends against password database breaches and offline credential-cracking attacks using **AI-generated honeywords** (decoy passwords) paired with an **isolated Honeychecker verification oracle**.

Instead of storing a single password hash per user, DecoyAuth uses trained PyTorch character-level neural language models (**LSTM** and **RNN**) to generate **19 realistic decoy passwords** alongside the user's real password (the *sugarword*), storing all **20 hashed sweetwords** in the authentication database while isolating the true password's index in a separate Honeychecker database. If an attacker dumps the authentication database, cracks a hash, and attempts to sign in with a decoy password, DecoyAuth silently returns a generic `Invalid credentials` response to the attacker while immediately alerting administrators and auto-banning the compromised account and source IP.

---

## Architecture

DecoyAuth enforces strict separation between credential storage and verification truth across two independent SQLite databases:

```text
┌─────────────────────────────┐        HTTPS / REST        ┌──────────────────────────────────┐
│   React + TypeScript UI     │ ─────────────────────────▶ │       FastAPI Backend (:8000)    │
│  /login /register /dashboard│                            │  PBKDF2-HMAC-SHA256 + HMAC Tokens│
│   EN / AR (Full RTL / LTR)  │ ◀───────────────────────── │  PyTorch LSTM & RNN Generators   │
└─────────────────────────────┘                            └──────────────┬───────────────────┘
                                                                          │
                                           ┌──────────────────────────────┴──────────────────────────────┐
                                           ▼                                                             ▼
                       ┌───────────────────────────────────────┐                     ┌───────────────────────────────────────┐
                       │       Auth Database (auth.db)         │                     │  Isolated Honeychecker                │
                       │  • users (account metadata, model)    │                     │  (honeychecker.db)                    │
                       │  • sweetwords (20 PBKDF2 hashes/user) │                     │  • sugarwords (user_id → true index)  │
                       │  • security_logs (audit trail)        │                     │  *Never stores usernames or hashes*   │
                       │  • bans (account & IP blocks)         │                     └───────────────────────────────────────┘
                       └───────────────────────────────────────┘
```

### Verification Flow
1. **Registration (`/api/register`):** The selected neural model (`LSTM` or `RNN`) generates 19 realistic honeywords conditioned on password structure. The real password (*sugarword*) is randomly shuffled among them to form **20 sweetwords**. Each sweetword is salted and hashed with **PBKDF2-HMAC-SHA256** (60,000 iterations) in `auth.db`, while only `(user_id, sugarword_index)` is written to `honeychecker.db`.
2. **Authentication (`/api/login`):** Submitted credentials are verified in constant time against the user's 20 stored hashes.
   - **No match:** Logged as `FAILED_LOGIN`; returns `401 Invalid credentials`.
   - **Match at `sugarword_index`:** Verified by the Honeychecker oracle; logged as `LOGIN_SUCCESS`; issues a signed 12-hour HMAC-SHA256 token.
   - **Match at any other index (Honeyword Trap):** Immediately classified as `HONEYWORD_BREACH` (`CRITICAL`), automatically bans the account and attacker IP in `auth.db`, surfaces a real-time alert on `/dashboard`, and silently returns `401 Invalid credentials` so the attacker does not know the trap fired.

---

## Model Evaluation Results (RNN vs. LSTM)

Both character-level models were trained for 30 epochs in PyTorch (`ml/train_models.py`) and evaluated on a held-out test set. Real metrics from [`ml/training_history.json`](ml/training_history.json):

| Model | Best Epoch | Test Accuracy | Test Loss | Test Perplexity (PPL) | Role in DecoyAuth |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **LSTM** *(Recommended)* | 29 | **29.35%** | **2.4795** | **11.94** | Default neural honeyword generator |
| **RNN** *(Baseline)* | 30 | 24.52% | 2.6585 | 14.28 | Baseline architecture for comparison |

> Lower test loss and perplexity—paired with +4.83% higher character-level accuracy—demonstrate that the **LSTM** model captures realistic password structures significantly better than the vanilla **RNN** baseline, making generated honeywords harder for attackers to distinguish from real passwords.

---

## Key Features

- **PyTorch Neural Honeyword Engine:** Pre-trained `ml/lstm_model.pt` and `ml/rnn_model.pt` models with `ml/vocab.json` ready out of the box—users can choose between `LSTM` and `RNN` during registration.
- **Isolated Honeychecker Oracle:** Dedicated `honeychecker.db` stores only the true sugarword index per user, preventing a leaked authentication database from exposing which hash is genuine.
- **Silent Trap & Automated Containment:** Honeyword logins trigger instant account and IP auto-bans while returning an identical `Invalid credentials` response to the attacker.
- **Real-Time Security Dashboard (`/dashboard`):** Live telemetry charts, KPI tiles, PyTorch evaluation comparisons, Honeychecker intrusion alert monitor, searchable audit event log, user management, and ban/unban controls.
- **Interactive Breach & Generation Simulator:** Built into the admin dashboard to preview 19 AI-generated honeywords alongside any password and trigger live end-to-end honeyword breach simulations during demos.
- **Bilingual EN / AR Interface:** Complete English and Arabic localization with seamless `LTR / RTL` layout mirroring across authentication pages and the security console.

---

## Project Structure

```text
DecoyAuth/
├── ml/
│   ├── train_models.py           # PyTorch character-level RNN & LSTM training script
│   ├── generate_honeywords.py    # Honeyword generation engine (19 decoys + 1 sugarword)
│   ├── lstm_model.pt             # Trained LSTM weights
│   ├── rnn_model.pt              # Trained RNN weights
│   ├── vocab.json                # Character vocabulary mapping
│   └── training_history.json     # Full 30-epoch train/val/test evaluation metrics
├── web/backend/
│   ├── main.py                   # FastAPI application & REST endpoints
│   ├── database.py               # Dual SQLite layer (auth.db + honeychecker.db)
│   ├── security.py               # PBKDF2-HMAC-SHA256 hashing & HMAC-SHA256 tokens
│   └── requirements.txt          # Backend Python dependencies
├── src/
│   ├── pages/                    # LoginPage, RegisterPage, AdminLoginPage, HomePage, DashboardPage
│   ├── components/               # AuthSplitLayout, GlobalBackground, GlowLineChart, SecurityOperationsPanel
│   ├── lib/api.ts                # Typed FastAPI client & token store
│   └── i18n.tsx                  # Bilingual EN/AR translations & RTL/LTR provider
└── package.json                  # React 19 + TypeScript + Vite + Tailwind CSS v4
```

---

## Setup & Running Locally

### Prerequisites
- **Python 3.10+** (with `torch` installed for PyTorch inference)
- **Node.js 18+** and **npm**

### 1. Clone the Repository
```bash
git clone https://github.com/mohammmed111/DecoyAuth.git
cd DecoyAuth
```

### 2. Start the FastAPI Backend (Port `8000`)
Install the backend dependencies (plus PyTorch if not already installed):
```bash
pip install -r web/backend/requirements.txt
pip install torch
```

Run the FastAPI server from the repository root:
```bash
python -m uvicorn main:app --app-dir web/backend --host 127.0.0.1 --port 8000 --reload
```

On first launch, the backend automatically initializes `web/backend/data/auth.db` and `web/backend/data/honeychecker.db` and loads the trained PyTorch models from `ml/`.

### 3. Start the React Frontend (Port `5173`)
In a second terminal from the repository root:
```bash
npm install
npm run dev
```

Open the application in your browser at **http://localhost:5173** (Vite will print the exact port if `5173` is already in use).

### 4. Access Routes & Default Admin Credentials

| Route | Purpose |
| :--- | :--- |
| `/login` | User authentication with Honeychecker verification |
| `/register` | Account creation with selectable `LSTM` / `RNN` honeyword generation |
| `/home` | Protected user session view |
| `/admin-login` | Administrator console sign-in |
| `/dashboard` | Real-time security analytics, audit logs, bans, and live breach simulator |

- **Default Admin Credentials:** `admin` / `admin123` *(configurable via `DECOYAUTH_ADMIN_USER`, `DECOYAUTH_ADMIN_PASS`, and `DECOYAUTH_SECRET_KEY` environment variables)*

---

## Core API Endpoints

| Method | Endpoint | Description |
| :---: | :--- | :--- |
| `POST` | `/api/register` | Register a user, generate 19 honeywords (`LSTM`/`RNN`), store 20 hashes & isolated index |
| `POST` | `/api/login` | Authenticate user; verify against Honeychecker; auto-ban on decoy match |
| `GET` | `/api/me` | Retrieve authenticated user profile |
| `POST` | `/api/admin/login` | Authenticate security administrator |
| `GET` | `/api/admin/overview` | Fetch KPIs, analytics series, latest alerts, and PyTorch model metrics |
| `GET` | `/api/admin/events` | Filterable and searchable security audit log |
| `GET` | `/api/admin/users` | List registered users and ban states |
| `POST` | `/api/admin/users/{id}/ban` | Ban or unban a user account (`/unban`) |
| `GET` | `/api/admin/bans` | List active account and IP bans |
| `POST` | `/api/admin/simulate/generate` | Preview 19 AI-generated honeywords for any input password |
| `POST` | `/api/admin/simulate/breach` | Simulate an attacker signing in with a honeyword to test live alerts & auto-ban |
