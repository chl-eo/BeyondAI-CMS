# Mindspire University

Next.js starter for the Mindspire University website and staff CMS, built with TypeScript and Tailwind CSS.

## Run locally

Use Node.js 24 or newer and npm. The starter was tested with Node.js 26.15.0 and npm 11.21.3.

From the repository root in PowerShell, install dependencies and start the app.

```powershell
npm.cmd ci
npm.cmd run dev
```

Open [127.0.0.1:3000](http://127.0.0.1:3000) to see the Mindspire University heading. Keep the terminal running while you work. Edit `src/app/page.tsx` to see the page update. Press **Ctrl+C** to stop the server.

## Verify

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run build
npm.cmd run start
```

The last command serves the production build on the same local address. Stop the development server first if it is using port 3000.
