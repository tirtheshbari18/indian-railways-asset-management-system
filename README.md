# Railway Asset Management System (RAMS)

A portfolio-grade **asset lifecycle, inspection, defect, and maintenance planning platform** for railway infrastructure and equipment—designed to demonstrate full-stack architecture, database modeling, RBAC approval workflows, and operational analytics relevant to railway technology organizations such as **CRIS**, **RailTel**, and **RDSO**.

> **Operational Scope & Data Disclaimer**
> - **Record-Keeping & Planning Only:** RAMS is strictly an asset-record and maintenance-planning platform. It **does not** control, configure, or interface with live railway signalling, interlocking, traction, or train-control hardware.
> - **Synthetic Demonstration Data:** All pre-seeded stations, corridor coordinates, assets, cost figures, and user accounts are **synthetic demonstration records** (`data_provenance = SYNTHETIC_DEMO_DATA`, `is_synthetic_demo = true`). No official Indian Railways datasets, live train status, platform allocations, or proprietary APIs are used or invented.

---

## Demo Login Credentials Box & Role Chart

> [!IMPORTANT]
> **Quick Login Reference (Synthetic Demo Accounts)**
> Use any of the accounts below to sign in and test role-based access control (RBAC) and work-order approval workflows:
>
> ```text
> +--------------+------------+------------+-------------------------------------------------------+
> | Role         | User ID    | Password   | Key Permissions                                       |
> +--------------+------------+------------+-------------------------------------------------------+
> | ADMIN        | admin      | Admin@1234 | Full system access, user/RBAC admin, delete assets    |
> | SUPERVISOR   | supervisor | Super@1234 | Approve/reject/close work orders, CSV import, taxonomy|
> | ENGINEER     | engineer   | Engnr@1234 | Create/edit assets, PM schedules, execute/complete WO |
> | INSPECTOR    | inspector  | Inspc@1234 | Log inspections, report defects, submit work orders   |
> | VIEWER       | viewer     | Viewr@1234 | Read-only register, map, calendar, reports & audit    |
> +--------------+------------+------------+-------------------------------------------------------+
> ```

| Role | User ID (Username) | Password | Email (Demo) | Capabilities |
|---|---|---|---|---|
| `ADMIN` | `admin` | `Admin@1234` | `admin.demo@rams-demo.example.com` | Full access, user/role management, asset deletion |
| `SUPERVISOR` | `supervisor` | `Super@1234` | `supervisor.demo@rams-demo.example.com` | Approves/rejects/closes work orders, CSV import, taxonomy |
| `ENGINEER` | `engineer` | `Engnr@1234` | `engineer.demo@rams-demo.example.com` | Creates/edits assets, PM schedules, executes & completes WOs |
| `INSPECTOR` | `inspector` | `Inspc@1234` | `inspector.demo@rams-demo.example.com` | Records inspections, reports defects, requests work orders |
| `VIEWER` | `viewer` | `Viewr@1234` | `viewer.demo@rams-demo.example.com` | Read-only access to register, map, calendar, reports, audit |

---

## Key Features

- **Asset Register & QR/Barcode-Ready Tags:** Searchable, filterable register across 7 infrastructure categories: Buildings (`BLD`), Bridges (`BRG`), Track Components (`TRK`), Signalling Equipment — Inventory Only (`SIG`), Electrical Assets (`ELC`), Machinery (`MCH`), and Station Equipment (`STN`). Generates canonical `RAMS-ASSET:<code>` SVG QR tags with print support.
- **Interactive Corridor Map (Leaflet / OpenStreetMap):** Visualizes synthetic demonstration stations, yards, bridges, and depots with worst-condition status coloring and quick links to asset records.
- **Preventive Maintenance (PM) Calendar & Alert Engine:** Monthly calendar and list views of recurring PM schedules, automatic overdue detection (`is_overdue`), 1-click generation of Preventive Work Orders, and an alert scanner for overdue PMs, overdue Work Orders, and warranties expiring within 90 days.
- **Inspection History & Defect Triage:** Record structured field inspections (measurements JSON, observed condition, recommended action), log defects by severity, and convert defects directly into Work Orders.
- **Work-Order Lifecycle & Role-Based Approvals:** Enforced server-side and UI state machine (`DRAFT` → `PENDING_APPROVAL` → `APPROVED` / `REJECTED` → `IN_PROGRESS` → `COMPLETED` → `CLOSED`), with Supervisor/Admin approval and closeout gates.
- **Lifecycle Cost Reports:** Aggregates acquisition capital, cumulative maintenance expenditure, age, remaining lifespan, and warranty status per asset and per category.
- **Document & Photo Attachments:** Upload, download, and delete asset documents/photos with strict file-extension and size validation.
- **CSV Import / Export & Templates:** Export filtered assets, work orders, and lifecycle cost reports to CSV; import bulk assets with row-level validation summaries using templates in `samples/`.
- **Immutable Audit Trail:** Logs authentication events, asset CRUD, inspections, defects, work-order approvals/transitions, attachment uploads, and CSV imports.

