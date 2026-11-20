import "dotenv/config";
import { getFacebookCaption } from "./facebookMetadata.js";

/*
const token = process.env.IG_ACCESS_TOKEN?.trim();

if (!token) {
    throw new Error("Instagram access token is missing");
}

const url = new URL("https://graph.facebook.com/v27.0/me/assigned_instagram_accounts");

url.searchParams.set("fields", "id,username");

const response = await fetch(url, {
    headers: {
        Authorization: `Bearer ${token}`,
    },
});

const data = await response.json();

console.log("Data /me --> ", data); // 17841406601708526
*/

const GRAPH_URL = "https://graph.facebook.com/v27.0";

const IG_USER_ID = process.env.IG_USER_ID;
const ACCESS_TOKEN = process.env.IG_ACCESS_TOKEN;

if (!IG_USER_ID || !ACCESS_TOKEN) {
    throw new Error("Missing IG_USER_ID or IG_ACCESS_TOKEN");
}

// Reusable Graph API request helper
async function graphRequest(endpoint, method = "GET", params = {}) {
    const url = new URL(`${GRAPH_URL}/${endpoint}`);

    const options = {
        method,
        headers: {
            Authorization: `Bearer ${ACCESS_TOKEN}`,
        },
    };

    if (method === "POST") {
        options.headers["Content-Type"] = "application/x-www-form-urlencoded";

        options.body = new URLSearchParams(params);
    } else {
        Object.entries(params).forEach(([key, value]) => {
            url.searchParams.set(key, value);
        });
    }

    const response = await fetch(url, options);
    const data = await response.json();

    if (!response.ok) {
        throw new Error(`Instagram API error: ${JSON.stringify(data)}`);
    }

    return data;
}

// Wait until Instagram finishes processing the video
async function waitForProcessing(containerId) {
    const maxAttempts = 60;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        const data = await graphRequest(containerId, "GET", {
            fields: "status_code,status",
        });

        console.log(`Processing attempt ${attempt}:`, data.status_code);

        if (data.status_code === "FINISHED") {
            return;
        }

        if (data.status_code === "ERROR" || data.status_code === "EXPIRED") {
            throw new Error(`Video processing failed: ${data.status || data.status_code}`);
        }

        await new Promise((resolve) => setTimeout(resolve, 10000));
    }

    throw new Error("Video processing timed out");
}

// Main publishing function
export async function publishReel({ videoUrl, caption = "", shareToFeed = true }) {
    console.log("Creating Reel container...");

    // Step 1: Create the Reel container
    const container = await graphRequest(`${IG_USER_ID}/media`, "POST", {
        media_type: "REELS",
        video_url: videoUrl,
        caption,
        share_to_feed: String(shareToFeed),
    });

    const containerId = container.id;

    if (!containerId) {
        throw new Error("Instagram did not return a container ID");
    }

    console.log("Container created:", containerId);

    // Step 2: Wait for Instagram to process the video
    await waitForProcessing(containerId);

    console.log("Video processing completed!");

    // Step 3: Publish the Reel
    const published = await graphRequest(`${IG_USER_ID}/media_publish`, "POST", {
        creation_id: containerId,
    });

    console.log("Reel published successfully!");
    console.log("Instagram Media ID:", published.id);

    return {
        containerId,
        mediaId: published.id,
    };
}

