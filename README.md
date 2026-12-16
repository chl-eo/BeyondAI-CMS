# Mindspire University

Mindspire University website and staff CMS, built with Next.js, TypeScript, Tailwind CSS and PostgreSQL. Staff can edit all seven homepage sections as versioned drafts, preview them privately, submit for review, return or approve revisions, publish explicitly, and restore previous versions as new drafts.

## Run locally

Use Node.js 24.15+ in the 24.x release line, or Node.js 26+, with npm. The starter was tested with Node.js 26.15.0 and npm 11.21.3.

From the repository root in PowerShell, install dependencies.

```powershell
npm.cmd ci
```

Set up PostgreSQL as described below, then run `npm.cmd run dev`. Open [127.0.0.1:3000](http://127.0.0.1:3000) to see the university name and published headline. Keep the terminal running while you work. Press **Ctrl+C** to stop the server.

## Database setup

Install PostgreSQL 18 with the server running locally on port 5432. Keep the administrator password you chose during installation.

```powershell
npm.cmd run db:setup
npm.cmd run db:migrate
npm.cmd run db:seed
npm.cmd run db:status
```

The setup command prompts privately for the `postgres` password. It creates two databases, `mindspire_dev` and `mindspire_test`, each owned by its own account with permission to manage only that database. It generates account passwords and saves the connection URLs in the ignored `.env` file. The administrator password is used only for this setup session.

Setup can be rerun with the same configuration. It verifies existing accounts and permissions first. A valid setup completes without another administrator prompt. It preserves account passwords, existing databases and application data. If a name already belongs to an unrelated account, setup stops so you can resolve the conflict. The committed `.env.example` documents the two connection variables for manual configuration.

`db:migrate` applies committed migrations without resetting development data. `db:status` checks the initial site record through Prisma. While the app is running, [127.0.0.1:3000/api/health](http://127.0.0.1:3000/api/health) returns `{"status":"ok"}` when that query succeeds.

Keep generated Prisma files and local uploads outside commits. The development command generates Prisma Client before starting Next.js. After a schema change, apply migrations and regenerate the client with `npm.cmd run db:generate`. If a running development server reports an unknown Prisma field, stop it with Ctrl+C and run `npm.cmd run dev` again.

## Homepage data

`db:seed` creates two fictional homepage revisions on first use. Revision 1 is published with the headline “How did you arrive at that conclusion?” Revision 2 is a separate draft with “How did you reach that conclusion?”

The site stores a reference to its live revision. The public page reads that published revision on each request. A newer draft is kept private. Repeating `db:seed` preserves existing names, revisions, edits and the live reference.

After restarting the server, reload the homepage in a private browser window to check persistence. Edit `src/app/page.tsx` or `src/components/homepage-heading.tsx` to adjust the layout.

## Staff access

After applying migrations, provision the two local staff accounts.

```powershell
npm.cmd run staff:setup
```

Setup generates an authentication secret in `.env` and two distinct passwords in the ignored `.env.staff` file. Open that file privately for the sign-in details. Keep the original file for later setup runs, which verify the existing accounts and preserve their passwords.

The initial editor address is `editor@mindspire.example`, and the reviewer and publisher address is `reviewer@mindspire.example`. Use the current values in `.env.staff` to sign in. The database permits one account per role. Passwords are hashed by Better Auth. Editing `.env.staff` alone does not change an existing database account; setup checks that the saved credentials still match.

Start the app and open [127.0.0.1:3000/staff/sign-in](http://127.0.0.1:3000/staff/sign-in). Use the same loopback address configured by `BETTER_AUTH_URL`. The editor lands at `/staff/editor` with saved homepage drafts. The reviewer and publisher lands at `/staff/reviewer` with review and release lists. Both dashboards show the current live homepage. Sign out revokes that session. Sessions expire after eight hours.

Desktop navigation uses a sidebar. On smaller screens, Menu opens a drawer with the account, navigation, View live site and Sign out. Close or Escape dismisses it and returns focus to Menu. All staff routes are active according to role: Dashboard (`/staff/editor` or `/staff/reviewer`), Homepage (`/staff/homepage`, editor), Review queue (`/staff/reviews`, reviewer), Approved releases (`/staff/releases`, reviewer), Announcements (`/staff/announcements`, both roles), Inbox (`/staff/inbox`, editor only), and History (`/staff/history`, both roles).

Each staff page checks its session and permissions on the server before reading private content. Visiting the other role's dashboard returns the account to its own dashboard. Permission rules reserve editing for the editor and release decisions for the reviewer. Only the editor is granted access to private inquiries and restoration of a revision as a draft.

Registration is disabled. State-changing authentication requests require the configured origin. Sign-in is limited to ten attempts per minute in database storage. Requests to this local app share a limit, and client-supplied proxy headers are ignored. After reaching the limit, wait a minute before trying again.

## Edit the homepage

After applying migrations, stop a running development server with Ctrl+C and start it again with `npm.cmd run dev`. Sign in as editor and choose Homepage, or open [127.0.0.1:3000/staff/homepage](http://127.0.0.1:3000/staff/homepage). The current draft opens with its revision, saved version and time across seven grouped sections: **Welcome**, **Classroom**, **Programs**, **Campus life**, **Portfolio**, **Admissions** and **FAQ**. On desktop, switch sections from the left list; on smaller screens, use the Section selector. Unsaved edits stay intact while switching sections and save together as one snapshot. The live homepage is shown separately below it.

The headline must contain 1–100 trimmed characters. Welcome and Admissions buttons require a visible label and an allowlisted destination (`Programs` or `Admissions`). Invalid input stays in the form and focuses the failing section and field. Saving updates the draft and its version in PostgreSQL. Refreshing or restarting the app retains the saved draft while the public page continues showing the published revision.

To check conflicts, open the editor in two tabs. Save a change in the first, then try saving different text in the second. The second tab keeps its input and compares every differing field with the latest saved draft. Keep my edit prepares the local edits for another explicit Save draft. Use saved draft replaces local edits without writing. Failed requests preserve the typed text.

Only the editor can load or save this form. The server checks the session and role, requires the configured origin and a bounded JSON request, and compares the current draft ID and version inside a transaction. Published, submitted, approved, returned and replaced revisions cannot be edited through this endpoint. Private draft responses are marked `private, no-store`.

## Preview, review, release and history

Save the draft before choosing Preview. Unsaved changes and unresolved conflicts disable that link. Preview opens the exact saved revision and version, with its ID, saved time and field comparison alongside the live revision. Switch between Saved and Live to compare them. Desktop and Mobile use a protected iframe with the same homepage component as the public page, at 1280 px and 390 px viewport widths.

Both staff roles can open a private preview. A visitor or signed-out session is sent to sign-in, including when requesting the iframe URL directly. Private preview API responses are marked `private, no-store`, and preview pages render on each request with no indexing. A preview link whose saved version has changed shows Preview unavailable; reopen the editor to get its current link.

As editor, choose Submit for review and inspect the confirmation. Cancel or Escape leaves the draft unchanged. Confirming sends only its saved revision ID and version. The server checks the current revision again, changes it to In review and records the staff account, name and time in one transaction. The submitted revision is locked and protected by server checks and a PostgreSQL trigger.

As reviewer, open **Review queue** (`/staff/reviews`) to compare changed fields side by side on desktop (stacked on mobile) or open the full private preview. **Request changes** requires a written reason, leaves the live page unchanged and records the feedback so the editor can start a revised draft. **Approve revision** queues the revision in **Approved releases** (`/staff/releases`) while keeping the public page unchanged. Self-approval, missing reasons, stale bases and replaced submissions are rejected.

From **Approved releases**, choose **Publish now** and confirm. The server rechecks the caller, approved revision ID, version, approval record and expected live revision in one transaction, updates the live pointer, records a distinct `PUBLISHED` event with a unique operation identifier for safe retries, and refreshes the public homepage. Starting a replacement draft while a revision is in review or approved marks the prior revision as Replaced and invalidates it.

Both roles can open **History** (`/staff/history`) to view all homepage and announcement revisions, compare any prior homepage version with the live homepage, and read the combined chronological editorial activity timeline. Only the editor can **Restore as draft**, which copies a prior homepage revision (including its photos) into a brand-new draft with its own ID while leaving the live homepage and source revision untouched.

## Campus photos, announcements and private inquiry inbox

Both **Welcome** and **Campus life** in the homepage editor support independent photo uploads (JPEG, PNG or WebP up to 5 MB and 16 megapixels) with required alternative text. Sharp checks actual image bytes and dimensions, strips metadata and saves WebP derivatives under generated filenames inside the ignored `storage/media` directory outside `public/`. Draft and historical photos are served only to authenticated staff via `/api/staff/media/[assetId]`; `/api/media/public/[assetId]` serves only the Welcome or Campus life photo linked to the current live published homepage revision.

Both staff roles can open **Announcements** (`/staff/announcements`). The editor creates and edits notice drafts (title up to 120 characters, summary up to 240 characters) and submits them for review. Editing a live notice creates a separate draft while keeping the published version live until its replacement is explicitly released. Announcement statuses and revisions are reflected on both dashboards, in **Review queue** and **Approved releases**, and in **History** for both roles. The reviewer can request changes with a reason, approve, explicitly publish, or immediately withdraw a live notice with confirmation and a required reason. Withdrawal removes the notice from the public homepage and `/announcements/[id]`, cancels pending releases for that notice, preserves history under the Withdrawn filter and in History, and promotes the next eligible notice. The public homepage displays the newest three live notices by release time (breaking ties by ID) and hides the section when empty.

Visitors can submit questions from the header, program cards or Admissions section. Each submission validates an allowlisted topic, reply email and message of 1–1,000 trimmed characters, deduplicates retries, throttles rapid submissions in PostgreSQL, stores the inquiry privately without sending outbound email, and reveals no private fields in public responses.

Only the editor can open **Inbox** (`/staff/inbox`) or call `/api/staff/inquiries`. The inbox list displays only the ID, topic, received time and handling status (`New` or `Handled`), with status and topic filters. Opening a message loads the reply address and full question on demand while keeping its status `New`; **Mark as handled** and **Reopen inquiry** persist in PostgreSQL. To clear local demo inquiries without touching homepage, announcement or staff records, run:

```powershell
npm.cmd run demo:reset-inquiries
```

## Verify

Install the Chromium test browser once after installing dependencies, and again after updating Playwright.

```powershell
npx.cmd playwright install chromium
```

Run the checks from the repository root.

```powershell
npm.cmd run check
npm.cmd run test:unit
npm.cmd run test:integration
npm.cmd run test:e2e
```

`npm.cmd run check` runs lint, TypeScript checks and a production build. Unit tests live in `tests/unit`. Use `npm.cmd run test:unit:watch` to rerun them while editing.

Integration tests live in `tests/integration` and use the installed PostgreSQL service. `npm.cmd run test:integration` verifies the configured development and test identities, then applies migrations to `mindspire_test`. A missing, unknown or development target stops the command before migrations. The test writes a fictional record, verifies it is absent from development and checks that test credentials cannot connect to development. Its record is removed afterward. Existing database records are preserved between runs.

Homepage integration tests cover published-content selection, private revision exclusion, preservation of edits during reseeding, simultaneous seed runs and references between sites. Draft checks cover persistence through a fresh connection, competing saves, stale IDs, validation, forbidden writes and transaction rollback. Submission checks cover exact versions, competing saves and submissions, one event per revision, trusted actor data, database immutability and rollback after failed audit writes. Staff checks cover the permission matrix, private work lists, unchanged content after denied operations, and expired or revoked sessions.

Browser tests live in `tests/e2e`. They verify the dedicated `mindspire_test` database, apply migrations, seed fictional content and create two separate test accounts before building and starting a production server on port 3100. Development content and staff credentials are preserved. Keep port 3100 available. Run database and browser checks sequentially because they share the isolated test database.

Browser account credentials are generated in the ignored `.env.browser` file and preserved between runs. The test server uses `MINDSPIRE_BROWSER_TESTS=1`, which requires the local test database, and `BETTER_AUTH_URL=http://127.0.0.1:3100`. Normal app startup requires the development database. The tests cover published content, editor and reviewer navigation, restricted routes, menu keyboard behavior, sign-out, headline saves, private drafts, two-tab conflicts, preview sizes, confirmation, stale submissions and a retry after losing a successful submission response. Submission tests create and remove their own revision and events. The default run is headless. To watch Chromium, run the following command.

```powershell
npm.cmd run test:e2e -- --headed
```

When a browser test fails, its screenshot and trace are saved under `test-results`. Open the HTML report with `npx.cmd playwright show-report`.

To serve a production build manually, run the following commands.

```powershell
npm.cmd run build
npm.cmd run start
```

The last command serves the production build on the same local address. Stop the development server first if it is using port 3000.

## Known limitations

- **Local loopback demo**: Designed to run locally on `127.0.0.1` with PostgreSQL 18; hosted deployment, TLS termination and public domain configuration are outside this scope.
- **No outbound email or scheduled releases**: Inquiries are stored locally for the editor inbox (`npm.cmd run demo:reset-inquiries` clears them), and publication happens only when the reviewer explicitly confirms **Publish now**.
- **Grayscale functional interface**: Visual branding, custom photography and final visual polish are deferred until after functional sign-off.
