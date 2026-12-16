# Mindspire University — Public Website & Staff CMS

Mindspire University is a full-stack public university website and two-role editorial Content Management System (CMS). Visitors explore the school's teaching method, academic degree programs, campus life, interactive student portfolio, admissions contact details, private inquiry form, and full-length campus announcements. Staff manage homepage revisions, additional program courses, rich-text announcements, media uploads, private family inquiries, and versioned history through an explicit **Draft → Review → Approve → Publish** workflow.

---

## Tech Stack

- **Framework & Language:** Next.js 16 (App Router, Turbopack), React 19, TypeScript 5
- **Styling & Typography:** Tailwind CSS v4, Plus Jakarta Sans & Inter (`next/font/google`)
- **Database & ORM:** PostgreSQL 18.7, Prisma 7 (`@prisma/adapter-pg`, `pg`) with database-level immutability triggers for frozen revisions
- **Authentication & Access Control:** Better Auth (database-backed sessions, hashed passwords, origin checks, persistent rate limiting, server-enforced two-role permissions)
- **Rich Text & Media Processing:** TipTap v3 (formatted announcement bodies with headings, alignment, lists, blockquotes, and embedded images), `sanitize-html` (strict HTML allowlist), Sharp (byte/dimension validation, metadata stripping, WebP derivative storage)
- **Testing & Quality:** ESLint 10, TypeScript `tsc`, Vitest, Testing Library, Playwright (desktop & mobile Chromium)

---

## Prerequisites

