import "dotenv/config";
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { connectDatabase } from "./db.js";
import { links } from "./links.js";
import { PublishingJob } from "./models/PublishingJob.js";
import { ScheduledRun } from "./models/ScheduledRun.js";
import { publishNext } from "./publisher.js";
import { startScheduler } from "./scheduler.js";

const app = express();
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || "127.0.0.1";
const currentDir = path.dirname(fileURLToPath(import.meta.url));
const dashboardDir = path.join(currentDir, "dist");

app.disable("x-powered-by");
app.use(express.json({ limit: "8kb" }));

app.get("/api/overview", async (_request, response, next) => {
    try {
        const [publishedCount, failedCount, processingJob, nextRuns] =
            await Promise.all([
                PublishingJob.countDocuments({ status: "published" }),
                PublishingJob.countDocuments({ status: "failed" }),
                PublishingJob.findOne({ status: "processing" })
                    .sort({ startedAt: -1 })
                    .lean(),
                ScheduledRun.find({ status: "pending" })
                    .sort({ scheduledFor: 1 })
                    .limit(6)
                    .lean(),
            ]);
        const upcoming = { morning: null, evening: null };
        for (const run of nextRuns) {
            if (!upcoming[run.window]) upcoming[run.window] = run;
        }
        response.json({
            remainingLinks: links.length,
            totalPublished: publishedCount,
            totalFailed: failedCount,
            processingJob,
            nextSchedules: upcoming,
        });
    } catch (error) {
        next(error);
    }
});

app.get("/api/jobs", async (request, response, next) => {
    try {
        const limit = Math.min(
            Math.max(Number.parseInt(request.query.limit, 10) || 50, 1),
            100,
        );
        const jobs = await PublishingJob.find()
            .sort({ createdAt: -1 })
            .limit(limit)
            .lean();
        response.json({ jobs });
    } catch (error) {
        next(error);
    }
});

app.get("/api/jobs/:id", async (request, response, next) => {
    try {
        if (!/^[a-f\d]{24}$/i.test(request.params.id))
            return response.status(400).json({ error: "Invalid job ID" });
        const job = await PublishingJob.findById(request.params.id).lean();
        if (!job) return response.status(404).json({ error: "Job not found" });
        response.json({ job });
    } catch (error) {
        next(error);
    }
});

app.post("/api/publish", async (request, response, next) => {
    try {
        if (request.body && Object.keys(request.body).length) {
            return response
                .status(400)
                .json({
                    error: "This endpoint does not accept a request body",
                });
        }
        const current = await PublishingJob.findOne({ status: "processing" })
            .select("_id")
            .lean();
        if (current)
            return response
                .status(409)
                .json({ error: "A publishing job is already running" });
        if (!links.length)
            return response
                .status(409)
                .json({ error: "No Facebook links remain" });
        void publishNext({ trigger: "manual" });
        response.status(202).json({
            accepted: true,
            message: "Publishing the next queued Facebook video",
        });
    } catch (error) {
        next(error);
    }
});

app.use(express.static(dashboardDir, { index: false, fallthrough: true }));
app.use((request, response, next) => {
    if (request.method !== "GET" || request.path.startsWith("/api/"))
        return next();
    response.sendFile(path.join(dashboardDir, "index.html"));
});

app.use((error, _request, response, _next) => {
    console.error("API request failed:", error);
    response.status(500).json({ error: "Internal server error" });
});

await connectDatabase();
await startScheduler();
app.listen(port, host, () => {
    console.log(`Dashboard and API listening at http://${host}:${port}`);
});