---

## Architecture

```text
indian railways asset management system/
├── backend/
│   ├── alembic/                  # Alembic migrations (PostgreSQL & SQLite compatible)
│   ├── app/
│   │   ├── models/               # SQLAlchemy 2.0 ORM models (11 domain tables)
│   │   ├── routers/              # FastAPI versioned REST endpoints (/api/v1/*)
│   │   ├── schemas/              # Pydantic v2 validation & response schemas
│   │   ├── services/             # Audit, alert sync, CSV import/export, lifecycle reports, seed
│   │   ├── config.py             # Environment-driven Pydantic Settings
│   │   ├── database.py           # Engine, session management, SQLite FK pragma
│   │   ├── deps.py               # JWT Bearer auth & RBAC role guards
│   │   ├── security.py           # bcrypt password hashing & PyJWT tokens
│   │   └── main.py               # FastAPI app factory & lifespan bootstrap
│   ├── tests/                    # Pytest integration & RBAC/workflow tests
│   ├── alembic.ini
│   ├── Dockerfile
│   ├── pyproject.toml
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── api/                  # Typed fetch client, error handling, endpoint wrappers
│   │   ├── components/           # Layout, DemoBanner, StatusBadge, QrCodeModal, states
│   │   ├── context/              # AuthContext & ToastContext
│   │   ├── pages/                # Dashboard, Register, Detail, Map, Calendar, Defects, WOs, Reports, Audit, Admin
│   │   └── __tests__/            # Vitest + React Testing Library specs
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── package.json
│   ├── tailwind.config.js
│   ├── tsconfig.json
│   └── vite.config.ts
├── samples/
│   ├── assets_import_template.csv
│   ├── assets_import_template.json
│   └── maintenance_schedules_template.csv
├── .env.example
├── docker-compose.yml
└── README.md
```

---

## Database Schema

11 relational tables managed via Alembic (`backend/alembic/versions/0001_initial_schema.py`):
- `users`: `id`, `username`, `email`, `full_name`, `hashed_password`, `role` (`ADMIN`, `SUPERVISOR`, `ENGINEER`, `INSPECTOR`, `VIEWER`), `department`, `is_active`
- `locations`: `id`, `code`, `name`, `zone_label`, `division_label`, `location_type`, `latitude`, `longitude`, `km_chainage`, `is_synthetic_demo`, `data_provenance`
- `asset_categories`: `id`, `code`, `name`, `description`, `default_lifespan_years`, `inventory_only_notice`
- `assets`: `id`, `asset_code`, `qr_payload`, `name`, `category_id` (FK), `location_id` (FK), `owner_department`, `status`, `condition`, `manufacturer`, `model_number`, `serial_number`, `installation_date`, `warranty_expiry`, `warranty_provider`, `acquisition_cost_inr`, `expected_lifespan_years`, `is_safety_critical_inventory`, `data_provenance`, `notes`
- `inspections`: `id`, `asset_id` (FK), `inspector_id` (FK), `inspection_date`, `condition_observed`, `findings`, `measurements_json`, `recommended_action`, `next_inspection_due`
- `defects`: `id`, `defect_code`, `asset_id` (FK), `reported_by_id` (FK), `title`, `description`, `severity`, `status`, `detected_at`, `resolved_at`
- `maintenance_schedules`: `id`, `asset_id` (FK), `title`, `frequency_days`, `last_performed_date`, `next_due_date`, `estimated_cost_inr`, `checklist_notes`, `assigned_department`, `is_active`
- `work_orders`: `id`, `wo_number`, `asset_id` (FK), `defect_id` (FK), `schedule_id` (FK), `title`, `description`, `work_type`, `priority`, `status`, `estimated_cost_inr`, `actual_cost_inr`, `due_date`, `requested_by_id`, `assigned_to_id`, `approved_by_id`, `approved_at`, `approval_notes`, `completed_at`, `completion_notes`
- `attachments`: `id`, `entity_type`, `entity_id`, `original_filename`, `stored_filename`, `content_type`, `file_size_bytes`, `description`, `uploaded_by_id`
- `notifications`: `id`, `user_id`, `target_role`, `category`, `severity`, `title`, `message`, `entity_type`, `entity_id`, `is_read`
- `audit_logs`: `id`, `actor_id`, `actor_username`, `action`, `entity_type`, `entity_id`, `summary`, `details_json`, `created_at`

