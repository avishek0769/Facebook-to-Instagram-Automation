import { QueueLink } from "../models/QueueLink.js";

const allowedStatuses = new Set(["pending", "done", "failed"]);

export function getLastPendingLink() {
    return QueueLink.findOne({ uploaded: "pending" }).sort({ order: -1 }).lean();
}

export function countPendingLinks() {
    return QueueLink.countDocuments({ uploaded: "pending" });
}

export async function updateLinkStatus(facebookUrl, uploaded) {
    if (!allowedStatuses.has(uploaded)) {
        throw new Error(`Invalid link status: ${uploaded}`);
    }
    const result = await QueueLink.updateOne(
        { link: facebookUrl },
        { $set: { uploaded } },
        { runValidators: true },
    );
    return result.matchedCount > 0;
}
