import os from "node:os";
import { updateLinkStatus } from "./queue/linksUpdate.js";
import { PublishingJob } from "./models/PublishingJob.js";
import { PublishingLock } from "./models/PublishingLock.js";
import { publishNext } from "./publisher.js";
import { deleteUploadedVideo } from "./storage.js";

const TIMEZONE = "Asia/Kolkata";
const CHECK_INTERVAL_MS = 10 * 60 * 1000;
const INDIA_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;
const dateTimeFormatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
});
const handledWindows = new Set();
let poller;
let checkingWindow = false;

function indiaParts(date) {
    const values = Object.fromEntries(
        dateTimeFormatter.formatToParts(date)
            .filter((part) => part.type !== "literal")
            .map(({ type, value }) => [type, Number(value)]),
    );
    return {
        ...values,
        dateKey: `${values.year}-${String(values.month).padStart(2, "0")}-${String(values.day).padStart(2, "0")}`,
    };
}

function indiaLocalTimeToDate(dateKey, hour) {
    const [year, month, day] = dateKey.split("-").map(Number);
    return new Date(Date.UTC(year, month - 1, day, hour) - INDIA_OFFSET_MS);
}

function windowAt(now) {
    const parts = indiaParts(now);
    const minutes = parts.hour * 60 + parts.minute;
    let windowName;
    let endHour;
    if (minutes >= 8 * 60 && minutes < 9 * 60) {
        windowName = "morning";
        endHour = 9;
    } else if (minutes >= 18 * 60 && minutes < 19 * 60) {
        windowName = "evening";
        endHour = 19;
    } else {
        return null;
    }
    const startHour = windowName === "morning" ? 8 : 18;
    return {
        key: `${parts.dateKey}:${windowName}`,
        name: windowName,
        start: indiaLocalTimeToDate(parts.dateKey, startHour),
        end: indiaLocalTimeToDate(parts.dateKey, endHour),
    };
}

async function windowAlreadyHandled(window) {
    return Boolean(await PublishingJob.exists({
        status: { $in: ["published", "failed"] },
        completedAt: { $gte: window.start, $lt: window.end },
    }));
}

function scheduleAttempt(window, now = new Date()) {
    const remainingMs = window.end.getTime() - now.getTime();
    if (remainingMs <= 0) return;
    const delayMs = Math.floor(Math.random() * remainingMs);
    const scheduledFor = new Date(now.getTime() + delayMs);
    setTimeout(async () => {
        if (Date.now() >= window.end.getTime()) return;
        try {
            if (await windowAlreadyHandled(window)) {
                handledWindows.add(window.key);
                return;
            }
            const result = await publishNext({
                trigger: "scheduled",
                scheduledFor,
            });
            if (result.busy && Date.now() < window.end.getTime()) {
                scheduleAttempt(window, new Date());
            }
        } catch (error) {
            console.error(`${window.name} publish attempt failed:`, error);
        }
    }, delayMs);
}

async function checkPublishWindow(now = new Date(), immediate = false) {
    const window = windowAt(now);
    if (!window || handledWindows.has(window.key)) return;

    // A job record is the durable marker if this process restarts during a window.
    if (await windowAlreadyHandled(window)) {
        handledWindows.add(window.key);
        return;
    }

    handledWindows.add(window.key);
    if (immediate) {
        await publishNext({ trigger: "scheduled", scheduledFor: now });
    } else {
        scheduleAttempt(window, now);
    }
}

export async function recoverInterruptedWork() {
    const lock = await PublishingLock.findById("publishing").lean();
    if (lock?.locked) {
        let ownerIsAlive = false;
        if (lock.ownerHost === os.hostname() && Number.isInteger(lock.ownerPid)) {
            try {
                process.kill(lock.ownerPid, 0);
                ownerIsAlive = true;
            } catch (error) {
                ownerIsAlive = error.code === "EPERM";
            }
        } else if (Date.now() - new Date(lock.lockedAt || 0).getTime() < 2 * 60 * 60 * 1000) {
            throw new Error("Another publisher owns the MongoDB lock. Refusing to start a second publisher.");
        }
        if (ownerIsAlive) {
            throw new Error("Another publisher process is still running; refusing to start a second publisher.");
        }
    }

    const unfinished = await PublishingJob.find({ status: "processing" });
    for (const job of unfinished) {
        if (job.s3ObjectKey) {
            try {
                await deleteUploadedVideo(job.s3ObjectKey);
            } catch (error) {
                console.error(`Could not clean S3 object for interrupted job ${job._id}:`, error);
            }
        }
        job.status = "failed";
        job.completedAt = new Date();
        job.errorMessage = "Application restarted while this job was processing. Inspect before any manual retry.";
        await job.save();
        await updateLinkStatus(job.facebookUrl, "failed").catch((error) => {
            console.error("Could not mark interrupted link as failed:", error);
        });
    }

    await PublishingLock.updateOne(
        { _id: "publishing" },
        { $setOnInsert: { locked: false, lockedAt: null, ownerPid: null, ownerHost: null } },
        { upsert: true },
    );
    await PublishingLock.updateOne(
        { _id: "publishing" },
        { $set: { locked: false, lockedAt: null, ownerPid: null, ownerHost: null } },
    );
}

export async function startScheduler() {
    if (poller) return poller;
    await recoverInterruptedWork();
    const check = async (immediate = false) => {
        if (checkingWindow) return;
        checkingWindow = true;
        try {
            await checkPublishWindow(new Date(), immediate);
        } catch (error) {
            console.error("Publishing window check failed:", error);
        } finally {
            checkingWindow = false;
        }
    };

    // The startup check publishes immediately inside a window. Later polling
    // checks keep the randomized delay.
    await check(true);
    poller = setInterval(() => void check(), CHECK_INTERVAL_MS);
    console.log("Publishing window monitor started (10-minute checks, Asia/Kolkata)");
    return poller;
}
