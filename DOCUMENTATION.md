# DBU ProjectFlow — System Documentation

**Final-Year Project Supervision Management System**  
**Institution:** Debre Berhan University — School of Computing  
**Departments Covered:** Software Engineering (`SE`), Computer Science (`CS`), Information Science (`IS`), Information Technology (`IT`), and Data Science (`DS`)  
**Language Policy:** Plain JavaScript (`.js` / `.jsx`) only across frontend, backend, database tooling, and tests (no TypeScript).

---

## 1. System Overview

**DBU ProjectFlow** is a full-stack web platform that digitizes the entire undergraduate final-year project lifecycle for teams of **3–4 students** across the School of Computing:

1. **Account Self-Registration & Authentication** (`name@dbu.edu.et` validation, email verification, password reset, Google SSO restricted to `@dbu.edu.et`).
2. **Team Formation & Proposal Submission** (versioned proposals with preserved rejection/revision history).
3. **Advisor Assignment & Workload Balancing** (Department Coordinator allocates advisors using lecture + supervision credit-hour formulas).
4. **Weekly Supervision, Documents & Milestones** (Monday–Friday meeting logs, versioned document uploads, deadline states, and automated early-warning risk scoring).
5. **Originality Checking & Defense Qualification** (external similarity check tracking + formal advisor clearance prior to defense).
6. **Conflict-Free Defense Scheduling & Anonymous Evaluation** (room, examiner, and supervisor conflict prevention + pre-defense examiner anonymity under **BR-06**).
7. **Analytics, Global Search, Reports & Audit Trail** (department dashboards, RBAC-scoped `Ctrl+K` search, and immutable governance logging).

> **Zero Demo Accounts Policy:** Only reference infrastructure (5 School of Computing departments, 3 defense rooms, and runtime `system_settings`) is initialized automatically by `src/db/seed.js`. No seeded user accounts or default passwords are created.

---

## 2. Technology Stack & Architecture

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19 (`.jsx`, Hooks), React Router DOM 7, Vite 8, Tailwind CSS 4, Motion (`motion/react`), Recharts 3, Lenis smooth scroll, Lucide React icons |
| **Backend** | Node.js (ES Modules), Express 4, Zod 4 validation, Multer 2 multipart uploads, CORS, dotenv |
| **Database & ORM** | PostgreSQL (`pg`), Drizzle ORM 0.45, Drizzle Kit 0.31 SQL migrations |
| **Authentication & Security** | `bcryptjs` password hashing, `jsonwebtoken` (JWT Bearer tokens held in React memory), Firebase Auth + `firebase-admin` (Google SSO restricted to `@dbu.edu.et`) |
| **Testing & Verification** | Node built-in test runner (`node --test`), `scripts/check-js.js` (plain JS/JSX linter) |

### High-Level Architecture

```mermaid
flowchart LR
    Client["React 19 SPA (Vite + Tailwind CSS)"] -->|"REST API + JWT Bearer"| Express["Express 4 API Server (server.js)"]
    Client -->|"Google SSO (@dbu.edu.et)"| Firebase["Firebase Authentication"]
    Express -->|"Verify ID Token"| FirebaseAdmin["firebase-admin"]
    Express -->|"Parameterized Queries"| Drizzle["Drizzle ORM"]
    Drizzle --> PG[("PostgreSQL Database")]
    Express -->|"Validated UUID Files"| Uploads["Local Storage (uploads/)"]
    Express -->|"Email Verification & Reset"| EmailSvc["SMTP / Webhook or Demo Mode"]
```

---

## 3. User Roles & Characteristics

