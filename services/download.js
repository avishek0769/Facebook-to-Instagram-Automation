import fs from "node:fs/promises";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const videosDirectory = path.join(
    path.dirname(path.dirname(fileURLToPath(import.meta.url))),
    "videos",
);

export async function downloadVideo(videoUrl, directory = videosDirectory) {
    // Keep using the download proxy that the original downloader was built around.
    const response = await fetch(
        `https://cdn.turbosave.app/?url=${encodeURIComponent(videoUrl)}`,
    );
    if (!response.ok)
        throw new Error(`Video download failed: ${response.status}`);
    const contentType = response.headers.get("content-type") ?? "";
    if (
        !response.body ||
        (!contentType.includes("video") &&
            !contentType.includes("octet-stream"))
    ) {
        throw new Error(
            `Downloader returned an unexpected content type: ${contentType || "unknown"}`,
        );
    }
    await fs.mkdir(directory, { recursive: true });
    const filePath = path.resolve(
        directory,
        `facebook-${crypto.randomUUID()}.mp4`,
    );
    try {
        await pipeline(
            Readable.fromWeb(response.body),
            (await import("node:fs")).createWriteStream(filePath),
        );
        return filePath;
    } catch (error) {
        await fs.rm(filePath, {
            force: true,
            maxRetries: 3,
            retryDelay: 100,
        }).catch(() => {});
        throw error;
    }
}

export async function cleanUpStaleDownloads() {
    let entries;
    try {
        entries = await fs.readdir(videosDirectory, { withFileTypes: true });
    } catch (error) {
        if (error.code === "ENOENT") return;
        throw error;
    }
    const staleVideos = entries.filter(
        (entry) =>
            entry.isFile() &&
            entry.name.startsWith("facebook-") &&
            entry.name.endsWith(".mp4"),
    );
    await Promise.all(
        staleVideos.map(async (entry) => {
            const filePath = path.join(videosDirectory, entry.name);
            try {
                await fs.rm(filePath, {
                    force: true,
                    maxRetries: 3,
                    retryDelay: 100,
                });
            } catch (error) {
                console.error(`Could not remove stale download ${filePath}:`, error);
            }
        }),
    );
}
