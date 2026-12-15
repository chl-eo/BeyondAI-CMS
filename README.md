# Mindspire University

Next.js starter for the Mindspire University website and staff CMS, built with TypeScript and Tailwind CSS.

## Run locally

Use Node.js 24.15+ in the 24.x release line, or Node.js 26+, with npm. The starter was tested with Node.js 26.15.0 and npm 11.21.3.

From the repository root in PowerShell, install dependencies and start the app.

```powershell
npm.cmd ci
npm.cmd run dev
```

Open [127.0.0.1:3000](http://127.0.0.1:3000) to see the Mindspire University heading. Keep the terminal running while you work. Edit `src/app/page.tsx` to see the page update. Press **Ctrl+C** to stop the server.

## Verify

Install the Chromium test browser once after installing dependencies, and again after updating Playwright.

```powershell
npx.cmd playwright install chromium
```

Run the checks from the repository root.

```powershell
npm.cmd run check
npm.cmd run test:unit
npm.cmd run test:e2e
```

`npm.cmd run check` runs lint, TypeScript checks and a production build. Unit tests live in `tests/unit`. Use `npm.cmd run test:unit:watch` to rerun them while editing.

Browser tests live in `tests/e2e`. They build and start a production server on port 3100, run Chromium at desktop and mobile sizes, then stop that server. Keep port 3100 available. The default run is headless. To watch the browser, run the following command.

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
