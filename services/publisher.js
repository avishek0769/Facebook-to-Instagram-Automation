import fs from "node:fs/promises";
import os from "node:os";
import { getLastPendingLink, updateLinkStatus } from "./queue/linksUpdate.js";
import { encryptUrl } from "./encrypt.js";
import { fetchFacebookMedia } from "./browser.js";
import { downloadVideo } from "./download.js";
import { createVideoObjectKey, deleteUploadedVideo, uploadVideoWithKey } from "./storage.js";
import { publishReel } from "./instagram.js";
import { PublishingJob } from "./models/PublishingJob.js";
import { PublishingLock } from "./models/PublishingLock.js";
import { QueueLink } from "./models/QueueLink.js";

let inProcess = false;

async function updateStage(job, currentStage, updates = {}) {
    job.currentStage = currentStage;
    await PublishingJob.updateOne(
        { _id: job._id },
        { $set: { currentStage, ...updates } },
    );
}

const MAX_DOWNLOADER_ATTEMPTS = 3;
const DOWNLOAD_RETRY_MIN_MS = 5 * 60 * 1000;
const DOWNLOAD_RETRY_MAX_MS = 10 * 60 * 1000;

function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchAndDownloadWithRetries(encryptedUrl, facebookUrl, job) {
    for (let attempt = 1; attempt <= MAX_DOWNLOADER_ATTEMPTS; attempt += 1) {
        try {
            await updateStage(job, `fetching_video_attempt_${attempt}`);
            const media = await fetchFacebookMedia(encryptedUrl, facebookUrl);
            await updateStage(job, `downloading_video_attempt_${attempt}`, {
                caption: media.caption ?? "",
                thumbnailUrl: media.thumbnailUrl,
                originalVideoUrl: media.videoUrl,
            });
            const filePath = await downloadVideo(media.videoUrl);
            return { media, filePath };
        } catch (error) {
            if (attempt === MAX_DOWNLOADER_ATTEMPTS) throw error;

            const delayMs = DOWNLOAD_RETRY_MIN_MS + Math.floor(
                Math.random() * (DOWNLOAD_RETRY_MAX_MS - DOWNLOAD_RETRY_MIN_MS + 1),
            );
            const retryAt = new Date(Date.now() + delayMs);
            const message = error instanceof Error ? error.message : String(error);
            await updateStage(job, `waiting_to_retry_download_${attempt + 1}`, {
                errorMessage: `Downloader attempt ${attempt}/${MAX_DOWNLOADER_ATTEMPTS} failed: ${message}. Retrying at ${retryAt.toISOString()}.`,
            });
            console.warn(`Downloader attempt ${attempt} failed; retrying in ${Math.round(delayMs / 60000)} minutes.`, error);
            await wait(delayMs);
        }
    }
    throw new Error("Video download failed after all retry attempts");
}

function errorText(error) {
    const message = error instanceof Error ? error.message : String(error);
    return message.slice(0, 4000);
}

export async function publishNext({
    trigger = "manual",
    scheduledFor = null,
    facebookUrl: requestedFacebookUrl = null,
} = {}) {
    if (inProcess) return { busy: true };
    inProcess = true;
    let locked = false;
    let job;
    let filePath;
    let s3Asset;
    let s3ObjectKey;
    let publishingError;

    try {
        const lock = await PublishingLock.findOneAndUpdate(
            { _id: "publishing", locked: false },
            {
                $set: {
                    locked: true,
                    lockedAt: new Date(),
                    ownerPid: process.pid,
                    ownerHost: os.hostname(),
                },
            },
            { returnDocument: "after" },
        );
        if (!lock) return { busy: true };
        locked = true;

        const pendingLink = requestedFacebookUrl
            ? await QueueLink.findOne({ link: requestedFacebookUrl, uploaded: "pending" }).lean()
            : await getLastPendingLink();
        if (!pendingLink) return { empty: true };
        const facebookUrl = pendingLink.link;

        const attempt =
            (await PublishingJob.countDocuments({ facebookUrl })) + 1;
        job = await PublishingJob.create({
            facebookUrl,
            attempt,
            status: "processing",
            currentStage: "encrypting_url",
            trigger,
            scheduledFor,
            startedAt: new Date(),
        });

        const encryptedUrl = encryptUrl(facebookUrl);
        const downloaded = await fetchAndDownloadWithRetries(
            encryptedUrl,
            facebookUrl,
            job,
        );
        const { media } = downloaded;
        filePath = downloaded.filePath;
        await updateStage(job, "uploading_to_s3");
        s3ObjectKey = createVideoObjectKey();
        await updateStage(job, "uploading_to_s3", { s3ObjectKey });
        s3Asset = await uploadVideoWithKey(filePath, s3ObjectKey);
        await updateStage(job, "publishing_to_instagram", {
            s3Url: s3Asset.url,
        });
        const result = await publishReel({
            videoUrl: s3Asset.url,
            caption: media.caption ?? "",
        });
        if (!result?.mediaId)
            throw new Error("Instagram publish finished without a media ID");

        await updateStage(job, "published", {
            status: "published",
            instagramMediaId: result.mediaId,
            completedAt: new Date(),
            errorMessage: null,
        });
        await updateLinkStatus(facebookUrl, "done");
        return { jobId: job._id, mediaId: result.mediaId, published: true };
    } catch (error) {
        publishingError = error;
        console.error("Publishing attempt failed:", error);
        if (job) {
            const failedStage = job.currentStage;
            await PublishingJob.updateOne(
                { _id: job._id },
                {
                    $set: {
                        status: "failed",
                        currentStage: "failed",
                        failedStage,
                        errorMessage: errorText(error),
                        completedAt: new Date(),
                    },
                },
            ).catch((saveError) =>
                console.error("Could not save failed job:", saveError),
            );
            try {
                await updateLinkStatus(job.facebookUrl, "failed");
            } catch (queueError) {
                console.error(
                    "Could not save failed Facebook link status:",
                    queueError,
                );
            }
        }
        return { jobId: job?._id, failed: true, error: errorText(error) };
    } finally {
        if (s3ObjectKey || s3Asset?.key) {
            try {
                await deleteUploadedVideo(s3ObjectKey || s3Asset.key);
            } catch (cleanupError) {
                console.error("S3 cleanup failed:", cleanupError);
            }
        }
        if (filePath) {
            try {
                await fs.rm(filePath, {
                    force: true,
                    maxRetries: 3,
                    retryDelay: 100,
                });
            } catch (cleanupError) {
                console.error("Local video cleanup failed:", cleanupError);
            }
        }
        if (locked) {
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
            ).catch((unlockError) =>
                console.error(
                    "Could not release publishing lock:",
                    unlockError,
                ),
            );
        }
        inProcess = false;
        if (publishingError)
            console.error(
                "Original publishing error retained:",
                errorText(publishingError),
            );
    }
}
