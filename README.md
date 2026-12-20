# DBU ProjectFlow — Debre Berhan University Final-Year Project Supervision System

A full-stack university web application at **Debre Berhan University** managing undergraduate final-year projects (teams of **3–4 students**) across their complete lifecycle: team formation, proposal review and revision history, departmental advisor assignment and credit-hour workload monitoring, weekly supervision meetings, secure document versioning, plagiarism checking, advisor defense qualification, confidential examiner assignment, conflict-free defense scheduling, final rubric evaluation, reporting, and audit logging.

> **Runtime Note:** In this environment, the application runs as a full-stack **React (JavaScript + JSX) + Tailwind CSS + Express + Drizzle ORM + PostgreSQL** system with **Firebase Authentication (Google SSO)** and **BCrypt + JWT** university role accounts.

---

## Core Business Rules Implemented

- **BR-01 (Team Size):** Strictly enforces 3–4 unique undergraduate students per team on both frontend and backend (`src/utils/domainRules.js` + `POST /api/teams`).
- **BR-02 (Project Scope):** Undergraduate team-based Final-Year Projects only (no individual thesis track).
- **BR-03 (Advisor Assignment):** Restricted exclusively to the Department Head (`DEPARTMENT_HEAD` role).
- **BR-04 (Advisor Workload):** Configurable credit-hour workload combining lecture teaching hours and supervised team equivalents (`workload_credit_hours_per_team`, `workload_max_combined_credits`).
- **BR-05 (Supervision Meetings):** Restricted to Monday–Friday with configurable 30-minute weekly duration guidance.
- **BR-06 (Examiner Anonymity):** Examiner identities are redacted server-side (`sanitizeDefenseForRole`) on all `STUDENT` API responses and notifications prior to defense.
- **BR-07 (Proposal Rejection History):** Preserves all rejected proposal versions and comments while teams submit revised titles.
- **BR-08 (Defense Qualification):** Advisors mark projects `PENDING`, `QUALIFIED`, or `NOT_QUALIFIED`. Only `QUALIFIED` projects can be assigned examiners or scheduled for defense.
- **BR-09 (Plagiarism Module):** Pluggable originality check interface storing document label, check date, similarity %, computed status, report reference, provider, and student visibility flag.
- **BR-10 & Scheduling Conflict Detection:** Supports `IN_PERSON` (room required) and `ONLINE` (HTTPS meeting URL required) modes while rejecting overlapping room bookings and simultaneous examiner assignments.

---

## User Accounts & Registration

No default or seeded demo user accounts are created automatically. Only institutional reference data (the 5 School of Computing departments, 3 defense rooms, and runtime policy settings) is initialized automatically.

- **All Four Roles (`Student`, `Advisor`, `Examiner`, `Department Head`):** Self-register directly at `/register` using a valid `name@dbu.edu.et` institutional email address and complete email verification (`/verify-email`, using live SMTP/webhook delivery if configured or clearly labeled Demonstration Mode otherwise).
- **Google University SSO:** Supported on `/login` via Firebase Authentication (restricted strictly to `name@dbu.edu.et` Google accounts).

---

## Stakeholder Clarification Registry (`TODO — Requires stakeholder clarification`)

All unconfirmed institutional policies are stored as runtime-editable rows in `system_settings` (manageable via **Admin → Settings & Policies**):

1. Exact university plagiarism similarity threshold (`plagiarism_max_threshold_percent`)
2. Remediation workflow when an advisor marks a team `NOT_QUALIFIED` (`not_qualified_remediation_policy`)
3. Exact advisor workload credit-hour formula & overload threshold (`workload_credit_hours_per_team`, `workload_max_combined_credits`)
4. Examiner assignment authority (`examiner_assignment_authority`)
5. Maximum projects per examiner per term (`examiner_max_projects_per_term`)
6. Standard defense duration and daily defense cap (`default_defense_duration_minutes`, `max_defenses_per_day`)
7. Post-defense examiner identity reveal to students (`reveal_examiner_after_defense`)
8. Exact evaluation criteria and grading weights (`evaluation_weights_json`)
9. Failed defense retake/deferral policy (`failed_defense_policy`)
10. Team member modification and post-approval title change policies (`allow_team_member_changes`, `allow_title_change_after_approval`)
11. Approved online defense video platform (`approved_online_defense_platform`)

