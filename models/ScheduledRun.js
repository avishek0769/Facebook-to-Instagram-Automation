import mongoose from "mongoose";

const scheduledRunSchema = new mongoose.Schema(
    {
        slotKey: { type: String, required: true, unique: true },
        window: { type: String, enum: ["morning", "evening"], required: true },
        scheduledFor: { type: Date, required: true, index: true },
        status: {
            type: String,
            enum: ["pending", "claimed", "completed", "skipped"],
            default: "pending",
            index: true,
        },
        claimedAt: { type: Date, default: null },
        finishedAt: { type: Date, default: null },
        jobId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "PublishingJob",
            default: null,
        },
    },
    { timestamps: true },
);

export const ScheduledRun =
    mongoose.models.ScheduledRun ??
    mongoose.model("ScheduledRun", scheduledRunSchema);
