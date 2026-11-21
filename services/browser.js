import { chromium, request } from "playwright";
import { getFacebookCaption } from "./facebookMetadata.js";

const API_URL = "https://api.getrequest.dev/allinone";

function findValue(value, keys) {
    if (!value || typeof value !== "object") return undefined;
    for (const key of keys) {
        if (typeof value[key] === "string" && value[key]) return value[key];
    }
    for (const child of Object.values(value)) {
        const found = findValue(child, keys);
        if (found) return found;
    }
}

export async function fetchFacebookMedia(encryptedUrl, facebookUrl) {
    const apiContext = await request.newContext({ timeout: 60_000 });
    try {
        // Use Playwright's API client instead of page.evaluate(fetch). The page
        // request was subject to CORS and surfaced only as an opaque TypeError.
        const apiResponse = await apiContext.get(API_URL, {
            headers: { url: encryptedUrl },
            timeout: 60_000,
        });
        if (!apiResponse.ok()) {
            const details = (await apiResponse.text()).slice(0, 500);
            throw new Error(
                `Downloader API failed with HTTP ${apiResponse.status()}${details ? `: ${details}` : ""}`,
            );
        }
        let response;
        try {
            response = await apiResponse.json();
        } catch {
            throw new Error("Downloader API returned an invalid JSON response");
        }

        const videoUrl = findValue(response, [
            "video_url",
            "videoUrl",
            "download_url",
            "downloadUrl",
            "video",
            "url",
        ]);
        const thumbnailUrl = findValue(response, [
            "thumbnail",
            "thumbnail_url",
            "thumbnailUrl",
            "thumb",
        ]);
        if (!videoUrl)
            throw new Error(
                "Downloader API response did not include a video URL",
            );

        const browser = await chromium.launch({ headless: true });
        try {
            const page = await browser.newPage();
            const caption = await getFacebookCaption(page, facebookUrl);
            return { videoUrl, thumbnailUrl: thumbnailUrl ?? null, caption };
        } finally {
            await browser.close();
        }
    } finally {
        await apiContext.dispose();
    }
}
