import crypto from "node:crypto";

function encryptUrl(url) {
    const key = Buffer.from("qwertyuioplkjhgf");
    const input = Buffer.from(url, "utf8");

    // Match the website's PKCS#7 padding
    const padding = 16 - (input.length % 16);

    const padded = Buffer.concat([
        input,
        Buffer.alloc(padding, padding)
    ]);

    // Each block is encrypted independently
    const cipher = crypto.createCipheriv(
        "aes-128-ecb",
        key,
        null
    );

    cipher.setAutoPadding(false);

    return Buffer.concat([
        cipher.update(padded),
        cipher.final()
    ]).toString("hex");
}

const url = "https://www.facebook.com/reel/3621669381299802";

console.log(encryptUrl(url));


// Expected -> db0416072e37f4ec5b9e1ac3c9317be7fcf46ff75fcd0a4373859ae053bf336f969226c39f97978fec0876045c7f0c99
// Output -> db0416072e37f4ec5b9e1ac3c9317be7fcf46ff75fcd0a4373859ae053bf336f969226c39f97978fec0876045c7f0c99
