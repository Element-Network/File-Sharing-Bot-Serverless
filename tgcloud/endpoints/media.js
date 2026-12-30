import { api, kv, EndpointError } from "sdk";
import { caller } from "../lib/webAuth.js";

const CHUNK = 384 * 1024; // divisible by 3, so base64 parts stay clean

function base64(bytes) {
    const chars =
        "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    const out = [];
    for (let i = 0; i < bytes.length; i += 3) {
        const n =
            (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
        out.push(
            chars[n >> 18],
            chars[(n >> 12) & 63],
            i + 1 < bytes.length ? chars[(n >> 6) & 63] : "=",
            i + 2 < bytes.length ? chars[n & 63] : "=",
        );
    }
    return out.join("");
}

export default async function (input, ctx) {
    await caller(ctx, true);
    const media = await kv.get(`media:${String(input.id).replace(/\W/g, "")}`);
    if (!media)
        throw new EndpointError("This link expired. Send /stream again.");

    const offset = Math.max(Number(input.offset) || 0, 0);
    const end = Math.min(offset + CHUNK, media.size);
    const part = new Uint8Array(Math.max(end - offset, 0));
    const { body } = await api.getFileStream(media.fileId);
    let position = 0;
    for await (const chunk of body) {
        const from = Math.max(offset - position, 0);
        const to = Math.min(end - position, chunk.length);
        if (to > from)
            part.set(chunk.subarray(from, to), position + from - offset);
        position += chunk.length;
        if (position >= end) break;
    }
    return {
        name: media.name,
        mime: media.mime,
        size: media.size,
        next: end < media.size ? end : null,
        data: base64(part),
    };
}
