# Facebook to Instagram Automation

Automated Facebook Reel to Instagram publishing with a local dashboard.

## Setup

1. Use Node.js 20 or newer and install dependencies with `pnpm install`.
2. Copy `.env.example` to `.env` and set `MONGODB_URI`, the Instagram Graph API credentials, and the AWS S3 settings. Keep `.env` private.
3. Make sure MongoDB is running and install the Playwright browser once with `npx playwright install chromium`.
4. Start the API with `pnpm start`. It listens at `http://127.0.0.1:3000` and does not start or serve the dashboard.

The server binds to localhost by default. Keep it on a trusted machine; the dashboard endpoints do not implement user authentication.

## Scheduling and queue behavior

The server checks every 10 minutes for the 08:00–09:00 and 18:00–19:00 windows in `Asia/Kolkata`. When a check falls inside a window, it chooses one random delay up to that window's end, then starts one publishing attempt. It does not publish immediately on startup. A job record prevents a second scheduled attempt in the same window after a restart. If the process restarts during a publishing attempt, that attempt is marked failed for inspection and is never replayed automatically.

`backend/queue/links.js` remains the queue and keeps every link. The last object with `uploaded: "pending"` is processed first. `backend/queue/linksUpdate.js` updates its status to `"done"` or `"failed"`; failed links are not retried automatically. Publishing attempts and results stay in MongoDB.

Both scheduled and manual publishing use `backend/publisher.js`. The dashboard refreshes from the local API every five seconds and can trigger the next URL. Videos are deleted from the project-root `videos/` directory and S3 after each attempt; publishing records remain in MongoDB.

## Development

Run the API and dashboard separately:

- API: `pnpm run dev:api` (or `pnpm start`)
- Dashboard: `pnpm run dev:dashboard`, served at `http://127.0.0.1:5173`

Vite proxies `/api` requests to the API on port 3000. For a separate production dashboard server, run `pnpm run build:dashboard` and then `pnpm run preview:dashboard` (port 4173). The preview server proxies API requests to the same target. Set `API_PROXY_TARGET` if the API runs on another host or port.

## Project layout

- `server.js`: API server entry point
- `backend/`: API services, publishing workflow, scheduler, and MongoDB models
- `backend/queue/links.js`: Facebook link data and upload statuses
- `backend/queue/linksUpdate.js`: atomic status updates for the links array
- `dashboard/`: React, Tailwind, and Vite dashboard
- `videos/`: temporary local downloads, removed after attempts and cleaned on startup
