# AcadPulse

**Academic Telemetry & Attendance Intelligence Platform**

AcadPulse is a full-stack student attendance and academic performance analytics platform built for colleges, universities, and academic departments. It unifies live class attendance capture, threshold eligibility forecasting, assessment grading, what-if target score simulation, role-isolated student portals, and formatted institutional reporting inside a matte dark-mode workspace.

---

## Visual Overview

### Sign-In & Role Evaluation
![AcadPulse Sign-In](docs/screenshots/01-login.png)

### Institutional Control Center (Bento Grid Overview)
Asymmetric Bento Grid dashboard featuring compact KPI cards with period deltas, temporal attendance area chart, subject performance & attendance radar chart, department horizontal progress bars, grade distribution, and early-warning alerts.

![AcadPulse Admin Control Center](docs/screenshots/02-admin-dashboard.png)

### Student Directory, Quick-Filter Pills & CSV Export
Searchable, sortable, and paginated student ledger with instant quick-filter pills (`All`, `Top Performers >85%`, `Attendance <75%`, `Needs Attention`) and one-click CSV export.

![AcadPulse Student Directory](docs/screenshots/03-students-directory.png)

### Individual Student Profile & Target Score Calculator
Detailed student academic profile with factual data-derived insights, subject-wise attendance & eligibility predictor, full assessment breakdown, and the interactive **Target Score / What-If Calculator**.

![AcadPulse Student Profile](docs/screenshots/04-student-profile.png)

### Attendance Management System
Duplicate-protected class session attendance marking, bulk mark-all actions, audited record corrections (`audit_logs`), and an attendance planning calculator.

![AcadPulse Attendance Management](docs/screenshots/05-attendance-management.png)

### Cross-Dimensional Analytics (Scatter & Radar)
Interactive Attendance vs. Academic Score scatter plot, subject performance radar chart, monthly attendance patterns, and support cohorts.

![AcadPulse Analytics](docs/screenshots/06-analytics.png)

### Student Portal & Mobile Responsive View
Role-isolated student overview with Subject Mastery Radar, Target Score Calculator, subject progress bars, calendar, and responsive mobile navigation.

| Student Portal (Desktop) | Mobile Layout (`390px`) |
| --- | --- |
| ![AcadPulse Student Portal](docs/screenshots/07-student-portal.png) | ![AcadPulse Mobile View](docs/screenshots/08-mobile-view.png) |

---

## Core Capabilities

- **Role-Based Authentication & Isolation**
  - Server-side `scrypt` salted password hashing and HMAC-SHA256 signed HTTP-only session cookies.
  - **Administrator**: Institution-wide dashboards, student & faculty management, class/subject/session configuration, policy thresholds, and immutable audit logs.
  - **Faculty**: Access scoped strictly to assigned sections and subjects (unless granted cross-class permissions), attendance marking/correction, and assessment marks entry/CSV upload.
  - **Student**: Strict self-only access to personal attendance ledger, subject predictor, assessment marks, academic calendar, notifications, and report downloads.
- **Attendance Operations & Forecasting**
  - Prevents duplicate class sessions (`409 Conflict`) for the same subject, section, date, and time slot.
  - Audited attendance corrections (`PATCH /api/attendance/records/:id`) requiring a reason and writing to `audit_logs`.
  - Mathematical Attendance Predictor calculating consecutive classes needed to reach the institutional cutoff (default `75%`) or safe remaining absences.
- **Academic Performance & What-If Calculator**
  - Supports Assignments, Quizzes, Internal Exams, Mid-Semester Exams, Practicals, Projects, and End-Semester Exams with configurable max/passing marks and weightages.
  - Inline marks entry and validated CSV bulk upload.
  - Interactive **Target Score / What-If Calculator** with `localStorage` persistence showing exact minimum marks needed in upcoming exams to hit a target overall percentage.
- **Reporting & Exports**
  - Direct **CSV export** on the Student Directory table.
  - Institutional **PDF** (`jspdf` + `jspdf-autotable`), **CSV**, and **Excel (`.xlsx`)** report generation for classes, subjects, departments, semesters, faculty, and individual students.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS v4, React Router, Recharts |
| **Typography & Theme** | Matte dark palette (`#0F1115` / `#171A21` / `#262B36`, emerald `#10B981`, amber `#F59E0B`, rose `#F43F5E`), `Plus Jakarta Sans`, `JetBrains Mono` |
| **Backend** | Node.js, Express 5, `tsx`, custom `scrypt` + HMAC-SHA256 session middleware |
| **Database** | Relational SQLite (`node:sqlite`, `data/edutrack.sqlite`) for zero-config local execution; PostgreSQL / Supabase DDL & RLS migration included in [`db/migrations/001_edutrack_schema.sql`](db/migrations/001_edutrack_schema.sql) |
| **Exports** | `jspdf`, `jspdf-autotable`, `xlsx` |

---

## Quick Start

### Prerequisites
- Node.js `v22+` (verified on `v24.20.0` with built-in `node:sqlite`)
- npm `v10+`

### 1. Install Dependencies
```bash
npm install
```

### 2. Development Mode
Runs both the Express API server (`http://localhost:4000`) and the Vite dev server (`http://localhost:5173` with `/api` proxy):
```bash
npm run dev
```

### 3. Production Build & Serve
```bash
npm run typecheck
npm run build
npm start
```
Then open `http://localhost:4000`.

---

## Demonstration Accounts

On first startup, [`server/seed.ts`](server/seed.ts) populates the relational database with **120 fictional students**, **10 faculty members**, **5 departments**, **8 courses**, **18 subjects**, **4,200+ attendance records**, and **1,600+ assessment marks**:

| Role | Email | Password |
| --- | --- | --- |
| **Administrator** | `admin@edutrack.edu` | `EduTrack#Admin26` |
| **Faculty Member** | `faculty@edutrack.edu` | `EduTrack#Faculty26` |
| **Student** | `student@edutrack.edu` | `EduTrack#Student26` |

> Quick evaluation buttons are also available on the sign-in screen; each signs in through `/api/auth/login` with server-side credential verification.

---

## Project Structure

```text
├── db/
│   └── migrations/
│       └── 001_edutrack_schema.sql   # PostgreSQL / Supabase schema + RLS policies
├── docs/
│   └── screenshots/                  # Application screenshots
├── public/
│   └── favicon.svg                   # AcadPulse SVG favicon
├── server/
│   ├── calculations.ts               # Attendance, prediction & grading math
│   ├── db.ts                         # SQLite schema & connection initialization
│   ├── index.ts                      # Express server & static SPA serving
│   ├── routes.ts                     # REST API endpoints & RBAC enforcement
│   ├── security.ts                   # Scrypt hashing, signed cookies & audit logger
│   ├── seed.ts                       # Deterministic institutional dataset seeder
│   └── services.ts                   # Aggregations, alerts & student analytics
├── src/
│   ├── components/                   # AppShell, AcadPulseLogo, TargetScoreCalculator, ModalDialog
│   ├── context/                      # AuthContext & shared filter state
│   ├── lib/                          # API client & PDF/CSV/Excel report exporters
│   └── pages/                        # Dashboards, Directory, Profiles, Attendance, Marks, Analytics, Reports
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Express API and Vite frontend concurrently |
| `npm run typecheck` | Run TypeScript compiler type checking (`tsc --noEmit`) |
| `npm run build` | Build production frontend assets into `dist/` |
| `npm start` | Serve API and built SPA on `PORT` (default `4000`) |
