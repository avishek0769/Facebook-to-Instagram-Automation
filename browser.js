import { chromium } from "playwright";
import { getFacebookCaption } from "./facebookMetadata.js";

const browser = await chromium.launch({
    headless: false
});

const context = await browser.newContext();
export const page = await context.newPage();

await page.goto("https://fastvideosave.net");

const result = await page.evaluate(async (encryptedUrl) => {
    const response = await fetch(
        "https://api.getrequest.dev/allinone",
        {
            method: "GET",
            headers: {
                url: encryptedUrl
            }
        }
    );

    if (!response.ok) {
        throw new Error(`API failed: ${response.status}`);
    }

    return response.json();
}, "db0416072e37f4ec5b9e1ac3c9317be7fcf46ff75fcd0a4373859ae053bf336f969226c39f97978fec0876045c7f0c99");

console.log(result);

export const caption = await getFacebookCaption(
    page,
    "https://www.facebook.com/reel/3621669381299802"
);

console.log("Caption:", caption);

await browser.close();