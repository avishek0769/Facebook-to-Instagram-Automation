import crypto from "node:crypto";

const KEY = Buffer.from("qwertyuioplkjhgf");

export function encryptUrl(url) {
    const input = Buffer.from(url, "utf8");
    const padding = 16 - (input.length % 16);
    const padded = Buffer.concat([input, Buffer.alloc(padding, padding)]);
    const cipher = crypto.createCipheriv("aes-128-ecb", KEY, null);
    cipher.setAutoPadding(false);
    return Buffer.concat([cipher.update(padded), cipher.final()]).toString(
        "hex",
    );
}
