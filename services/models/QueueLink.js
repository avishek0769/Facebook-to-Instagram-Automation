import mongoose from "mongoose";

const queueLinkSchema = new mongoose.Schema(
    {
        link: { type: String, required: true },
        order: { type: Number, required: true },
        uploaded: {
            type: String,
            enum: ["pending", "done", "failed"],
            default: "pending",
            required: true,
        },
    },
    { timestamps: true, collection: "facebook_links" },
);

queueLinkSchema.index({ link: 1 }, { unique: true });
queueLinkSchema.index({ order: 1 }, { unique: true });
queueLinkSchema.index({ uploaded: 1, order: -1 });

export const QueueLink = mongoose.models.QueueLink ?? mongoose.model("QueueLink", queueLinkSchema);
