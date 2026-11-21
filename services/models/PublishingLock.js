import mongoose from "mongoose";

const lockSchema = new mongoose.Schema(
    {
        _id: { type: String, default: "publishing" },
        locked: { type: Boolean, default: false },
        lockedAt: { type: Date, default: null },
        ownerPid: { type: Number, default: null },
        ownerHost: { type: String, default: null },
    },
    { versionKey: false },
);

export const PublishingLock =
    mongoose.models.PublishingLock ??
    mongoose.model("PublishingLock", lockSchema);
