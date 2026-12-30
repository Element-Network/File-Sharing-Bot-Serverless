import { trSmallCaps } from "../config.js";
import { changeFormat } from "./emoji.js";

export const randomChoice = (arr) =>
    arr[Math.floor(Math.random() * arr.length)];

// Styles the template first, then fills in values, so names and links stay untouched
export function safeFormat(template, values = {}) {
    const styled = changeFormat(trSmallCaps(template));

    return styled.replace(/\{\{|\}\}|\{([A-Za-z_]\w*)\}/g, (match, key) => {
        if (match === "{{") return "{";
        if (match === "}}") return "}";
        return Object.hasOwn(values, key) ? String(values[key]) : "";
    });
}

export function pySplit(text, separator = " ", maxsplit = -1) {
    const limit = maxsplit < 0 ? Infinity : maxsplit;
    const parts = [];

    if (separator === null) {
        let rest = text.trimStart();
        while (rest && parts.length < limit) {
            const match = rest.match(/\s+/);
            if (!match) break;
            parts.push(rest.slice(0, match.index));
            rest = rest.slice(match.index + match[0].length);
        }
        if (rest) parts.push(rest);
        return parts;
    }

    if (separator === "") return [text];

    let rest = text;
    while (parts.length < limit) {
        const i = rest.indexOf(separator);
        if (i === -1) break;
        parts.push(rest.slice(0, i));
        rest = rest.slice(i + separator.length);
    }
    parts.push(rest);
    return parts;
}

// accepted when reading input
const UNITS = {
    s: 1,
    sec: 1,
    m: 60,
    min: 60,
    h: 3600,
    hr: 3600,
    d: 86400,
    day: 86400,
    w: 604800,
    week: 604800,
    mo: 2592000,
    mon: 2592000,
    month: 2592000,
    y: 31536000,
    yr: 31536000,
    year: 31536000,
};

// used when writing output, largest first, one name per size
const DISPLAY = [
    ["y", 31536000],
    ["mo", 2592000],
    ["w", 604800],
    ["d", 86400],
    ["h", 3600],
    ["m", 60],
    ["s", 1],
];

export function parseDuration(input) {
    if (typeof input === "number") return Math.floor(input);

    const text = String(input).trim().toLowerCase();
    if (!/^(\d+\s*[a-z]+\s*)+$/.test(text))
        throw new Error("Invalid duration format");

    let total = 0;
    for (const [, value, unit] of text.matchAll(/(\d+)\s*([a-z]+)/g)) {
        if (!Object.hasOwn(UNITS, unit))
            throw new Error(`Unknown unit: ${unit}`);
        total += Number(value) * UNITS[unit];
    }
    return total;
}

export function formatDuration(seconds) {
    let rest = Math.floor(Number(seconds));
    if (!Number.isFinite(rest) || rest < 0) throw new Error("Invalid seconds");

    const parts = [];
    for (const [unit, size] of DISPLAY) {
        const amount = Math.floor(rest / size);
        if (amount) parts.push(`${amount}${unit}`);
        rest %= size;
    }
    return parts.join(" ") || "0s";
}
