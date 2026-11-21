import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { links } from "./links.js";

const sourcePath = fileURLToPath(new URL("./links.js", import.meta.url));
const allowedStatuses = new Set(["pending", "done", "failed"]);

export async function updateLinkStatus(facebookUrl, uploaded) {
    if (!allowedStatuses.has(uploaded)) {
        throw new Error(`Invalid link status: ${uploaded}`);
    }
    const target = links.find((item) => item.link === facebookUrl);
    if (!target) return false;

    const updatedLinks = links.map((item) =>
        item.link === facebookUrl ? { ...item, uploaded } : item,
    );
    const currentSource = await fs.readFile(sourcePath, "utf8");
    const arrayPattern = /export const links = (\[[\s\S]*?\]);?/;
    if (!arrayPattern.test(currentSource)) {
        throw new Error("Could not locate the links array in links.js");
    }
    const nextSource = currentSource.replace(
        arrayPattern,
        `export const links = ${JSON.stringify(updatedLinks, null, 4)};`,
    );
    const temporaryPath = path.join(
        path.dirname(sourcePath),
        `.links-${process.pid}.tmp`,
    );
    try {
        await fs.writeFile(temporaryPath, nextSource);
        await fs.rename(temporaryPath, sourcePath);
    } catch (error) {
        await fs.rm(temporaryPath, { force: true }).catch(() => {});
        throw error;
    }

    target.uploaded = uploaded;
    return true;
}
