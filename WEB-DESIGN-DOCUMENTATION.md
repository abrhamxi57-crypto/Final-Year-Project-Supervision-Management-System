# DBU ProjectFlow: Web Design Course Documentation

**Debre Berhan University, School of Computing**

**Course:** Web Design

**Submitted to:** [Instructor name]

**Submission date:** December 25, 2026

| No. | Team member | ID |
| --- | --- | --- |
| 1 | Abrham Zimbelachew | DBU1700610 |
| 2 | Liul Demissie | DBU1700832 |
| 3 | Ribka Gezahegn | DBU1700978 |

## 1. Introduction

DBU ProjectFlow is a full-stack web application for managing undergraduate final-year projects at Debre Berhan University’s **School of Computing**. It brings team formation, team invitations, leadership transfer, proposal review, advisor assignment, weighted milestones, supervision meetings, document uploads, plagiarism checking, conflict-free defense scheduling, rubric evaluation, and reporting into one platform. It serves five departments: **Software Engineering (`SE`)**, **Computer Science (`CS`)**, **Information Science (`IS`)**, **Information Technology (`IT`)**, and **Data Science (`DS`)**.

Every actor across all four roles uses a unified **`DBU170xxxx`** institutional ID format (for example `DBU1700610`), validated on both frontend and backend and stored uniquely on `users.institutional_id` as well as synced to `students.student_number`, `advisors.staff_number`, and `examiners.staff_number`.

## 2. Objectives

- Replace scattered paper-based records with one centralized online platform.
- Give each of the four user roles a dedicated dashboard showing only permitted functions and data.
- Standardize institutional identity using `name@dbu.edu.et` emails and unified `DBU170xxxx` actor IDs across all roles.
- Deliver a consistent, responsive visual identity across light and dark modes on desktop and mobile screens.
- Protect user accounts, uploaded files, project approvals, final grades, and confidential examiner identities.

## 3. Target users

| User | Main tasks on the website |
| --- | --- |
| Student | Form or join a same-department 3–4 student team, send/approve/decline team invitations, transfer team leadership, submit the team for approval, submit proposals/documents/milestones, request Monday–Friday meetings, view feedback, defense logistics, and published results |
| Advisor | Supervise assigned teams, comment on proposals (`UNDER_REVIEW`), review documents and milestones, record Monday–Friday meetings, check external plagiarism reports, monitor project health, and approve or decline defense qualification |
| Department Head | Manage students (active/inactive status, eligibility, bulk CSV import), approve/reject teams and proposals, assign advisors (with workload tracking) and confidential examiners, set formation deadlines and 9-criterion rubric weights, schedule conflict-free defenses, publish/lock final results, view analytics, export CSV/PDF reports, and review audit logs |
| Examiner | Review authorized project dossiers and documents, participate in assigned defenses, submit weighted rubric evaluations, and view evaluation history |

## 4. Site structure

### 4.1 Public pages

Home (`/`), About / Academic Guidelines (`/about`), Login (`/login`), Register (`/register`), Verify Email (`/verify-email`), Forgot Password (`/forgot-password`), and Reset Password (`/reset-password`).

### 4.2 Role portals

| Portal | Pages (exact routes in `src/routes/AppRoutes.jsx`) |
| --- | --- |
| Student (`/student/*`) | Dashboard, Team, Project, Proposal, Milestones, Advisor, Progress, Documents, Feedback, Meetings, Plagiarism, Defense, Evaluation, Notifications, Profile |
| Advisor (`/advisor/*`) | Dashboard, Teams, Proposals, Documents, Feedback, Meetings, Milestones, Progress, Plagiarism, Qualification, Evaluation, Notifications, Profile |
| Department Head (`/admin/*`) | Dashboard, Students, Teams, Projects, Proposals, Advisors, Advisor Assignments, Milestones, Progress, Plagiarism, Examiners, Defenses, Rooms, Evaluations, Analytics, Reports, Audit Logs, Notifications, Settings, Profile |
| Examiner (`/examiner/*`) | Dashboard, Projects, Documents, Defenses, Evaluate, History, Notifications, Profile |

All four portals share **Notifications** and **Profile** pages, plus global search, theme switching, and a collapsible sidebar.

## 5. Visual design

### 5.1 Color palette and typography

Defined as CSS custom properties in `src/index.css` (`.portal-theme` and `.dark .portal-theme`):

