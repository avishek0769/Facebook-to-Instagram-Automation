import mongoose from "mongoose";

const publishingJobSchema = new mongoose.Schema(
    {
        facebookUrl: { type: String, required: true, index: true },
        attempt: { type: Number, required: true },
        caption: { type: String, default: "" },
        thumbnailUrl: { type: String, default: null },
        originalVideoUrl: { type: String, default: null },
        s3Url: { type: String, default: null },
        s3ObjectKey: { type: String, default: null },
        instagramMediaId: { type: String, default: null },
        status: {
            type: String,
            enum: ["pending", "processing", "published", "failed"],
            default: "pending",
            index: true,
        },
        currentStage: { type: String, default: "queued" },
        failedStage: { type: String, default: null },
        trigger: {
            type: String,
            enum: ["scheduled", "manual"],
            default: "manual",
        },
        scheduledFor: { type: Date, default: null },
        startedAt: { type: Date, default: null },
        completedAt: { type: Date, default: null },
        errorMessage: { type: String, default: null },
    },
    { timestamps: true },
);

publishingJobSchema.index({ facebookUrl: 1, attempt: 1 }, { unique: true });
publishingJobSchema.index({ status: 1, createdAt: -1 });

export const PublishingJob =
    mongoose.models.PublishingJob ??
    mongoose.model("PublishingJob", publishingJobSchema);
