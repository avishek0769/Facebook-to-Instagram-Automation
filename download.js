import fs from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const videoUrl = "https://video-lax3-1.xx.fbcdn.net/o1/v/t2/f2/m366/AQMQfXGY96WsvMgye76e6c-8gcZ_70559q8xcPQRFO2I7hAiZgN8QnKjBr2hipN-kG9aZbTODVrr87sUv9KaszXbhyiZumzTkIWLPyv1pcAMPQ.mp4?_nc_cat=101&_nc_sid=5e9851&_nc_ht=video-lax3-1.xx.fbcdn.net&_nc_ohc=syU_9YU-TeAQ7kNvwGeYMg2&efg=eyJ2ZW5jb2RlX3RhZyI6Inhwdl9wcm9ncmVzc2l2ZS5GQUNFQk9PSy4uQzMuNzIwLmRhc2hfaDI2NC1iYXNpYy1nZW4yXzcyMHAiLCJ4cHZfYXNzZXRfaWQiOjYzOTA4MTY5MjM4MjMyOSwiYXNzZXRfYWdlX2RheXMiOjU5MywidmlfdXNlY2FzZV9pZCI6MTAxMjMsImR1cmF0aW9uX3MiOjExNCwidXJsZ2VuX3NvdXJjZSI6Ind3dyJ9&ccb=17-1&vs=3a04592ec1175659&_nc_vs=HBksFQIYRWZiX2VwaGVtZXJhbC80QzQwN0REMjYzQUYzNzdCQTQ2QzUyNEM1MjBEOTg4RF9tdF8xX3ZpZGVvX2Rhc2hpbml0Lm1wNBUAAsgBEgAVAhg0ZmJfcGVybWFuZW50LzY1OTAxNjU1NzA2NjQyM18xNjE2NTgxMDA4OTEyMDc0NzAyLm1wNBUCAsgBEgAoABgAGwOIB3VzZV9vaWwBMRJwcm9ncmVzc2l2ZV9yZWNpcGUBMRJjb3B5X3NhbXBsZV9ncm91cHMBMRUAACbykY7Uuc-iAhUCKAJDMywXQFyXbItDlYEYGWRhc2hfaDI2NC1iYXNpYy1nZW4yXzcyMHARAHUCZZaeAQA&_nc_gid=k_dpP_N8kT6K2Mbii1aFGw&_nc_ss=70289&_nc_map=urlgen_bucketless&_nc_zt=28&oh=00_AQSHKANqt_DuqteWzl-BQckpRVErsIbRKacix0XxyXtQfg&oe=6B051203&bitrate=2344294&tag=dash_h264-basic-gen2_720p";

const downloadUrl = `https://cdn.turbosave.app/?url=${encodeURIComponent(videoUrl)}`;

const response = await fetch(downloadUrl);

if (!response.ok) {
    throw new Error(`Download failed: ${response.status}`);
}

const contentType = response.headers.get("content-type");

console.log("Status:", response.status);
console.log("Content-Type:", contentType);
console.log("Content-Length:", response.headers.get("content-length"));

if (!response.body || !contentType?.includes("video")) {
    throw new Error("Response does not appear to contain a video.");
}

await pipeline(
    Readable.fromWeb(response.body),
    fs.createWriteStream("./videos/facebook-video.mp4")
);

console.log("Video downloaded successfully!");