| Token / Role | Hex code | Use |
| --- | --- | --- |
| Midnight navy | `#080D28`, `#0C1230`, `#11173B` | Landing page, dark mode canvas, navigation sidebar, and right-hand insight panel |
| Dark elevated / pills | `#151D49`, `#182252` | Floating cards, table headers, and pill controls in dark mode |
| Sky cyan | `#38BDF8` | Accents, highlights, range sliders, and network map arcs |
| Coral red | `#EA5853` (hover `#D44440` / `#F06D68`, gradient to `#DC4449`) | Primary pill action buttons and active highlights |
| Cool light canvas | `#EEF3F8` | Light mode portal background |
| Pale blue surfaces | `#E5EDF6` and `#E3EBF5` | Pill controls, subtle borders, and table header bars in light mode |
| Text colors | `#0F2537` (ink) / `#53658A` (muted) | Light mode typography (`#F8FAFC` / `#98A8D4` in dark mode) |

**Typography:** **Plus Jakarta Sans** for display headings, **Inter** for body text, and **JetBrains Mono** (with `tabular-nums`) for `DBU170xxxx` IDs, project codes, dates, and dashboard metrics.

### 5.2 Landing page

The landing page (`src/pages/public/LandingPage.jsx`) includes seven sections:
1. **3D isometric Hero section** (`HeroSection.jsx`) with scroll-linked transitions and primary sign-in CTAs.
2. **Features grid** (6 cards covering health tracking, reports, School of Computing departments, role portals, BR-06 anonymity, and conflict-free scheduling).
3. **Tilted department network visual** (`AcademicNetworkMap` showcasing SE, CS, IS, IT, and DS connectivity).
4. **Role Perspectives carousel** cycling through Student, Advisor, Coordinator/Department Head, and Examiner workflows.
5. **Portal comparison cards** with filter tabs (`All`, `Academic`, `Governance`).
6. **FAQ accordion** (8 questions covering registration, team size, Google SSO, anonymity, workload, plagiarism, photos, and room scheduling).
7. **Academic Guides row** (4 illustrated workflow cards).

### 5.3 Portal layout

All four role portals use a full-viewport edge-to-edge layout (`w-full min-h-screen`) with no boxed outer margins or backdrop circles:
- A collapsible **midnight-navy sidebar** highlighting the active route with a curved cutout pill (`.sidebar-nav-active`), clean centered `UserAvatar` (no offset outer ring), and subtle dotted network graphic.
- A **top header bar** containing the expanded global search bar (`Ctrl+K` / `Cmd+K`), notification bell popover, stacked live clock chip (`LiveClockChip`: time over date), theme toggle (light/dark), and menu drawer.
- **Unified dashboard layout** across all four roles: a two-row pill control bar above notched ticket-style cards (`.ticket-card-row`) paired beside a dark navy insight panel.

## 6. Responsiveness and accessibility

- Fluid full-width layouts built with **Tailwind CSS 4** across desktop, tablet, and mobile viewports (with responsive slide-out sidebar drawer on smaller screens).
- Light and dark modes toggled at runtime and applied consistently across landing, auth, and portal pages.
- Full `prefers-reduced-motion` support disabling decorative floating/shimmer animations and smooth-scroll motion.
- Semantic ARIA labels, keyboard-accessible modals, and visible focus rings (`:focus-visible`).

## 7. Interactive features

- **Universal institutional IDs & authentication:** Self-registration for all 4 roles restricted to `name@dbu.edu.et` and standardized **`DBU170xxxx`** actor IDs (required for students; auto-assigned `DBU170xxxx` if left blank for advisors, examiners, and department heads, and for new Google SSO logins). Includes email verification (live SMTP/webhook or labeled Demonstration Mode), password reset, and Google University SSO restricted to `@dbu.edu.et`.
- **Profile photo management:** Upload, live preview, replace, and confirmed removal for all 4 roles (**JPG, JPEG, PNG, or WebP up to 5 MB**), displaying the user’s `DBU170xxxx` Institutional ID and initials avatar fallback (`UserAvatar`).
- **Team collaboration workflows:** Same-department 3–4 student teams (`BR-01`), formation deadline checks (`FR-92`), Team Lead invitations with Approve/Decline/Cancel (`FR-89`), atomic leadership transfer (`FR-88`), and Department Head team approval/rejection (`FR-93`).
- **Weighted milestones & progress:** Proposal approval by the Department Head auto-seeds 10 milestones (10% each, first 3 completed = 30%). Student submission and advisor review automatically recalculate project progress (`FR-94`–`FR-98`).
- **Document & plagiarism workflows:** Versioned document uploads (**PDF, DOC, DOCX, PPT, PPTX up to 10 MB**), external plagiarism check tracking with failure alerts (`FR-43`), and Department Head manual fallback reports with optional file attachments (`FR-104`).
- **Conflict-free defense scheduling & rubric evaluation:** Live availability checks prevent room, examiner, supervisor, and duplicate project collisions. Configurable 9-criterion rubric (weights must total 100%, `BR-15`), `A+` (4.0) to `F` (0.0) grade scale, advisor/examiner score weighting, and locked result publication (`FR-99`–`FR-103`).
- **Search, notifications & analytics:** Debounced `Ctrl+K` / `Cmd+K` RBAC-scoped search, notification popover and page (read, mark-all-read, archive, delete), Recharts analytics with multi-filter drill-downs, **CSV and PDF report exports** (`GET /api/reports/export`), cursor spotlight, and scroll progress bar.