| Role Key | Portal Base | Primary Responsibilities |
| --- | --- | --- |
| `STUDENT` | `/student/*` | Form/join 3–4 student team, submit proposals and versioned documents, request supervision meetings, monitor progress/deadlines/feedback, view defense logistics and permitted evaluations (examiner identity redacted pre-defense). |
| `ADVISOR` | `/advisor/*` | View assigned teams only, review proposals and documents, provide feedback, schedule/record Monday–Friday supervision meetings, review external plagiarism reports, monitor progress/health, and approve/decline defense qualification. |
| `DEPARTMENT_HEAD` | `/admin/*` | Manage college project activities, view students/teams/projects, assign advisors within workload limits, assign confidential examiners, schedule conflict-free defense rooms/slots, monitor analytics, generate reports, inspect audit logs, and edit runtime policy settings. |
| `EXAMINER` | `/examiner/*` | Access assigned project dossiers only, review authorized documents, participate in scheduled defenses, record weighted scores/comments, and submit official evaluations (identity protected from students prior to defense). |

---

## 4. Business Rules & Constraints

| Rule | Description & Enforcement |
| --- | --- |
| **BR-01 (Team Size)** | Each team must contain **3 to 4 unique students** (`src/utils/domainRules.js` + `POST /api/teams`). |
| **BR-02 (Project Scope)** | Undergraduate team-based Final-Year Projects across the single initial college (**School of Computing**, 5 departments). |
| **BR-03 (Advisor Assignment)** | Performed exclusively by `DEPARTMENT_HEAD` via `POST /api/advisor-assignments`. |
| **BR-04 (Advisor Workload)** | Combines lecture teaching credit hours and supervision credit equivalents (`workload_credit_hours_per_team`, `workload_max_combined_credits`). |
| **BR-05 (Supervision Meetings)** | Restricted to **Monday–Friday** with configurable 30-minute weekly session guidance. |
| **BR-06 (Examiner Anonymity)** | Centralized in `canViewExaminerIdentity()`. Examiner names, emails, avatars, and `?examinerId=` filter probes are redacted/blocked for `STUDENT` callers prior to defense across defenses, evaluations, feedback, notifications, and search. |
| **BR-07 (Proposal History)** | Rejected proposals and review comments remain preserved when teams submit new versions. |
| **BR-08 (Defense Qualification)** | Advisors set `PENDING`, `QUALIFIED`, or `NOT_QUALIFIED`. Only `QUALIFIED` projects can be assigned examiners or scheduled for defense. |
| **BR-09 (External Plagiarism)** | Records document label, check date, similarity %, status, report reference, recognized external provider, and student visibility toggle. |
| **BR-10 (Defense Modes & Conflicts)** | `IN_PERSON` requires a room; `ONLINE` requires an HTTPS meeting link. Rejects room double-booking, examiner overlap, duplicate project slots, and supervisor simultaneous defense conflicts. |
| **Audit Logging** | Critical governance actions write immutable records to `audit_logs`. |

---

## 5. Authentication, Registration & Profile Photos

### Registration & Sign-In Flow

- **Direct Self-Registration (`/register`):** All four roles (`STUDENT`, `ADVISOR`, `EXAMINER`, `DEPARTMENT_HEAD`) register directly **without an invitation code**.
  - Required fields: Full name, institutional email (`name@dbu.edu.et`), password, confirm password, role (plus student ID for students, optional staff ID for advisors/examiners).
  - Institutional email regex enforced on **both** frontend and backend; duplicate emails are rejected.
  - Passwords hashed with **BCrypt** (`bcryptjs`).
- **Email Verification (`/verify-email`):** Uses live SMTP/webhook delivery when configured, or a clearly labeled **Demonstration Mode** verification flow. Login returns `EMAIL_NOT_VERIFIED` until verified, surfacing a direct link to complete verification.
- **Password Reset (`/forgot-password`, `/reset-password`):** Time-limited hashed reset tokens stored in `password_reset_tokens`.
- **Google University SSO (`/login`):** Firebase Authentication popup with `hd: 'dbu.edu.et'` and strict backend domain verification; non-`@dbu.edu.et` Google accounts are rejected.
- **Role Immutability & RBAC:** `PUT /api/auth/profile` rejects role/protected field changes with `403`. Every protected backend route enforces `requireAuth`, `requireRole`, and project-level scoping.