- **Node.js:** `24.15+` (24.x LTS) or `26+` with npm (tested with Node.js `26.15.0` and npm `11.21.3`)
- **PostgreSQL:** Download and install [PostgreSQL 18.7](https://www.postgresql.org/download/) and keep the server running locally on `127.0.0.1:5432` (save the `postgres` administrator password chosen during installation)
- **Shell:** Commands below use `npm.cmd` / `npx.cmd` for Windows PowerShell; on macOS/Linux use `npm` / `npx`

---

## Local Setup

### 1. Clone and install dependencies

```powershell
git clone https://github.com/chl-eo/BeyondAI-CMS
cd BeyondAI-CMS
npm.cmd ci
```

### 2. Configure PostgreSQL databases, migrate, and seed

```powershell
npm.cmd run db:setup
npm.cmd run db:migrate
npm.cmd run db:seed
npm.cmd run db:status
```

What these commands do:
- `db:setup` prompts privately for your local `postgres` password, creates two isolated databases (`mindspire_dev` and `mindspire_test`) with dedicated restricted roles, and writes `DATABASE_URL` and `TEST_DATABASE_URL` to the git-ignored `.env` file. Rerunning `db:setup` verifies the setup without prompting again or wiping data. (See `.env.example` for manual configuration.)
- `db:migrate` applies all Prisma SQL migrations to `mindspire_dev` without resetting data.
- `db:seed` creates initial sample homepage revisions (Revision 1 live, Revision 2 draft) on first run while preserving existing edits on repeat runs.
- `db:status` verifies Prisma connectivity to the development database.

> **Note:** After pulling schema updates, run `npm.cmd run db:migrate` and `npm.cmd run db:generate`. If a running dev server reports an unknown Prisma field, stop it (`Ctrl+C`) and restart `npm.cmd run dev`.

### 3. Provision the CMS staff accounts

```powershell
npm.cmd run staff:setup
```

`staff:setup` generates an auth secret in `.env` and provisions the two local demo staff accounts (saved in `.env.staff`, which can be customized before running setup).

### 4. Start the development server

```powershell
npm.cmd run dev
```

- **Public Website:** [http://127.0.0.1:3000](http://127.0.0.1:3000)
- **Staff CMS Sign-In:** [http://127.0.0.1:3000/staff/sign-in](http://127.0.0.1:3000/staff/sign-in)
- **Health Check:** [http://127.0.0.1:3000/api/health](http://127.0.0.1:3000/api/health) (returns `{"status":"ok"}`)

> Always open the app using `127.0.0.1:3000` (matching `BETTER_AUTH_URL` in `.env`) so session cookies and origin checks match cleanly. Press `Ctrl+C` to stop the server.

---

## CMS Accounts & Role Permissions

The CMS enforces a strict two-account editorial boundary on the server (public registration is disabled; sessions expire after 8 hours; sign-in is rate-limited to 10 attempts per minute in PostgreSQL):

| Role | Email | Password | Landing Route | Capabilities |
| :--- | :--- | :--- | :--- | :--- |
| **Editor** | `editor@mindspire.ai` | `mindspireE5432` | `/staff/editor` | Edit all 7 homepage sections, upload independent Welcome & Campus photos, add/edit/remove extra program courses, preview saved vs live, submit revisions for review, create/edit/submit rich-text announcements, manage the **Private Inbox** (`/staff/inbox`), and **Restore as draft** from History |
| **Reviewer & Publisher** | `reviewer@mindspire.ai` | `mindspireR5432` | `/staff/reviewer` | Inspect diffs & private previews, **Request changes** (required reason) or **Approve** homepage & announcement submissions, explicitly **Publish now** from Approved releases, immediately **Withdraw** live announcements with a reason, and **Revert to Revision X** from History (rolling back the live version and sending change notes to the Editor) |

---

## Walkthrough of Key Features

### Public Website (`/`)
- **Homepage Sections:** Atmospheric Welcome hero (with custom uploaded or default visual), **Classroom** (`#class`) before **Academic Programs** (`#programs`), **Campus life** (`#campus`) with the interactive **Student portfolio** modal, **Admissions** (`#admissions`) banner, **Family FAQ** (`#faq`), and **Latest campus notices** (up to 5 active live notices; section hides when none are live).
- **Admissions Actions:**
  - **Contact admissions** opens the **University contact details** dialog (email `admissions@mindspire-u.edu.ph`, Philippine desk number `+63 (02) 8555-0194`, Manila campus address, office hours, campus visit hours, and direct handoff to the private inquiry dialog).
  - **Ask a question** (header, Admissions banner, and every program card) opens the private inquiry dialog pre-selected to the relevant topic, with server-side validation, deduplication, and rate limiting. No outbound email is sent.
- **Announcement Detail Pages (`/announcements/[id]`):** Clicking **Read notice** opens the full published notice showing the date, title, summary lead, and rich-formatted **Full information** body (including embedded images).

### Homepage Editor & Dynamic Program Courses (`/staff/homepage`)
- Edit all 7 sections (**Welcome**, **Classroom**, **Programs**, **Campus life**, **Portfolio**, **Admissions**, **FAQ**) atomically with unsaved-change protection and two-tab conflict detection/recovery.
- Upload independent **Welcome** and **Campus life** photos (JPEG, PNG, or WebP up to 5 MB / 16 MP; metadata stripped and re-encoded as WebP in git-ignored `storage/media`). Draft photos stay private (`/api/staff/media/[assetId]`) until published (`/api/media/public/[assetId]`).
- Under **Programs**, manage the three core degrees and click **+ Add program course** to add up to 9 additional degree courses (each with Program title, Degree & focus label, Course description, and Save). New courses go through review/publish and automatically become available as public inquiry topics once live.

### Announcements, Rich Text Editor & 5-Live Cap (`/staff/announcements`)
- Create and edit announcements with **Title** (up to 120 chars), **Summary** (up to 240 chars, shown on homepage cards), and a TipTap **Full information** rich-text editor supporting **Paragraph / H2 / H3**, **Bold / Italic / Underline**, **Left / Center / Right alignment**, **Bullet & Numbered lists**, **Blockquotes**, **Undo / Redo**, and **+ Image** uploads.
- All HTML is strictly sanitized server-side and client-side with `sanitize-html`; uploaded announcement images stay private (404 publicly) until published.
- Up to **5 announcements** can run live on the homepage simultaneously. Attempting to add or publish a 6th live notice shows a popup prompting staff to withdraw an existing live announcement first.
- Reviewers see the full formatted preview in **Review queue**, **Approved releases**, and **Announcements**, and can withdraw any live notice immediately with a required reason.

### Editorial History & Live Revert (`/staff/history`)
- Both roles can view all homepage and announcement revisions, compare any prior homepage revision side by side against the live homepage, and inspect the combined chronological activity timeline.
- **Editor:** Can **Restore as draft** to copy an earlier homepage revision into a new draft without altering the live site.
- **Reviewer:** The current live version and the last 2 published versions (up to 3 versions back) display **Revert to Revision X**. Confirming with a required explanation of what was wrong and what needs to change immediately rolls the live version back to that previous published revision and sends a new editable draft with the reviewer's note straight to the Editor's dashboard and editor screen.

### Private Inquiry Inbox (`/staff/inbox`)
- Strictly restricted to the **Editor** account (`403` for Reviewer, `401` for anonymous visitors).
- The list view omits reply emails and messages until an item is opened; reading keeps status `New`; **Mark as handled** / **Reopen inquiry** persist in PostgreSQL.
- Clear local demo inquiries without touching site content or staff accounts:

```powershell
npm.cmd run demo:reset-inquiries
```

---

## Testing & Verification

Install the Playwright Chromium browser once after `npm.cmd ci`:

```powershell
npx.cmd playwright install chromium
```

Run the full verification suite from the repository root (run integration and browser tests sequentially since both use the isolated `mindspire_test` database):

```powershell
npm.cmd run check
npm.cmd run test:unit
npm.cmd run test:integration
npm.cmd run test:e2e
```

- `npm.cmd run check` — runs ESLint, Prisma client generation, Next.js typegen + `tsc --noEmit`, and `next build`.
- `npm.cmd run test:unit` — runs Vitest unit tests in `tests/unit` (use `npm.cmd run test:unit:watch` while developing).
- `npm.cmd run test:integration` — verifies isolated `mindspire_dev` vs `mindspire_test` credentials, migrates `mindspire_test`, and runs database/service/auth/media/workflow integration tests in `tests/integration`.
- `npm.cmd run test:e2e` — runs Playwright desktop and mobile end-to-end tests in `tests/e2e` against a dedicated test server on `127.0.0.1:3100` using `mindspire_test` and auto-generated `.env.browser` credentials. Keep port `3100` free. Pass `-- --headed` to watch in Chromium or run `npx.cmd playwright show-report` on failures.

To build and serve a local production build manually (stop `npm.cmd run dev` first):

```powershell
npm.cmd run build
npm.cmd run start
```

---

## Known Limitations

- **Local loopback setup:** Configured for local execution on `127.0.0.1` with PostgreSQL 18.7; hosted deployment, TLS termination, and external object storage are outside local demo scope.
- **Local media & no outbound email:** Uploaded images are stored locally under `storage/media` (excluded from Git), inquiries are stored in PostgreSQL without sending email, and all releases happen explicitly when the reviewer confirms **Publish now**.
