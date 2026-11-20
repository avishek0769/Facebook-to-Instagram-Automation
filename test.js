import { uploadVideo } from "./storage.js";
import { publishReel } from "./instagram.js";
import { caption } from "./browser.js";

// const videoUrl = await uploadVideo("./videos/facebook-video.mp4");
const videoUrl = "https://s3.ap-south-1.amazonaws.com/instagram.automation/instagram-reels/e09dc53c-3d55-42db-93d3-6a88f42c87df.mp4"

const result = await publishReel({
    videoUrl,
    caption: caption,
    shareToFeed: true,
});

console.log("Published:", result);
