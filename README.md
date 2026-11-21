# Facebook to Instagram Automation

Automated Facebook Reel to Instagram publishing with a local dashboard.

## Setup

1. Use Node.js 20 or newer and install dependencies with `pnpm install`.
2. Copy `.env.example` to `.env` and set `MONGODB_URI`, the Instagram Graph API credentials, and the AWS S3 settings. Keep `.env` private.
3. Make sure MongoDB is running and install the Playwright browser once with `npx playwright install chromium`.
4. Start the application with `pnpm start`. The dashboard is served at `http://127.0.0.1:3000`.

The server binds to localhost by default. Keep it on a trusted machine; the dashboard endpoints do not implement user authentication.

## Scheduling and queue behavior

The server checks every 10 minutes for the 08:00–09:00 and 18:00–19:00 windows in `Asia/Kolkata`. When a check falls inside a window, it chooses one random delay up to that window's end, then starts one publishing attempt. It does not publish immediately on startup. A job record prevents a second scheduled attempt in the same window after a restart. If the process restarts during a publishing attempt, that attempt is marked failed for inspection and is never replayed automatically.

`links.js` remains the queue and keeps every link. The last object with `uploaded: "pending"` is processed first. After an attempt, its status becomes `"done"` or `"failed"`; failed links are not retried automatically. Publishing attempts and results stay in MongoDB.

Both scheduled and manual publishing use `publisher.js`. The dashboard refreshes from the local API every five seconds and can trigger the next URL. Videos are deleted from the local `videos/` directory and S3 after each attempt; publishing records remain in MongoDB.

## Development

Run `pnpm run dev:server` and `pnpm run dev` in separate terminals. Vite proxies `/api` to the Express server on port 3000. `pnpm start` builds the dashboard before starting the server.
