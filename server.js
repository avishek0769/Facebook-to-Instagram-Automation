import "dotenv/config";
import express from "express";
import { connectDatabase } from "./services/db.js";
import { countPendingLinks } from "./services/queue/linksUpdate.js";
import { cleanUpStaleDownloads } from "./services/download.js";
import { PublishingJob } from "./services/models/PublishingJob.js";
import { QueueLink } from "./services/models/QueueLink.js";
import { publishNext } from "./services/publisher.js";
import { startScheduler } from "./services/scheduler.js";

const app = express();
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || "127.0.0.1";

app.disable("x-powered-by");
app.use(express.json({ limit: "8kb" }));

app.get("/api/overview", async (_request, response, next) => {
    try {
        const [remainingLinks, publishedCount, failedCount, processingJob] =
            await Promise.all([
                countPendingLinks(),
                PublishingJob.countDocuments({ status: "published" }),
                PublishingJob.countDocuments({ status: "failed" }),
                PublishingJob.findOne({ status: "processing" })
                    .sort({ startedAt: -1 })
                    .lean(),
            ]);
        response.json({
            remainingLinks,
            totalPublished: publishedCount,
            totalFailed: failedCount,
            processingJob,
            windows: {
                timezone: "Asia/Kolkata",
                morning: "08:00–09:00",
                evening: "18:00–19:00",
            },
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
        const jobs = await PublishingJob.aggregate([
            { $sort: { createdAt: -1 } },
            {
                $group: {
                    _id: "$facebookUrl",
                    latest: { $first: "$$ROOT" },
                    attemptCount: { $sum: 1 },
                },
            },
            {
                $replaceRoot: {
                    newRoot: {
                        $mergeObjects: ["$latest", { attemptCount: "$attemptCount" }],
                    },
                },
            },
            { $sort: { createdAt: -1 } },
            { $limit: limit },
        ]);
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
        const attempts = await PublishingJob.find({ facebookUrl: job.facebookUrl })
            .sort({ attempt: -1, createdAt: -1 })
            .lean();
        response.json({ job: attempts[0] || job, attempts });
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
        if (!(await countPendingLinks()))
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

app.post("/api/jobs/:id/retry", async (request, response, next) => {
    try {
        if (!/^[a-f\d]{24}$/i.test(request.params.id)) {
            return response.status(400).json({ error: "Invalid job ID" });
        }
        if (request.body && Object.keys(request.body).length) {
            return response.status(400).json({ error: "This endpoint does not accept a request body" });
        }
        const failedJob = await PublishingJob.findById(request.params.id).lean();
        if (!failedJob) return response.status(404).json({ error: "Job not found" });
        if (failedJob.status !== "failed") {
            return response.status(409).json({ error: "Only failed jobs can be retried" });
        }
        const activeJob = await PublishingJob.findOne({ status: "processing" })
            .select("_id facebookUrl currentStage")
            .lean();
        if (activeJob) {
            return response.status(409).json({
                error: "A publishing job is already running",
                activeJob: {
                    id: activeJob._id,
                    facebookUrl: activeJob.facebookUrl,
                    currentStage: activeJob.currentStage,
                },
            });
        }

        const pendingLink = await QueueLink.findOneAndUpdate(
            { link: failedJob.facebookUrl, uploaded: { $in: ["failed", "pending"] } },
            { $set: { uploaded: "pending" } },
            { returnDocument: "after", runValidators: true },
        );
        if (!pendingLink) {
            const queueLink = await QueueLink.findOne({ link: failedJob.facebookUrl })
                .select("uploaded order")
                .lean();
            return response.status(409).json({
                error: queueLink
                    ? `This link has queue status "${queueLink.uploaded}" and cannot be retried`
                    : "This Facebook link is missing from the queue",
            });
        }

        void publishNext({ trigger: "manual", facebookUrl: failedJob.facebookUrl });
        response.status(202).json({ accepted: true, message: "Retry started", facebookUrl: failedJob.facebookUrl });
    } catch (error) {
        next(error);
    }
});

app.use((error, _request, response, _next) => {
    console.error("API request failed:", error);
    response.status(500).json({ error: "Internal server error" });
});

await connectDatabase();
await cleanUpStaleDownloads().catch((error) => {
    console.error("Could not clean stale local downloads:", error);
});
await startScheduler();
app.listen(port, host, () => {
    console.log(`API server listening at http://${host}:${port}`);
});