## 8. Tools and technologies

Built strictly in **plain JavaScript (`.js` / `.jsx`)** with zero TypeScript:

| Area | Tools & versions (`package.json`) |
| --- | --- |
| Front-end UI & routing | React `19.0.1` (JSX, Hooks), React Router DOM `7.18.7`, Axios `1.21.1` |
| Styling | Tailwind CSS `4.3.3` (`@tailwindcss/vite`) |
| Motion & icons | Motion `12.23.24`, Lenis `1.3.30`, Lucide React `0.546.0` |
| Charts | Recharts `3.11.1` |
| Build tool | Vite `8.3.0` |
| Back-end server | Node.js (ES Modules), Express `4.21.2`, CORS, dotenv, Zod `4.6.7`, Multer `2.5.0` |
| Database & ORM | PostgreSQL (`pg`), Drizzle ORM `0.45.4`, Drizzle Kit `0.31.11` (31 tables, migrations `0000`–`0005`) |
| Auth & SSO | `bcryptjs` `3.0.3`, `jsonwebtoken` `9.0.3`, Firebase `13.4.0` + `firebase-admin` `14.5.1` |
| Report export & tests | Custom pure-JS CSV & PDF 1.4 exporter (`reportExportService.js`), `scripts/check-js.js`, Node `node --test` |

The React front end communicates with the Express REST API over JSON/multipart requests with Bearer JWT tokens; the server enforces business rules and persists data in PostgreSQL via Drizzle ORM.

## 9. Security

- Passwords are stored exclusively as **BCrypt** hashes; deactivated (`INACTIVE`) accounts are blocked on both login and protected requests (`requireAuth`).
- Protected routes and API endpoints enforce **role-based access control** and project/department scoping (`FR-87`); users cannot escalate or modify their own roles via profile updates (`403`).
- Profile photos are validated for extension, MIME type, 5 MB limit, and **actual file magic bytes**, stored under UUID filenames in `uploads/avatars/` (outside Git), served with `X-Content-Type-Options: nosniff`, and protected against cross-user modification (`403`).
- Project documents (10 MB limit) are served only through authenticated, RBAC-checked download endpoints.
- Examiner identities, emails, avatars, and `?examinerId=` filter probes are stripped/blocked for students before the defense (**BR-06**).
- `server.js` applies baseline HTTP security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and production HSTS), a `1mb` JSON payload limit, and a DB-checked `/api/health` endpoint.
- Critical governance actions (approvals, assignments, transfers, evaluations, result publishing, policy edits) are recorded in the immutable `audit_logs` table.

## 10. Testing

Verified build, lint, and automated test results on the current codebase:

| Check | Command | Result |
| --- | --- | --- |
| JavaScript/JSX syntax check | `npm run lint` | 92 plain JS/JSX files verified cleanly |
| Production build | `npm run build` | Successful (2,797 modules) |
| Unit tests | `node --test src/utils/domainRules.test.js` | 16 passed, 0 failed |
| Integration tests (live PostgreSQL) | `node --test src/server/integration.test.js` | 11 passed, 0 failed |

## 11. Conclusion

DBU ProjectFlow applies modern web design principles to the real final-year project supervision workflow of Debre Berhan University’s School of Computing. It combines a unified navy/sky/coral visual system, standardized `DBU170xxxx` actor identity across all roles, responsive role-based navigation, accessibility support, and strong security controls with a tested Node.js/Express backend and PostgreSQL database. Next steps for evaluation include usability testing with students, advisors, department heads, and examiners, plus configuring institutional SMTP and plagiarism API credentials for live campus deployment.