```mermaid
sequenceDiagram
    participant U as User
    participant FE as React App
    participant API as Express API
    participant DB as PostgreSQL

    U->>FE: Register (name@dbu.edu.et, role, password)
    FE->>API: POST /api/auth/register
    API->>DB: Insert user (BCrypt hash, emailVerified=false) + verification token
    API-->>FE: 201 Created (+ Demo verification notice if SMTP unconfigured)
    U->>FE: Open /verify-email token
    FE->>API: POST /api/auth/verify-email
    API->>DB: Mark emailVerified=true
    U->>FE: Sign In
    FE->>API: POST /api/auth/login
    API-->>FE: JWT Bearer token + user profile
    FE->>FE: Redirect to role dashboard (/student, /advisor, /admin, /examiner)
```

### Profile Photo Upload & Management

- Available to **all 4 roles** on `ProfilePage.jsx` (`/student/profile`, `/advisor/profile`, `/admin/profile`, `/examiner/profile`).
- Supports **JPG, JPEG, PNG, and WebP** up to **5 MB** with pre-save image preview, replace flow, and confirmed removal.
- Backend validation (`src/server/services/avatarStorageService.js`) inspects file extension, MIME type, size limit, and **actual image magic bytes**.
- Stored on disk under `uploads/avatars/` using unique UUID filenames; served safely via `GET /api/avatars/:filename` with `X-Content-Type-Options: nosniff`.
- Only URL/storage references are saved in `users.avatar_url` and `users.avatar_storage_key`.
- Cross-user modification via `/api/users/:userId/avatar` is blocked with `403`. Replaced/deleted files are cleaned up safely.
- Displayed across the sidebar, headers, profile page, and user cards — falling back to clean initials avatars (`UserAvatar`). Examiner avatars remain redacted for students under **BR-06**.

---

## 6. Core Modules & Advanced Features

- **Early Warning System (`projectHealthService.js` + `evaluateProjectHealth()`):** Tracks overdue/upcoming milestones, meeting inactivity, document inactivity, stagnant progress, unreviewed proposals, open revisions, and approaching unqualified defenses. Classifies projects as `LOW`, `MEDIUM`, `HIGH`, or `CRITICAL` using runtime-configurable weights and thresholds.
- **Automated Deadline Management (`deadlineService.js` + `computeMilestoneDeadlineState()`):** Dynamically computes `daysRemaining`, `isOverdue`, `isDueSoon`, and `deadlineStatus` (`UPCOMING | DUE_SOON | DUE_TODAY | OVERDUE | COMPLETED`). Daily sweeps (`scheduler.js`) emit deduplicated notifications keyed by `(user_id, dedupe_key)`.
- **Notification Center:** Header `NotificationBellPopover` + full activity page with read, mark-all-read, archive, delete, and entity deep-linking.
- **Defense Scheduling Engine:** Checks room availability, examiner availability, supervisor conflicts, and duplicate project slots across `POST /api/defenses`, `PUT /api/defenses/:id`, and `GET /api/defenses/availability`.
- **Department Analytics (`analyticsService.js`):** 8-dimensional filtering across academic year, semester, department, program, status, supervisor, project health, and defense status.
- **Global Search (`searchService.js`):** Debounced `Ctrl+K` / `Cmd+K` search across projects, students, supervisors, teams, milestones, documents, meetings, and defenses with RBAC scoping applied before ranking and pagination.

---

## 7. Frontend Route Map (`src/routes/AppRoutes.jsx`)

- **Public:** `/` (Landing), `/about` (Academic Guidelines), `/login`, `/register`, `/verify-email`, `/forgot-password`, `/reset-password`
- **Student (`/student`):** `dashboard`, `team`, `project`, `proposal`, `milestones`, `advisor`, `progress`, `documents`, `feedback`, `meetings`, `plagiarism`, `defense`, `evaluation`, `notifications`, `profile`
- **Advisor (`/advisor`):** `dashboard`, `teams`, `proposals`, `documents`, `feedback`, `meetings`, `milestones`, `progress`, `plagiarism`, `qualification`, `evaluation`, `notifications`, `profile`
- **Department Head (`/admin`):** `dashboard`, `students`, `teams`, `projects`, `proposals`, `advisors`, `advisor-assignments`, `milestones`, `progress`, `plagiarism`, `examiners`, `defenses`, `rooms`, `evaluations`, `analytics`, `reports`, `audit-logs`, `notifications`, `settings`, `profile`
- **Examiner (`/examiner`):** `dashboard`, `projects`, `documents`, `defenses`, `evaluate`, `history`, `notifications`, `profile`

