import { SECRET_KEY } from "../env.js";

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const K = [];
const H0 = [];
// SHA-256 constants: fractional bits of the roots of the first primes
for (let n = 2; K.length < 64; n++) {
    let prime = true;
    for (let d = 2; d * d <= n; d++) if (n % d === 0) prime = false;
    if (!prime) continue;
    if (H0.length < 8) H0.push(((Math.sqrt(n) % 1) * 2 ** 32) >>> 0);
    K.push(((Math.cbrt(n) % 1) * 2 ** 32) >>> 0);
}

const CHARSET =
    "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
let counter = 0;

export function randomToken(length = 12) {
    let token = "";

    while (token.length < length) {
        const seed = `${SECRET_KEY}:${Date.now()}:${Math.random()}:${Math.random()}:${counter++}`;
        for (const byte of sha256(utf8Bytes(seed))) {
            // skip 248-255 so every character is equally likely
            if (byte < 248 && token.length < length)
                token += CHARSET[byte % 62];
        }
    }
    return token;
}

const utf8Bytes = (str) => {
    const s = encodeURIComponent(str);
    const out = [];
    for (let i = 0; i < s.length; i++) {
        if (s[i] === "%") {
            out.push(parseInt(s.slice(i + 1, i + 3), 16));
            i += 2;
        } else out.push(s.charCodeAt(i));
    }
    return out;
};

const utf8Text = (bytes) =>
    decodeURIComponent(
        bytes.map((b) => "%" + b.toString(16).padStart(2, "0")).join(""),
    );

function sha256(bytes) {
    const data = [...bytes, 0x80];
    while (data.length % 64 !== 56) data.push(0);
    const bits = bytes.length * 8;
    for (let i = 7; i >= 0; i--)
        data.push(Math.floor(bits / 2 ** (8 * i)) & 255);

    const rot = (x, n) => (x >>> n) | (x << (32 - n));
    const hash = [...H0];
    const w = new Array(64);

    for (let off = 0; off < data.length; off += 64) {
        for (let i = 0; i < 64; i++) {
            if (i < 16) {
                const j = off + i * 4;
                w[i] =
                    (data[j] << 24) |
                    (data[j + 1] << 16) |
                    (data[j + 2] << 8) |
                    data[j + 3];
            } else {
                const s0 =
                    rot(w[i - 15], 7) ^ rot(w[i - 15], 18) ^ (w[i - 15] >>> 3);
                const s1 =
                    rot(w[i - 2], 17) ^ rot(w[i - 2], 19) ^ (w[i - 2] >>> 10);
                w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
            }
        }
        let [a, b, c, d, e, f, g, h] = hash;
        for (let i = 0; i < 64; i++) {
            const t1 =
                (h +
                    (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) +
                    ((e & f) ^ (~e & g)) +
                    K[i] +
                    w[i]) |
                0;
            const t2 =
                ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) +
                    ((a & b) ^ (a & c) ^ (b & c))) |
                0;
            [h, g, f, e, d, c, b, a] = [
                g,
                f,
                e,
                (d + t1) | 0,
                c,
                b,
                a,
                (t1 + t2) | 0,
            ];
        }
        [a, b, c, d, e, f, g, h].forEach(
            (v, i) => (hash[i] = (hash[i] + v) >>> 0),
        );
    }
    return hash.flatMap((v) => [
        v >>> 24,
        (v >>> 16) & 255,
        (v >>> 8) & 255,
        v & 255,
    ]);
}

function b64Encode(bytes) {
    let out = "";
    for (let i = 0; i < bytes.length; i += 3) {
        const n =
            (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
        const chars = Math.min(bytes.length - i, 3) + 1;
        for (let j = 0; j < chars; j++) out += B64[(n >> (18 - 6 * j)) & 63];
    }
    return out; // no "=" padding
}

function b64Decode(str) {
    const clean = str
        .replace(/=+$/, "")
        .replace(/\+/g, "-")
        .replace(/\//g, "_");
    if (clean.length % 4 === 1) throw new Error("Invalid base64");
    const out = [];
    let buffer = 0;
    let bits = 0;
    for (const ch of clean) {
        const value = B64.indexOf(ch);
        if (value === -1) throw new Error("Invalid base64");
        buffer = ((buffer << 6) | value) & 0xffffff;
        bits += 6;
        if (bits >= 8) {
            bits -= 8;
            out.push((buffer >> bits) & 255);
        }
    }
    return out;
}

const keyCache = new Map();
function getKey(secretKey) {
    if (!keyCache.has(secretKey))
        keyCache.set(secretKey, sha256(utf8Bytes(secretKey)));
    return keyCache.get(secretKey);
}

const xor = (data, key) => data.map((b, i) => b ^ key[i % key.length]);

export function encode(text, secretKey = SECRET_KEY) {
    return b64Encode(xor(utf8Bytes(text), getKey(secretKey)));
}

export function scDecode(encoded, secretKey = SECRET_KEY) {
    return utf8Text(xor(b64Decode(encoded), getKey(secretKey)));
}

export function simpleEncode(text) {
    if (/[^\x00-\x7f]/.test(text)) throw new Error("ASCII only");
    return b64Encode(utf8Bytes(text));
}

export function simpleDecode(encoded) {
    const bytes = b64Decode(encoded.replace(/^=+|=+$/g, ""));
    if (bytes.some((b) => b > 127)) throw new Error("ASCII only");
    return utf8Text(bytes);
}

export function decode(encoded) {
    try {
        return scDecode(encoded);
    } catch {
        return simpleDecode(encoded);
    }
}
