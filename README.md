# OneSociety: One App for Every Apartment Need

[![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![React Native](https://img.shields.io/badge/React_Native-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://reactnative.dev/)
[![Expo](https://img.shields.io/badge/Expo_SDK_58-000020?style=for-the-badge&logo=expo&logoColor=white)](https://expo.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-43853D?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-316192?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Supabase](https://img.shields.io/badge/Supabase-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)
[![Socket.io](https://img.shields.io/badge/Socket.io-010101?style=for-the-badge&logo=socket.io&logoColor=white)](https://socket.io/)
[![Docker](https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://www.docker.com/)

> **OneSociety** brings every apartment need into one place, with separate role-tailored logins for residents, the president, security guards, suppliers, service providers, and delivery partners.

---

## 💡 Problem Statement

Modern apartment societies operate on fragmented, informal systems that create daily operational and economic inefficiencies:

• **No Collective Purchasing Power**: Households purchase daily groceries and produce individually at high retail prices instead of pooling bulk community demand directly from verified wholesale suppliers.  
• **Idle Assets & Duplicate Purchases**: Expensive tools and equipment sit idle in private homes, while neighbours buy redundant items due to the lack of an escrow-secured, zero-fee peer lending system.  
• **Unvetted Domestic Help & Scheduling Clashes**: Hiring domestic staff (maids, cooks, tutors) relies on unverified word-of-mouth without schedule conflict prevention or formal grievance escalation.  
• **Redundant Maintenance Complaints**: Common facility failures (elevators, water pumps) trigger chaotic duplicate tickets without intelligent issue clustering or vendor expense tracking.  
• **Insecure Gatekeeping & Financial Opacity**: Security desks lack real-time resident presence verification ("Nobody at Home" alerts), while society maintenance accounting lacks transparent digital receipt audits.  

OneSociety resolves these silos by uniting residents, management committees, security guards, suppliers, and service providers into a single, role-based ecosystem.

---

## 🎯 Target Users

Residents, society presidents, security guards, local suppliers, and service providers in apartment societies and gated communities.

---

## 📄 Abstract

**OneSociety: One App for Every Apartment Need**

Apartment societies still depend on paper registers, WhatsApp groups, and the memory of the president. Families pay higher prices because they buy alone, spend money on items their neighbours already own, and have no trusted way to hire local help or earn from their own skills. Common-area complaints get lost or repeated without priority, visitor entry is unverified, and maintenance finances lack transparency.

OneSociety is a unified mobile application that consolidates every apartment need into an integrated, role-based platform with distinct interfaces for residents, the president, security guards, suppliers, service providers, and delivery partners. The platform is structured around five deeply engineered core modules:

### 1. Group Buying (Wholesale Hyperlocal Demand Pooling)
- **Concept & Value**: Eliminates retail price inflation and aggregator markups by aggregating collective purchasing demand across society households for farm-fresh produce, groceries, and seasonal goods.
- **End-to-End Workflow**: The society president or residents open a demand window with targeted quantities and order deadlines. Residents pledge their desired quantities. Once minimum volume thresholds are satisfied, verified local suppliers and farmers submit competitive wholesale bids featuring volume-discounted tier pricing.
- **Escrow & Gate Verification**: The president selects the optimal offer, and pledged residents pay their share directly into the society's internal escrow ledger. The supplier dispatches the order alongside a gate delivery manifest verified by the security guard upon arrival. The system issues single-use, tamper-proof QR delivery passes to each paying flat for smooth parcel collection at the gate. Escrow payouts are automatically disbursed to the supplier upon pickup confirmation, followed by mutual quality ratings.

### 2. Share & Rent (Zero-Platform-Fee Peer Asset Lending)
- **Concept & Value**: Solves the economic waste of underutilized household assets (power drills, ladders, camping gear, party speakers) by providing an escrow-protected, hyper-local lending network within the residential complex.
- **Zero Platform Fee & Automated Escrow Deposits**: 100% of the rental fee is credited directly to the item owner. To overcome mutual mistrust and eliminate asset damage anxiety, the system requires borrowers to lock an automated security deposit in escrow alongside the rental fee.
- **Inspection & Instant Refund Protocol**: Both lender and borrower capture condition-inspection photos at physical handover. Upon return in undamaged condition, the owner confirms receipt in the app, which immediately triggers an automatic 100% refund of the security deposit back to the borrower while releasing rental earnings to the owner. Contested damages can be escalated to the committee president for photo-backed deposit arbitration.

### 3. ServiceHub (Skills & Domestic Help Marketplace)
- **Concept & Value**: Replaces unvetted, informal domestic hiring with a trusted, committee-verified directory for domestic workers (maids, cooks, drivers) and resident talent (tutors, fitness coaches, music teachers, electricians, plumbers).
- **Verification & Conflict Prevention**: External service providers undergo committee document verification and police check logging before activation. Built-in algorithmic scheduling actively prevents double-booking across overlapping flats, ensuring providers cannot accept conflicting daily work slots.
- **Interactive Negotiation & Gate Clearance**: Residents and providers negotiate job terms, hourly/monthly rates, and daily time slots via an integrated chat with interactive offer cards. Active service contracts automatically generate verified digital gate passes, granting providers seamless entry during authorized work hours.
- **Formal Grievance Escalation**: Provides an integrated grievance reporting channel, enabling residents to file formal complaints and performance reports against service providers directly to society management.

### 4. Smart Complaint Handling (Facility Maintenance & Vendor Directory)
- **Concept & Value**: Eliminates administrative chaos and endless duplicate reporting when common society infrastructure fails (elevators, water pumps, corridor lighting, clubhouse amenities).
- **Intelligent Duplicate Clustering**: Automatically identifies and clusters similar or identical maintenance complaints into a single master ticket. Every resident's post, photos, and descriptions are preserved, while logarithmic clustering formulas raise the issue priority (with instant critical overrides for safety hazards).
- **Vendor Linking & Transparent Invoicing**: The president assigns registered local technicians directly from an integrated vendor directory with pre-negotiated rates. Work order progress, invoices, and photo proof of completed repairs are linked directly to society maintenance accounts.
- **Resident Resolution Confirmation**: Resolved tickets require confirmation from affected residents before being formally archived, ensuring issues are genuinely fixed before closure.

### 5. Society Help (Gate Security Desk & Transparent Financial Ledger)
- **Concept & Value**: Transforms traditional physical gatekeeping and eliminates resident mistrust surrounding society maintenance finances and operational expenditures.
- **Gatekeeper Security Console**: Equipped with real-time QR pass scanning for residents and visitors, a digital manual visitor notepad for walk-ins, and a live in-society headcount counter.
- **"Nobody at Home" Resident Presence Alert**: Residents can toggle their home presence to "Away", which instantly triggers visual warning banners on the guard's tablet if any visitor attempts entry to an unoccupied flat, preventing unauthorized access.
- **Integer-Paise Double-Entry Ledger**: Tracks maintenance fee dues, common utility bills, and guard payroll with absolute mathematical precision using integer paise (`₹1.00 = 100 paise`), eliminating floating-point rounding errors.
- **Mandatory Expense Proof**: Committee administrators cannot log expenditures without attaching photographic receipt or invoice proof, providing complete financial transparency to all society members.

---

The app is built with **React Native (Expo SDK 58)**, **Node.js**, **Express.js**, **Supabase PostgreSQL**, and **Socket.IO** for live updates, with **Razorpay** sandbox payments, **PDFKit** multilingual receipts/statements, **i18next + Sarvam AI** (English, Telugu, Hindi) with text-to-speech voice output, and AI-assisted complaint clustering and maintenance anomaly detection.

OneSociety lowers household costs, reduces waste through sharing, gives local suppliers and service providers steady customers, and builds a safer, more transparent community.

---

## 🚀 Working Prototype

### Features That Work Today:
• **Role-Based Multi-Portal Architecture**: Functional, tailored user interfaces for Resident, President, Supplier, Security Guard, and Service Provider roles with automatic role-gated navigation.  
• **Group Buying Lifecycle**: End-to-end tender creation, resident demand commitment pooling, supplier price bidding, escrow payment collection, delivery manifest validation, pickup QR generation, and escrow payout release.  
• **Share & Rent Marketplace**: Item listing, date-based booking, automated escrow security deposit holds, handover condition confirmation, and instant deposit refund upon return.  
• **ServiceHub & Grievance System**: Service discovery, booking requests with daily time slots and schedule conflict prevention, provider acceptance/negotiation, active agreement gate passes, and a dedicated provider issue reporting workflow.  
• **Smart Complaints Desk**: Complaint lodging with photo proof, category categorization (including staff grievances), status progression, and vendor assignment.  
• **Gatekeeper Guard Console**: "Nobody at Home" resident presence warnings, manual visitor notary, and live in-society headcount tracking.  
• **Transparent Society Ledger & Anomaly Flags**: Integer-paise double-entry accounting ledger with mandatory receipt image attachment, Razorpay sandbox/mock maintenance payments, automated monthly PDF statements, and anomaly flagging for expenses exceeding 30% above the 6-month category average.  
• **Multilingual & Accessible Experience**: Full runtime support for **English, Telugu (`te-IN`), and Hindi (`hi-IN`)** across UI screens, dynamic content translation (Sarvam AI + built-in fallback), localized PDF receipts/statements, text-to-speech voice output, mobile-friendly responsive layout, and a replayable onboarding guide.  

---

## 💳 Razorpay Payment Gateway & Rate Limiting

### Razorpay Payment Gateway (`razorpay.adapter.js`)
- **Unified Payment Integration:** Used across Group Buying orders, Share & Rent escrow/deposits, Society Maintenance dues, and ServiceHub payments in integer paise (`INR`).
- **Test Mode & Built-in Mock Fallback:**
  - When `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` are set in `.env`, the backend creates real Razorpay Test Mode orders (`rz.orders.create`) and verifies payment signatures using **HMAC-SHA256** (`crypto.timingSafeEqual`).
  - When keys are left blank in `development`, it automatically uses the built-in Razorpay mock adapter (`mock_order_*` orders and `MOCK_SIG_*` signatures) so demos and tests work without external credentials. In `production`, both keys are required.
- **Safeguards:** Protected with idempotency tracking (`IDEMPOTENCY_KEY_TTL_SECONDS`) and per-user payment rate limiting.

### API Rate Limiting (`express-rate-limit`)
Configured in [apps/server/src/middleware/rateLimiter.js](apps/server/src/middleware/rateLimiter.js) using 1-minute sliding windows, `draft-7` standard headers, and structured `429 Too Many Requests` responses (`retryAfterSeconds`):
- **Per-IP Limiters:** `login` (5/min), `registration` (5/min), `token-refresh` (20/min), `public-directory` (60/min).
- **Per-User Limiters:** `password-reset` (3/min), `payment-creation` (5/min), `emergency-alert` (5/min), `complaint-submission` (10/min), `visitor-entry` (20/min), `media-upload` (20/min), `qr-service` (30/min), `write-operations` (40/min), `translation` (60/min).

---

## 🛠️ Tech Stack & Dependencies

- **Frontend:** React Native, Expo SDK 58, Expo Router, React Native Paper, Zustand, TanStack React Query, `i18next`
- **Backend:** Node.js, Express.js, Socket.IO, Argon2, JWT, PDFKit, Multer, Zod
- **Database & Storage:** Supabase (Cloud PostgreSQL), Cloudinary (optional image CDN; local `/proofs` volume fallback)
- **Integrations:** Razorpay (test mode / mock adapter), Sarvam AI (translation), Firebase Admin (optional FCM), Docker & Docker Compose

---

## 📁 Project Structure

```text
OneSociety/
├── apps/
│   ├── mobile/                 # Expo React Native + Web client (port 8081)
│   │   ├── app/                # Expo Router screens (resident, president, guard, supplier, provider)
│   │   ├── src/                # API client, Socket.IO, i18n locales (en/hi/te), stores
│   │   └── Dockerfile          # Expo / Metro development container
│   └── server/                 # Node.js / Express REST & Socket.IO server (port 3000)
│       ├── src/                # Modules (group-buying, share-rent, service-hub, complaints, society-help, salary)
│       ├── scripts/            # Seed scripts (seed-supabase.js, seed-demo-societies.js)
│       └── tests/              # Jest automated test suites
├── Dockerfile                  # Backend multi-stage container
├── docker-compose.yml          # One-command backend + mobile orchestration
├── .env.example                # Environment variable template
└── supabase_schema.sql         # Supabase PostgreSQL schema
```

---

## 🏛️ System Architecture

```mermaid
flowchart TD
    subgraph Clients["Client Layer (Expo / React Native)"]
        ResUI["Resident Dashboard"]
        PresUI["President Command Center"]
        GrdUI["Guard Security Desk"]
        SuppUI["Supplier Portal"]
        ProvUI["Provider Workspace"]
    end

    subgraph API["Backend API (Node.js / Express)"]
        AuthMid["Auth & RBAC Middleware"]
        Mod1["1. Group Buying Engine"]
        Mod2["2. Share & Rent Escrow"]
        Mod3["3. ServiceHub Directory"]
        Mod4["4. Smart Complaints AI Clustering"]
        Mod5["5. Society Help & Gate Security"]
    end

    subgraph DB["Database Layer (Supabase PostgreSQL)"]
        Postgres[(Supabase PostgreSQL)]
    end

    Clients --> AuthMid
    AuthMid --> Mod1 & Mod2 & Mod3 & Mod4 & Mod5
    Mod1 & Mod2 & Mod3 & Mod4 & Mod5 --> Postgres
```

---

## ⚡ Quick Start (Setup & Run)

You can run OneSociety **with Docker** (recommended, one command) or **without Docker** (local Node.js):

- **With Docker (Backend + Expo Frontend together):**
  ```bash
  docker compose up --build
  ```
- **Without Docker (Local Node.js in two terminals):**
  ```bash
  npm install
  # Terminal 1 — Express backend (port 3000)
  npm run server
  # Terminal 2 — Expo mobile / web client (port 8081)
  npm run mobile
  ```

---

### 1. Prerequisites & Docker Desktop Requirements
- **Docker Desktop** (Docker Engine & Docker Compose v2+):
  - **Windows:** Docker Desktop with **WSL 2 backend** enabled (`4 GB+` RAM recommended). Ensure Docker Desktop is running before running Compose commands.
  - **macOS / Linux:** Docker Desktop (macOS) or Docker Engine + Compose plugin (Linux).
- **Supabase Cloud Project** (PostgreSQL database + schema from [supabase_schema.sql](supabase_schema.sql))
- **Expo Go** on Android/iOS (optional, for testing on a physical phone)
- **Node.js >= 20.x & npm >= 10.x** (optional — only needed if running backend Jest tests or Expo commands directly on your host)

---

### 2. Clone & Configure Environment Variables

```bash
git clone https://github.com/AmruthaVarshini06/OneSociety.git
cd OneSociety
cp .env.example .env
```

Edit `.env` (never commit `.env` — it is listed in `.gitignore` and excluded from Docker images via `.dockerignore`):

- **Required (Backend — Supabase Cloud & Auth):**
  - `SUPABASE_URL`, `SUPABASE_KEY`, `DATABASE_URL` (connects directly to your **existing Supabase cloud PostgreSQL** database; no extra local PostgreSQL container is created)
  - `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`
- **Public Frontend Variables (Mobile / Expo Web):**
  - `EXPO_PUBLIC_API_URL` (defaults to `http://localhost:3000` for web; set to `http://<YOUR_LAN_IP>:3000` for Android Expo Go on Wi-Fi)
  - `EXPO_PUBLIC_SOCKET_URL` (same host/port as `EXPO_PUBLIC_API_URL`)
  - `REACT_NATIVE_PACKAGER_HOSTNAME` (optional — automatically derived from `EXPO_PUBLIC_API_URL` if it contains your LAN IP)
  - `EXPO_HOST_MODE` (`lan` by default; set to `tunnel` if LAN access is blocked)
  - *(You may optionally configure these in `apps/mobile/.env` instead — see [apps/mobile/.env.example](apps/mobile/.env.example). Private server secrets are passed only to `backend`, never to `mobile`.)*
- **Optional Integrations (Backend):**
  - `SARVAM_API_KEY`, `GOOGLE_TRANSLATE_API_KEY`, `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET`, `CLOUDINARY_*`, `FIREBASE_*` / `FCM_ENABLED`, `WHATSAPP_ENABLED`, `SMS_ENABLED`

> **New Supabase Project?** Run [supabase_schema.sql](supabase_schema.sql) in the Supabase SQL Editor before starting the containers.

---

### 3. Option A — Run With Docker (Recommended)

```bash
docker compose up --build
```

Wait until `onesociety-server` reports `healthy` and `onesociety-mobile` displays the Metro QR code and clickable URLs. To run in the background instead:

```bash
docker compose up -d --build
docker compose logs -f
```

### 3B. Option B — Run Without Docker (Local Node.js)

If you prefer running directly on your machine with Node.js >= 20.x:

```bash
# 1. Install workspace dependencies (once)
npm install

# 2. Terminal 1 — Start Express backend (http://localhost:3000)
npm run server

# 3. Terminal 2 — Start Expo frontend (http://localhost:8081)
npm run mobile
# Or launch web directly:
# npm run web --workspace=apps/mobile
```

---

### 4. Access Backend & Expo Development Server

- **Backend API & Socket.IO:** `http://localhost:3000`
  - **Health Check:** `GET http://localhost:3000/health` (returns `{"status":"ok",...}`)
  - **Static Proof Images:** `http://localhost:3000/proofs/...`
  - **Persistent Docker Volumes:** `onesociety_proofs` (local `/proofs` uploads + seeded images) and `onesociety_statements` (generated PDF statements).
- **Expo Web App & Metro Bundler:** `http://localhost:8081`
  - Open `http://localhost:8081` in your browser to run the Expo Web client (requests automatically target `http://localhost:3000` when opened on `localhost`).
  - Metro status endpoint: `http://localhost:8081/status`

---

### 5. Connect Android Expo Go on a Physical Phone

1. Find your computer's Wi-Fi IPv4 address (`ipconfig` on Windows, e.g. `192.168.1.50`).
2. Set `EXPO_PUBLIC_API_URL=http://<YOUR_LAN_IP>:3000` and `EXPO_PUBLIC_SOCKET_URL=http://<YOUR_LAN_IP>:3000` in `.env` (or `apps/mobile/.env`).
3. Start (or recreate) the containers with `docker compose up --build`.
4. View the Expo QR code and Metro URL (`exp://<YOUR_LAN_IP>:8081`) in `docker compose logs mobile`.
5. Ensure your Android phone is on the **same Wi-Fi network** and scan the QR code with **Expo Go**.
6. On Windows, allow inbound TCP traffic on ports `8081` and `3000` in Windows Defender Firewall (Private profile) if the phone cannot reach your PC over Wi-Fi. If your Wi-Fi network blocks device-to-device connections, set `EXPO_HOST_MODE=tunnel` in `.env` and restart.

---

### 6. Testing Commands

- **Backend Automated Test Suite (Jest — run on host or CI):**
  ```bash
  npm test
  ```
- **Frontend (`apps/mobile`) Verification:**
  `apps/mobile` does not currently include an automated unit test script (`apps/mobile/package.json`). Verify live endpoints and Metro bundling directly:
  ```bash
  curl http://localhost:3000/health
  curl http://localhost:8081/status
  ```
- **Verify Container Status & Logs:**
  ```bash
  docker compose ps
  docker compose logs -f backend
  docker compose logs -f mobile
  ```

---

### 7. Stop & Rebuild Containers

- **Stop running containers (keeps named volumes):**
  ```bash
  docker compose down
  ```
- **Stop and remove volumes (clears local `/proofs` uploads & generated statements):**
  ```bash
  docker compose down -v
  ```
- **Rebuild images and restart after code or dependency changes:**
  ```bash
  docker compose up --build
  # Or force recreation of all containers:
  docker compose up -d --build --force-recreate
  ```

---

### 8. Troubleshooting

- **Port `8081` or `3000` already in use (`bind: Only one usage of each socket address`):** Stop any local host `npm run server` or `npm run mobile` (`expo start`) terminal processes before running `docker compose up --build`.
- **`docker` not recognized in Windows PowerShell:** Open a fresh terminal after installing Docker Desktop, or reload your session `PATH` (`$env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User")`).
- **Expo Go shows a `172.x.x.x` Docker internal IP in the QR code:** Set `EXPO_PUBLIC_API_URL=http://<YOUR_LAN_IP>:3000` or `REACT_NATIVE_PACKAGER_HOSTNAME=<YOUR_LAN_IP>` in `.env` (or `apps/mobile/.env`) and recreate the `mobile` container (`docker compose up -d --force-recreate mobile`).
- **Expo Go cannot connect on Wi-Fi:** Confirm Windows Firewall allows TCP ports `8081` and `3000`, confirm phone & PC are on the same Wi-Fi without AP isolation, or switch `EXPO_HOST_MODE=tunnel`.
- **Backend fails to connect to Supabase:** Verify `SUPABASE_URL`, `SUPABASE_KEY`, and `DATABASE_URL` in `.env` or `apps/server/.env`, and check `docker compose logs backend`.
- **CORS blocks web requests in production:** `docker-compose.yml` defaults `NODE_ENV=development` so CORS allows `http://localhost:8081` during development (`apps/server/src/app.js` sets `origin: false` when `NODE_ENV=production`).

---

### Society Selection Demo Data

The app loads states, cities, and apartments from `societies`. Run the idempotent demo seed inside the running container (or locally):

```bash
docker compose exec backend npm run seed:societies
# Or locally without Docker:
# npm run seed:societies --workspace=apps/server
```

The seed adds the `state` column when needed, preserves existing society IDs, and does not remove existing records. Login requests must include the selected `societyId`; demo accounts are shown only when their user rows belong to that society.

The inspected Supabase database had no row-level security policies. Protected data access therefore remains server-side and must use the authenticated user's society scope; do not query tenant tables directly from the mobile client until society-aware RLS policies an appropriate database role are configured.

---

## 👥 Demo Logins

| Role | Username | Password |
| :--- | :--- | :--- |
| **Resident** | `A-102` | `Demo@1234` |
| **President** | `President` | `Demo@1234` |
| **Security Guard** | `guard.gate1` | `Guard@1234` |
| **Supplier** | `supplier.fresh` | `Supplier@1234` |
| **Service Provider** | `kajal` | `123456` |


