import cron from "node-cron";
import os from "node:os";
import { ScheduledRun } from "./models/ScheduledRun.js";
import { PublishingJob } from "./models/PublishingJob.js";
import { PublishingLock } from "./models/PublishingLock.js";
import { publishNext } from "./publisher.js";

const TIMEZONE = "Asia/Kolkata";
const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
});

function localDateKey(date = new Date()) {
    return formatter.format(date);
}

function dateForIndia(dateKey, hour, minute) {
    const [year, month, day] = dateKey.split("-").map(Number);
    return new Date(
        Date.UTC(year, month - 1, day, hour, minute) - (5 * 60 + 30) * 60_000,
    );
}

function dayOffset(dateKey, offset) {
    const [year, month, day] = dateKey.split("-").map(Number);
    return new Date(Date.UTC(year, month - 1, day + offset))
        .toISOString()
        .slice(0, 10);
}

export async function persistUpcomingRuns() {
    const today = localDateKey();
    for (let offset = 0; offset < 3; offset++) {
        const dateKey = dayOffset(today, offset);
        for (const window of ["morning", "evening"]) {
            const baseHour = window === "morning" ? 9 : 18;
            const minute = Math.floor(Math.random() * 60);
            const run = {
                slotKey: `${dateKey}:${window}`,
                window,
                scheduledFor: dateForIndia(dateKey, baseHour, minute),
            };
            await ScheduledRun.updateOne(
                { slotKey: run.slotKey },
                { $setOnInsert: run },
                { upsert: true },
            );
        }
    }
}

export async function recoverInterruptedWork() {
    const lock = await PublishingLock.findById("publishing").lean();
    if (lock?.locked) {
        let ownerIsAlive = false;
        if (
            lock.ownerHost === os.hostname() &&
            Number.isInteger(lock.ownerPid)
        ) {
            try {
                process.kill(lock.ownerPid, 0);
                ownerIsAlive = true;
            } catch (error) {
                ownerIsAlive = error.code === "EPERM";
            }
        } else if (
            Date.now() - new Date(lock.lockedAt || 0).getTime() <
            2 * 60 * 60 * 1000
        ) {
            throw new Error(
                "Another publisher owns the MongoDB lock. Refusing to start a second scheduler.",
            );
        }
        if (ownerIsAlive)
            throw new Error(
                "Another publisher process is still running; refusing to start a second scheduler.",
            );
    }
    const unfinished = await PublishingJob.find({ status: "processing" });
    for (const job of unfinished) {
        job.status = "failed";
        job.completedAt = new Date();
        job.errorMessage =
            "Application restarted while this job was processing. Inspect before any manual retry.";
        await job.save();
    }
    await ScheduledRun.updateMany(
        { status: "claimed" },
        { $set: { status: "completed", finishedAt: new Date() } },
    );
    await PublishingLock.updateOne(
        { _id: "publishing" },
        {
            $setOnInsert: {
                locked: false,
                lockedAt: null,
                ownerPid: null,
                ownerHost: null,
            },
        },
        { upsert: true },
    );
    await PublishingLock.updateOne(
        { _id: "publishing" },
        {
            $set: {
                locked: false,
                lockedAt: null,
                ownerPid: null,
                ownerHost: null,
            },
        },
    );
}

async function processDueRun() {
    const now = new Date();
    const run = await ScheduledRun.findOneAndUpdate(
        { status: "pending", scheduledFor: { $lte: now } },
        { $set: { status: "claimed", claimedAt: now } },
        { sort: { scheduledFor: 1 }, returnDocument: "after" },
    );
    if (!run) return;

    const result = await publishNext({
        trigger: "scheduled",
        scheduledFor: run.scheduledFor,
    });
    if (result.busy) {
        run.status = "pending";
        await run.save();
        return;
    }
    run.finishedAt = new Date();
    if (result.empty) run.status = "skipped";
    else {
        run.status = "completed";
        run.jobId = result.jobId ?? null;
    }
    await run.save();
}

export async function startScheduler() {
    await persistUpcomingRuns();
    await recoverInterruptedWork();
    let tickRunning = false;
    cron.schedule(
        "*/15 * * * * *",
        async () => {
            if (tickRunning) return;
            tickRunning = true;
            try {
                await persistUpcomingRuns();
                await processDueRun();
            } catch (error) {
                console.error("Scheduler tick failed:", error);
            } finally {
                tickRunning = false;
            }
        },
        { timezone: TIMEZONE },
    );
}
