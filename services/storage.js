import "dotenv/config";
import {
    S3Client,
    DeleteObjectCommand,
    PutObjectCommand,
} from "@aws-sdk/client-s3";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

const s3 = new S3Client({
    region: process.env.AWS_REGION,
});

export async function uploadVideo(filePath) {
    const file = await fs.readFile(filePath);

    const key = `instagram-reels/${crypto.randomUUID()}.mp4`;

    await s3.send(
        new PutObjectCommand({
            Bucket: process.env.AWS_S3_BUCKET,
            Key: key,
            Body: file,
            ContentType: "video/mp4",
        }),
    );

    const videoUrl = `https://s3.${process.env.AWS_REGION}.amazonaws.com/${process.env.AWS_S3_BUCKET}/${key}`;

    console.log("Uploaded video:", videoUrl);

    return { url: videoUrl, key };
}

export async function deleteUploadedVideo(key) {
    if (!key) return;
    await s3.send(
        new DeleteObjectCommand({
            Bucket: process.env.AWS_S3_BUCKET,
            Key: key,
        }),
    );
}
