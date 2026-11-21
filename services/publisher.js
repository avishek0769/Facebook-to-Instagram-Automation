import fs from "node:fs/promises";
import os from "node:os";
import { links } from "./queue/links.js";
import { updateLinkStatus } from "./queue/linksUpdate.js";
import { encryptUrl } from "./encrypt.js";
import { fetchFacebookMedia } from "./browser.js";
import { downloadVideo } from "./download.js";
import { deleteUploadedVideo, uploadVideo } from "./storage.js";
import { publishReel } from "./instagram.js";
import { PublishingJob } from "./models/PublishingJob.js";
import { PublishingLock } from "./models/PublishingLock.js";

let inProcess = false;

async function updateStage(job, currentStage, updates = {}) {
    job.currentStage = currentStage;
    await PublishingJob.updateOne(
        { _id: job._id },
        { $set: { currentStage, ...updates } },
    );
}

function errorText(error) {
    const message = error instanceof Error ? error.message : String(error);
    return message.slice(0, 4000);
}

export async function publishNext({
    trigger = "manual",
    scheduledFor = null,
} = {}) {
    if (inProcess) return { busy: true };
    inProcess = true;
    let locked = false;
    let job;
    let filePath;
    let s3Asset;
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

        const pendingLink = [...links].reverse().find(
            (item) => item.uploaded === "pending",
        );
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
        await updateStage(job, "fetching_facebook_media");
        const media = await fetchFacebookMedia(encryptedUrl, facebookUrl);
        await updateStage(job, "downloading_video", {
            caption: media.caption ?? "",
            thumbnailUrl: media.thumbnailUrl,
            originalVideoUrl: media.videoUrl,
        });

        filePath = await downloadVideo(media.videoUrl);
        await updateStage(job, "uploading_to_s3");
        s3Asset = await uploadVideo(filePath);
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
            await PublishingJob.updateOne(
                { _id: job._id },
                {
                    $set: {
                        status: "failed",
                        currentStage: job.currentStage,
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
        if (s3Asset?.key) {
            try {
                await deleteUploadedVideo(s3Asset.key);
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