---

## 8. REST API Reference (`/api`)

All endpoints except `/api/health`, `/api/public/*`, and public auth flows require `Authorization: Bearer <token>`.

### System, Public & Auth (`authRoutes.js`, `index.js`)
- `GET /health`
- `GET /public/overview`, `GET /public/departments`
- `POST /auth/register`, `POST /auth/verify-email`, `POST /auth/resend-verification`
- `POST /auth/forgot-password`, `POST /auth/reset-password`
- `POST /auth/login`, `POST /auth/logout`, `GET /auth/session`, `GET /auth/me`, `PUT /auth/profile`
- `POST /auth/avatar`, `DELETE /auth/avatar`
- `POST /users/:userId/avatar`, `DELETE /users/:userId/avatar` (self only; `403` cross-user)
- `GET /avatars/:filename`

### Academic, Teams & Advisors (`academicRoutes.js`)
- `GET /departments`
- `GET/POST /students`, `GET /students/unassigned`
- `GET/POST /teams`, `GET /teams/open`, `POST /teams/:id/join`
- `GET /projects`, `PUT /projects/:id/status`
- `GET/POST /proposals`, `PUT /proposals/:id/status`
- `GET /advisors/workload`, `POST /advisors`, `POST /advisor-assignments`

### Supervision & Qualification (`supervisionRoutes.js`)
- `GET/POST /documents`, `GET /documents/:versionId/download`, `PUT /documents/:id/review`
- `GET/POST /feedback`
- `GET/POST /meetings`, `PATCH /meetings/:id/status`
- `GET/POST /progress`
- `GET/POST /plagiarism-checks`, `POST /plagiarism-checks/:id/notify`
- `POST /defense-qualification`

### Health & Deadlines (`healthAndDeadlineRoutes.js`)
- `GET /projects/health`, `GET /projects/at-risk`, `GET /projects/:id/health`, `POST /projects/health/recalculate`
- `GET /deadlines/upcoming`, `GET /deadlines/overdue`
- `GET/POST /milestones`, `PUT /milestones/:id`, `PATCH /milestones/:id/complete`

### Defenses, Evaluations, Notifications & Admin (`defenseAndAdminRoutes.js`)
- `GET /dashboard/summary`
- `GET/POST /examiners`, `POST /examiners/assign`
- `GET/POST /rooms`
- `GET/POST /defenses`, `GET /defenses/schedule`, `GET /defenses/availability`, `GET /defenses/:id/availability`, `PUT /defenses/:id`, `PUT /defenses/:id/status`
- `GET/POST /evaluations`
- `GET /notifications`, `PUT/PATCH /notifications/:id/read`, `PUT/PATCH /notifications/read-all`, `PATCH /notifications/:id/archive`, `DELETE /notifications/:id`
- `GET /reports`, `GET /audit-logs`, `GET/PUT /settings`

### Analytics & Search (`analyticsAndSearchRoutes.js`)
- `GET /analytics/department`, `GET /analytics/project-health`
- `GET /search?q=&type=&page=&limit=`

---

## 9. Database Schema (`src/db/schema.js`)

PostgreSQL schema managed with Drizzle ORM and SQL migrations in `drizzle/`:

- **Core Identity & Reference:** `departments`, `users`, `email_verification_tokens`, `password_reset_tokens`, `students`, `advisors`, `examiners`
- **Teams & Projects:** `project_teams`, `team_members`, `projects`, `proposals`, `advisor_assignments`
- **Supervision & Deliverables:** `project_documents`, `document_versions`, `feedback`, `supervision_meetings`, `progress_records`, `plagiarism_checks`
- **Defense & Grading:** `defense_rooms`, `defenses`, `examiner_assignments`, `evaluations`
- **Monitoring & Governance:** `notifications`, `project_milestones`, `project_risk_assessments`, `audit_logs`, `system_settings`
- **Legacy Unused Table:** `department_head_invitations` (kept in schema/migration history solely to avoid breaking Drizzle migration lineage; unused by the application).

---

## 10. Repository Structure

```text
.
├── drizzle/                      # SQL migrations & Drizzle journal
├── public/                       # Static assets (dbu-logo.png)
├── scripts/check-js.js           # Plain JavaScript/JSX verification script
├── server.js                     # Express API + Vite dev/prod server entry
├── src/
│   ├── components/
│   │   ├── 3d/                   # AmbientScene, DataVisual3D, ProjectLifecycle3D, ProjectNetwork, StateVisuals
│   │   ├── auth/                 # AuthSplitShell (shared login/register/reset layout)
│   │   ├── landing/              # HeroSection (3D isometric showcase)
│   │   ├── motion/               # LiquidReveal, PageLoader, Primitives (Reveal, MagneticButton, LiveClockChip), Scene3D
│   │   ├── navigation/           # Navbar, Footer, NavMenuOverlay
│   │   ├── shared/               # GlobalSearchBar, NotificationBellPopover, ProjectHealthWidgets, UnifiedDashboardShell
│   │   ├── visuals/              # SilkRibbonCanvas
│   │   └── ui.jsx                # BrandMark, UserAvatar, StatusLabel, Modal, EmptyState, AlertBanner
│   ├── constants/media.js        # Curated visual asset definitions
│   ├── context/                  # AuthContext, ThemeContext, SmoothScrollContext
│   ├── db/                       # index, schema, ensureSchema, seed, users, drizzle.config
│   ├── layouts/                  # PublicLayout, PortalLayout
│   ├── lib/                      # firebase.js, firebase-admin.js
│   ├── pages/
│   │   ├── public/               # Landing, About, Login, Register, VerifyEmail, ForgotPassword, ResetPassword
│   │   ├── student/              # StudentDashboard, StudentTeamProjectPages
│   │   ├── advisor/              # AdvisorDashboard, AdvisorWorkflowPages
│   │   ├── examiner/             # ExaminerDashboard, ExaminerWorkflowPages
│   │   ├── admin/                # AdminDashboard, People/Teams, Advisors/Examiners, Defenses/Rooms, Analytics, Reports/Settings
│   │   └── shared/               # Documents, Evaluations, Feedback, Meetings, MilestonesHealth, Notifications, Plagiarism, Profile, Progress
│   ├── routes/AppRoutes.jsx      # Lazy-loaded role-guarded routing
│   ├── server/
│   │   ├── middleware/auth.js    # JWT / Firebase verification & RBAC guards
│   │   ├── routes/               # 6 modular route groups + index.js
│   │   ├── services/             # analytics, auditAndNotify, avatarStorage, deadline, emailDelivery, plagiarism, projectAccess, projectHealth, scheduler, search
│   │   └── integration.test.js   # Live PostgreSQL API integration suite
│   ├── services/apiClient.js     # Axios client with Bearer token injection
│   └── utils/                    # domainRules.js, domainRules.test.js, navigationHelpers.js
├── index.html
├── package.json
└── vite.config.js
```

---

## 11. Design System Overview