---

## API Endpoints (`/api/v1`)

Interactive OpenAPI/Swagger documentation is available at `http://localhost:8000/docs` when the backend is running.

- **Health:** `GET /api/health`
- **Auth:** `POST /api/v1/auth/login`, `GET /api/v1/auth/me`
- **Users & RBAC:** `GET /api/v1/users`, `GET /api/v1/users/assignees`, `POST /api/v1/users`, `PATCH /api/v1/users/{id}`
- **Taxonomy:** `GET/POST /api/v1/locations`, `GET/POST /api/v1/categories`
- **Assets & CSV:** `GET/POST /api/v1/assets`, `GET/PATCH/DELETE /api/v1/assets/{id}`, `GET /api/v1/assets/export/csv`, `POST /api/v1/assets/import/csv`
- **Inspections:** `GET/POST /api/v1/inspections`
- **Defects:** `GET/POST /api/v1/defects`, `PATCH /api/v1/defects/{id}`, `POST /api/v1/defects/{id}/create-work-order`
- **PM Schedules:** `GET/POST /api/v1/maintenance-schedules`, `PATCH /api/v1/maintenance-schedules/{id}`, `POST /api/v1/maintenance-schedules/{id}/generate-work-order`
- **Work Orders:** `GET/POST /api/v1/work-orders`, `POST /api/v1/work-orders/{id}/submit`, `POST /api/v1/work-orders/{id}/approve`, `POST /api/v1/work-orders/{id}/start`, `POST /api/v1/work-orders/{id}/complete`, `POST /api/v1/work-orders/{id}/close`, `GET /api/v1/work-orders/export/csv`
- **Attachments:** `GET/POST /api/v1/attachments`, `GET /api/v1/attachments/{id}/download`, `DELETE /api/v1/attachments/{id}`
- **Notifications & Audit:** `GET /api/v1/notifications`, `POST /api/v1/notifications/sync`, `PATCH /api/v1/notifications/{id}/read`, `POST /api/v1/notifications/read-all`, `GET /api/v1/audit-logs`
- **Reports:** `GET /api/v1/reports/dashboard`, `GET /api/v1/reports/lifecycle-cost`, `GET /api/v1/reports/lifecycle-cost/csv`

---

## Local Setup & Run (Windows PowerShell)

### 1. Configure Environment
```powershell
Copy-Item .env.example .env
```
*(By default, local development uses SQLite at `backend/data/rams.db` with zero external database setup, while Docker Compose uses PostgreSQL 16.)*

### 2. Run Backend (FastAPI + Alembic)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\alembic.exe upgrade head
.\.venv\Scripts\uvicorn.exe app.main:app --reload --host 127.0.0.1 --port 8000
```
Backend API & Swagger Docs: `http://127.0.0.1:8000/docs`

### 3. Run Frontend (React + Vite + Tailwind)
Open a second PowerShell terminal in the project root:
```powershell
cd frontend
npm install
npm run dev
```
Frontend App: `http://localhost:5173` (Vite proxies `/api` to `http://127.0.0.1:8000`).

---

## Deploy on Vercel (Multi-Service Project: Vite Frontend + FastAPI Backend)

This repository is configured for **Vercel Services** via `vercel.json` (`frontend` Vite service + `backend` FastAPI service):

