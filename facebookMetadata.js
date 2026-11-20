export async function getFacebookCaption(page, facebookUrl) {
    await page.goto(facebookUrl, {
        waitUntil: "domcontentloaded",
        timeout: 60000,
    });

    const metadata = await page.evaluate(() => {
        const getMeta = (property) =>
            document
                .querySelector(`meta[property="${property}"]`)
                ?.getAttribute("content");

        return {
            title: getMeta("og:title"),
            description: getMeta("og:description"),
        };
    });

    return metadata.description || metadata.title || null;
}
