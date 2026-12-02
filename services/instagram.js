const GRAPH_URL = "https://graph.facebook.com/v27.0";
const MAX_STATUS_REQUEST_ATTEMPTS = 4;

const wait = (milliseconds) =>
    new Promise((resolve) => setTimeout(resolve, milliseconds));

// Reusable Graph API request helper
async function graphRequest(endpoint, method = "GET", params = {}) {
    const accessToken = process.env.IG_ACCESS_TOKEN;
    if (!accessToken || !process.env.IG_USER_ID)
        throw new Error("Instagram credentials are not configured");
    const url = new URL(`${GRAPH_URL}/${endpoint}`);

    const options = {
        method,
        headers: {
            Authorization: `Bearer ${accessToken}`,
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

    const retryable = method === "GET";
    for (let attempt = 1; ; attempt += 1) {
        try {
            const response = await fetch(url, options);
            const body = await response.text();
            let data;
            try {
                data = body ? JSON.parse(body) : {};
            } catch {
                throw new Error(`Instagram API returned invalid JSON (HTTP ${response.status})`);
            }

            if (!response.ok) {
                const error = new Error(`Instagram API error: ${JSON.stringify(data)}`);
                error.retryable = response.status === 429 || response.status >= 500;
                throw error;
            }
            return data;
        } catch (error) {
            const canRetry = retryable && attempt < MAX_STATUS_REQUEST_ATTEMPTS &&
                (error.retryable || error.name === "TypeError");
            if (!canRetry) throw error;

            const delayMs = 2000 * (2 ** (attempt - 1));
            console.warn(`Instagram status request failed (attempt ${attempt}/${MAX_STATUS_REQUEST_ATTEMPTS}); retrying in ${delayMs / 1000}s: ${error.message}`);
            await wait(delayMs);
        }
    }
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
            throw new Error(
                `Video processing failed: ${data.status || data.status_code}`,
            );
        }

        await wait(10000);
    }

    throw new Error("Video processing timed out");
}

// Main publishing function
export async function publishReel({
    videoUrl,
    caption = "",
    shareToFeed = true,
}) {
    const instagramUserId = process.env.IG_USER_ID;
    if (!instagramUserId) throw new Error("IG_USER_ID is not configured");
    console.log("Creating Reel container...");

    // Step 1: Create the Reel container
    const container = await graphRequest(`${instagramUserId}/media`, "POST", {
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
    const published = await graphRequest(
        `${instagramUserId}/media_publish`,
        "POST",
        {
            creation_id: containerId,
        },
    );

    console.log("Reel published successfully!");
    console.log("Instagram Media ID:", published.id);

    if (!published.id)
        throw new Error("Instagram did not return a published media ID");

    return {
        containerId,
        mediaId: published.id,
    };
}
