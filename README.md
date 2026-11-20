# Facebook to Instagram Automation

Automated Facebook Reel to Instagram publishing with a local dashboard.

## Setup

1. Use Node.js 20 or newer and install dependencies with `pnpm install`.
2. Copy `.env.example` to `.env` and set `MONGODB_URI`, the Instagram Graph API credentials, and the AWS S3 settings. Keep `.env` private.
3. Make sure MongoDB is running and install the Playwright browser once with `npx playwright install chromium`.
4. Start the application with `pnpm start`. The dashboard is served at `http://127.0.0.1:3000`.

The server binds to localhost by default. Keep it on a trusted machine; the dashboard endpoints do not implement user authentication.

## Scheduling and queue behavior

The scheduler persists one random morning time between 9:00–10:00 and one evening time between 18:00–19:00 in `Asia/Kolkata`. It checks due runs every 15 seconds. Slot times are stored in MongoDB, so restarts do not resample an existing day. A missed slot is processed once after startup. If the process restarts during a publishing attempt, that attempt is marked failed for inspection and is never replayed automatically.

`links.js` remains the pending queue. The last URL in the array is processed first and is removed after any completed publishing attempt, whether it succeeds or fails. Failed attempts stay in MongoDB for inspection; to retry one, add its Facebook URL back to `links.js` first.

Both scheduled and manual publishing use `publisher.js`. The dashboard refreshes from the local API every five seconds and can trigger the next URL. Videos are deleted from the local `videos/` directory and S3 after each attempt; publishing records remain in MongoDB.

## Development

Run `pnpm run dev:server` and `pnpm run dev` in separate terminals. Vite proxies `/api` to the Express server on port 3000. `pnpm start` builds the dashboard before starting the server.