- **Landing Page (`PublicLayout`, `LandingPage`, `HeroSection`):** Midnight navy (`#080d28` / `#11173b`) showcase with scroll-linked 3D isometric transitions, glowing sky-cyan (`#38bdf8`) and coral-red (`#ea5853`) accents, Features grid, tilted 3D department network tablet, Role Perspectives carousel, Portal comparison cards, FAQ accordion, and Academic Guides row.
- **Unified Full-Width Portal & Auth Shell (`PortalLayout`, `AuthSplitShell`, `UnifiedDashboardShell`):**
  - Full-viewport edge-to-edge layout (`w-full min-h-screen`) with no outer boxed margins or backdrop circles.
  - Same landing palette applied consistently: midnight-navy sidebar & insight panel (`#11173b` / `#080d28`), soft cool light canvas (`#eef3f8` / dark `#080d28`), pill controls (`#e5edf6` / dark `#182252`), electric sky (`#38bdf8`), and coral-red primary CTAs (`#ea5853`).
  - Clean centered `UserAvatar` (no offset outer SVG ring), curved cutout active sidebar pill (`.sidebar-nav-active`), stacked `LiveClockChip` (time over date) giving expanded width to `GlobalSearchBar`, and identical **2-row control bar → notched ticket cards + dark insight panel** structure across all 4 dashboards.
- **Accessibility:** Honors `prefers-reduced-motion`, semantic ARIA attributes, visible focus rings, and both light and dark modes.

---

## 12. Environment Variables, Commands & Testing

### Required `.env` Keys *(do not commit `.env`)*

```text
SQL_HOST
SQL_DB_NAME
SQL_USER
SQL_PASSWORD
SQL_ADMIN_USER
SQL_ADMIN_PASSWORD
```

*(Optional SMTP/webhook variables can be configured for live email verification and password reset; otherwise the app runs in labeled Demonstration Mode.)*

### NPM Scripts

| Command | Purpose |
| --- | --- |
| `npm install` | Install dependencies |
| `npm run db:push` | Push Drizzle schema to PostgreSQL |
| `npm run db:generate` | Generate SQL migration from `src/db/schema.js` |
| `npm run dev` | Start Express API + Vite dev server (`node server.js`, port `3000`) |
| `npm run build` | Build production frontend into `dist/` |
| `npm start` | Run production server (`NODE_ENV=production node server.js`) |
| `npm run lint` | Verify plain JavaScript/JSX syntax (`node scripts/check-js.js`) |
| `npm test` | Run unit & PostgreSQL integration tests |

### Verification Status

- **Plain JS/JSX Lint (`npm run lint`):** `Verified 91 plain JavaScript/JSX files cleanly.`
- **Frontend Build (`npm run build`):** `✓ 2797 modules transformed.`
- **Unit Tests (`node --test src/utils/domainRules.test.js`):** `14 pass, 0 fail` (BR-01, BR-04, BR-05, BR-06, BR-08/BR-10, workflow transitions, plagiarism, deadlines, early warning, scheduling engine, external plagiarism, institutional auth rules, profile photo validation).
- **Integration Tests (`node --test src/server/integration.test.js`):** `8 pass, 0 fail` against live PostgreSQL (notifications, BR-06 anonymity, defense conflicts, analytics & search, role constraints, self-registration/RBAC without invitation code, Google SSO `@dbu.edu.et` restriction, and 4-role profile photo security). *Re-run after any backend/DB edits.*

---

## 13. Team Git Workflow

- **Repository:** `https://github.com/abrhamxi57-crypto/Final-Year-Project-Supervision-Management-System.git`
- **Ignored Paths (`.gitignore`):** `node_modules/`, `build/`, `dist/`, `coverage/`, `uploads/`, `.DS_Store`, `*.log`, `.env*` (except `.env.example`).
- **Branching Strategy:** Shared base configs on `main`, with 3 conflict-free feature branches owning disjoint file sets:
  - `feat/auth-and-database` — Database migrations, auth, SSO, email delivery, profile photos, login/register UI
  - `feat/ui-3d-and-admin` — Landing showcase, 3D visuals, navigation, shared widgets (`UnifiedDashboardShell.jsx`), Department Head pages
  - `feat/portals-and-workflows` — Student/Advisor/Examiner dashboards, shared project workspaces, domain APIs/services, automated tests
- Always share `.env` values privately outside Git and pull/rebase (`git pull --rebase origin main`) before pushing updates.