---

## Advanced Features Documentation

### 1. Early Warning System

- **Service:** `src/server/services/projectHealthService.js` + pure engine `evaluateProjectHealth()` in `src/utils/domainRules.js`.
- **Analyzed Risk Factors:** Overdue milestones, approaching deadlines, missed/severely late milestones, supervision meeting inactivity (`> no_meeting_warning_days`), document submission inactivity (`> no_submission_warning_days`), stagnant progress (`> no_progress_warning_days`), proposals awaiting review too long, open revision requests, and impending defense dates without qualification clearance.
- **Risk Levels:** `LOW` (On Track), `MEDIUM` (Needs Attention), `HIGH` (At Risk), `CRITICAL` (Immediate Intervention).
- **Configurability:** Factor weights (`project_risk_weights_json`), thresholds (`project_risk_thresholds_json`), and inactivity day limits are configurable at runtime in `system_settings`.

### 2. Automated Deadline Management

- **Service:** `src/server/services/deadlineService.js` + `computeMilestoneDeadlineState()` in `src/utils/domainRules.js`.
- **Tracked Stages:** `PROPOSAL_SUBMISSION`, `PROPOSAL_REVISION`, `LITERATURE_REVIEW`, `METHODOLOGY`, `IMPLEMENTATION`, `TESTING`, `FINAL_REPORT`, `FINAL_SUBMISSION`, and `DEFENSE`.
- **Dynamic Computation:** `daysRemaining`, `isOverdue`, `isDueSoon`, and `deadlineStatus` (`UPCOMING | DUE_SOON | OVERDUE | COMPLETED`) are computed dynamically from `dueDate` and `completedAt` rather than stored redundantly.
- **Warning Periods & Alert Dedupe:** Warning tiers (`deadline_warning_days` = 7, `urgent_deadline_warning_days` = 3, `final_deadline_warning_days` = 1) trigger idempotent alerts via database-enforced `(user_id, dedupe_key)` uniqueness so repeated daily sweeps (`src/server/services/scheduler.js`) never generate duplicate notifications.

### 3. Notification Center

- **UI & API:** Header `NotificationBellPopover` + `/notifications` full activity feed (`GET /api/notifications`, `PATCH /api/notifications/:id/read`, `PATCH /api/notifications/read-all`, `PATCH /api/notifications/:id/archive`, `DELETE /api/notifications/:id`).
- **Entity Deep-Linking:** Stores `relatedEntityType` and `relatedEntityId` (`project`, `proposal`, `milestone`, `document`, `meeting`, `defense`) to route each role directly to the relevant workspace.

### 4. Defense Scheduling Engine

- **Conflict Detection:** Validates qualification (`BR-08`), mode requirements (`BR-10`), **room availability**, **panel examiner availability**, **project double-booking**, and **supervisor/advisor simultaneous defense conflicts** across `POST /api/defenses`, `PUT /api/defenses/:id`, and `GET /api/defenses/availability`.
- **Configurable Slot Duration:** `default_defense_duration_minutes` (configurable in Settings) automatically calculates defense slot end times.
- **Timetable UI:** Supports chronological timetable and tabular views with filtering by Date, Department, Room, Examiner, Supervisor, and Mode.

### 5. Anonymous Examiner Assignment (BR-06)

- **Centralized Authorization:** `canViewExaminerIdentity()` (`src/utils/domainRules.js` + `src/server/services/projectAccess.js`).
- **Visibility Matrix:** Department Head (`CAN_VIEW_EXAMINER`), Examiner (`CAN_VIEW_OWN_ASSIGNMENT`), Supervisor (`supervisor_can_view_examiner` policy, default `false`), Student (`CANNOT_VIEW_EXAMINER`).
- **Server-Side Enforcement:** Examiner names, emails, and filter probes (`?examinerId=`) are stripped/blocked on `/api/defenses`, `/api/defenses/schedule`, `/api/evaluations`, `/api/feedback`, `/api/examiners`, `/api/search`, and student notifications.

### 6. Department Analytics