1. Push/import this repository in the **Vercel Dashboard** (`New Project` -> import `tirtheshbari18/indian-railways-asset-management-system`).
2. Keep **Root Directory** as `.` (repo root). Vercel reads `vercel.json` to build `frontend` (`framework: "vite"`) and `backend` (`framework: "fastapi"`, `entrypoint: "app.main:app"`) independently, routing `/api/*`, `/docs`, and `/openapi.json` to `backend` and `/(.*)` to `frontend`.
3. Add recommended Environment Variables in Vercel Project Settings:
   - `JWT_SECRET_KEY`: a strong random 32+ character string
   - `SEED_DEMO_DATA`: `true`
   - `DATABASE_URL` *(optional for persistent production data)*: PostgreSQL URL from Neon, Supabase, or Vercel Postgres (e.g. `postgresql://...` — automatically normalized to `postgresql+psycopg://...`). If omitted, the serverless app safely falls back to `/tmp/rams.db` with auto-seeded demo data on cold start.
4. Test locally with `vercel dev` (runs both services together under one port) or click **Deploy** in Vercel.

---

## Docker Compose Setup (PostgreSQL + Backend + Nginx Frontend)

```powershell
docker compose up --build
```
- Frontend: `http://localhost:3000`
- Backend API Docs: `http://localhost:8000/docs`
- PostgreSQL: `localhost:5432` (`rams_db`)

---

## Environment Variables

| Variable | Description | Default / Example |
|---|---|---|
| `APP_NAME` | Application display name | `Railway Asset Management System (RAMS)` |
| `APP_ENV` | Environment name | `development` |
| `DATABASE_URL` | SQLAlchemy DB URL (SQLite or PostgreSQL) | `sqlite:///./data/rams.db` |
| `JWT_SECRET_KEY` | Signing secret for JWT tokens (replace in prod) | `dev-only-change-this-secret-key...` |
| `JWT_ALGORITHM` | JWT algorithm | `HS256` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | JWT session TTL in minutes | `480` |
| `CORS_ORIGINS` | Comma-separated allowed frontend origins | `http://localhost:5173,http://127.0.0.1:5173` |
| `UPLOAD_DIR` | Directory for uploaded attachments | `./uploads` |
| `MAX_UPLOAD_MB` | Maximum attachment upload size (MB) | `10` |
| `SEED_DEMO_DATA` | Auto-seed synthetic demo data when DB is empty | `true` |
| `VITE_API_BASE_URL` | Frontend API base path | `http://localhost:8000/api/v1` (or `/api/v1` behind proxy) |

---

## Testing, Linting & Builds

### Backend
```powershell
cd backend
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\ruff.exe check app alembic tests
.\.venv\Scripts\pytest.exe -v
```

### Frontend
```powershell
cd frontend
npm run lint
npm test
npm run build
```

---

## Connecting Legitimate External Providers Later

- **Database:** Switch `DATABASE_URL` to a managed PostgreSQL instance (`postgresql+psycopg://...`) and run `alembic upgrade head`.
- **Object Storage:** Replace local file persistence in `backend/app/routers/attachments.py` with S3/MinIO presigned uploads.
- **GIS / Official Station Layers:** Replace synthetic `locations` rows with licensed GIS/survey coordinates and update `data_provenance` accordingly.
- **Identity Provider (SSO):** Swap JWT password login in `backend/app/routers/auth.py` with OIDC/OAuth2 enterprise SSO verification.

---

## Known Limitations & Future Improvements

- **Local File Storage:** Attachments currently store on local disk (`backend/uploads/`) rather than S3-compatible object storage.
- **Map Tiles:** Leaflet map uses public OpenStreetMap tiles (requires internet access in the browser; offline deployments should configure an internal tile server).
- **Pagination:** Calendar, Defects, and Work Orders load up to 200 items directly; very large fleets (10k+ records) should add server-side pagination across all secondary tabs.
- **Future Enhancements:** Barcode/QR camera scanner integration for mobile field tablets, multi-level financial approval thresholds, and automated email/SMS digest webhooks.

---

## Suggested Screenshots to Capture for Portfolio

1. **Login Screen** showing role quick-fill options and non-official synthetic demo banner.
2. **Operations Dashboard** displaying KPI cards, condition distribution bars, and pending approvals.
3. **Asset Register & QR Modal** showing category filtering, Signalling "Inventory Only" badge, and printable QR tag.
4. **Infrastructure Corridor Map** showing Leaflet/OpenStreetMap markers and station asset popups.
5. **Preventive Maintenance Calendar** highlighting overdue PM schedules.
6. **Work Orders & Approval Workflow** contrasting Supervisor Approve/Close buttons vs. Engineer permission view.
7. **Lifecycle Cost Report** displaying category cost breakdown and per-asset acquisition + maintenance totals.
