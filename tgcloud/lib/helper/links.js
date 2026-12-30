import { kv } from "sdk";
import { getConfigValue } from "../config.js";
import { randomToken, simpleEncode } from "./crypto.js";

const MAX_FILES = 100;

const range = (first, last) =>
    Array.from(
        { length: Math.min(Math.abs(last - first) + 1, MAX_FILES) },
        (_, i) => first + (first <= last ? i : -i),
    );

// The link holds only a random ID, so it can't be guessed or edited
export async function createPayload(
    channel,
    first,
    last = first,
    direct = false,
) {
    const id = randomToken(16);
    await kv.set(`file:${id}`, { channel, first, last, direct });
    return simpleEncode(`ln:${id}`);
}

// decoded payload -> { channel, ids, direct } or null
export async function resolveLink(decoded) {
    if (decoded.startsWith("ln:")) {
        const key = `file:${decoded.slice(3)}`;
        const link =
            (await kv.get(key)) ?? (await kv.get(key, { consistent: true }));
        return (
            link && {
                channel: link.channel,
                ids: range(link.first, link.last),
                direct: link.direct,
            }
        );
    }

    // old links: "<prefix>-<id x channel>[-<id x channel>]"
    const dbChannel = Number(await getConfigValue("dbChannel"));
    const parts = decoded.split("-");
    if (
        !dbChannel ||
        !["do", "s", "get"].includes(parts[0]) ||
        parts.length < 2 ||
        parts.length > 3
    )
        return null;

    const factor = BigInt(Math.abs(dbChannel));
    const numbers = parts.slice(1);
    if (!numbers.every((n) => /^\d+$/.test(n) && BigInt(n) % factor === 0n))
        return null;
    const [first, last = first] = numbers.map((n) =>
        Number(BigInt(n) / factor),
    );

    // forged old-style links can't reach posts uploaded after the switch
    const limit = await getConfigValue("legacyMaxId");
    if (first < 1 || (limit && Math.max(first, last) > limit)) return null;
    return { channel: dbChannel, ids: range(first, last), direct: false };
}