- **Service & Endpoint:** `src/server/services/analyticsService.js` (`GET /api/analytics/department`, `GET /api/analytics/project-health`).
- **Capabilities:** Indexed PostgreSQL projections and 8-dimensional filtering (Academic Year, Semester, Department, Program, Status, Supervisor, Project Health, Defense Status) driving stage breakdowns, early-warning health distributions, supervisor workload utilization, completion rate trends, and cross-department comparisons.

### 7. Global Search

- **Service & Endpoint:** `src/server/services/searchService.js` (`GET /api/search?q=&type=&page=&limit=`).
- **Features:** Debounced `Ctrl+K` / `Cmd+K` command search modal, case-insensitive partial matching across projects, students, supervisors, teams, milestones, documents, meetings, and defenses, relevance ranking, entity-type filtering, pagination, and strict RBAC entity scoping before ranking/pagination.

---

## REST API Overview

- `GET /api/public/overview`, `GET /api/public/departments` — Institutional metrics & School of Computing departments (no PII)
- `POST /api/auth/register`, `POST /api/auth/verify-email`, `POST /api/auth/resend-verification`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `PUT /api/auth/profile`
- `GET /api/dashboard/summary`
- `GET/POST /api/students`, `GET/POST /api/teams`, `GET /api/projects`, `PUT /api/projects/:id/status`
- `GET /api/projects/health`, `GET /api/projects/at-risk`, `GET /api/projects/:id/health`, `POST /api/projects/health/recalculate`
- `GET /api/deadlines/upcoming`, `GET /api/deadlines/overdue`, `GET/POST /api/milestones`, `PUT /api/milestones/:id`, `PATCH /api/milestones/:id/complete`
- `GET/POST /api/proposals`, `PUT /api/proposals/:id/status`
- `GET /api/advisors/workload`, `POST /api/advisors`, `POST /api/advisor-assignments`
- `GET/POST /api/documents`, `PUT /api/documents/:id/review`, `GET /api/documents/:versionId/download`
- `GET/POST /api/feedback`, `GET/POST /api/meetings`, `GET/POST /api/progress`
- `GET/POST /api/plagiarism-checks`, `POST /api/defense-qualification`
- `GET/POST /api/examiners`, `POST /api/examiners/assign`
- `GET/POST /api/rooms`, `GET/POST /api/defenses`, `PUT /api/defenses/:id`, `GET /api/defenses/schedule`, `GET /api/defenses/availability`, `GET /api/defenses/:id/availability`, `PUT /api/defenses/:id/status`
- `GET/POST /api/evaluations`
- `GET /api/notifications`, `PUT/PATCH /api/notifications/:id/read`, `PUT/PATCH /api/notifications/read-all`, `PATCH /api/notifications/:id/archive`, `DELETE /api/notifications/:id`
- `GET /api/analytics/department`, `GET /api/analytics/project-health`
- `GET /api/search?q=&type=&page=&limit=`
- `GET /api/reports`, `GET /api/audit-logs`, `GET/PUT /api/settings`

---

## Security Controls

- **Authentication:** Firebase Auth ID Token verification (`firebase-admin`) and `bcryptjs` + JWT verification (`jsonwebtoken`) via `Authorization: Bearer` tokens stored strictly in React memory (never `localStorage`).
- **Authorization:** Server-side `requireAuth`, `requireRole`, `getAccessibleProjectIds`, and centralized `canViewExaminerIdentity` enforcement on every protected route.
- **SQL Safety:** 100% parameterized queries via Drizzle ORM against PostgreSQL.
- **Secure File Storage:** Multipart upload validation (`.pdf`, `.doc`, `.docx`, `.ppt`, `.pptx`, 10 MB cap), UUID stored filenames confined with `path.resolve` + trailing separator boundary check, and authenticated RBAC download streaming.
- **Audit Logging:** Every critical governance transition writes an immutable record to `audit_logs`.

---

## Local Setup & Commands

```bash
# Install dependencies
npm install

# Configure environment variables (copy .env.example to .env)
cp .env.example .env

# Push Drizzle schema / verify PostgreSQL migrations (additive auto-upgrade also runs on server start)
npm run db:push

# Run unit & API integration tests
npm test

# Verify JavaScript/JSX syntax and build
npm run lint
npm run build

# Start development server (Express API + Vite on port 3000)
npm run dev

# Start production server
npm start
```
