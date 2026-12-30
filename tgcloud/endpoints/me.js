import { EndpointError } from "sdk";
import { caller } from "../lib/webAuth.js";
import { Database } from "../lib/database.js";
import { accountSummary } from "../lib/helper/accountAge.js";
import { OWNER_ID } from "../lib/env.js";

export const esc = (val) =>
    String(val ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;");

const toDate = (value) => {
    if (!value) return null;
    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
};

const isActive = (flag, expiry) => {
    const date = toDate(expiry);
    return Boolean(flag && date && date.getTime() > Date.now());
};

const expiryUnix = (flag, expiry) => {
    const date = toDate(expiry);
    return isActive(flag, date) ? Math.floor(date.getTime() / 1000) : null;
};

function longDuration(expiry) {
    const date = toDate(expiry);
    if (!date || date.getTime() <= Date.now()) return "N/A";

    let seconds = Math.floor((date.getTime() - Date.now()) / 1000);
    const days = Math.floor(seconds / 86400);
    seconds %= 86400;
    const hours = Math.floor(seconds / 3600);
    seconds %= 3600;
    const minutes = Math.floor(seconds / 60);

    const parts = [];
    if (days) parts.push(`${days}d`);
    if (hours) parts.push(`${hours}h`);
    if (minutes || !parts.length) parts.push(`${minutes}m`);
    return parts.join(" ");
}

function when(expiry) {
    const date = toDate(expiry);
    if (!date) return "N/A";
    return (
        new Intl.DateTimeFormat("en-GB", {
            timeZone: "Asia/Kathmandu", // Nepali time, UTC+5:45
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            hour12: true,
        }).format(date) + " NPT"
    );
}

function safePhotoUrl(value) {
    if (typeof value !== "string" || value.length > 2_000_000) return null;
    if (/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value)) {
        return value;
    }
    try {
        const url = new URL(value);
        const host = url.hostname.toLowerCase();
        const allowed =
            host === "t.me" ||
            host === "telegram.org" ||
            host.endsWith(".telegram.org");
        return url.protocol === "https:" &&
            !url.username &&
            !url.password &&
            allowed
            ? url.href
            : null;
    } catch {
        return null;
    }
}

export default async function (input, ctx) {
    // Identity comes only from the authenticated Telegram caller.
    // Ignore any user id / admin flag in `input` — the client can forge those.
    const { user, isStaff } = await caller(ctx);
    if (!user?.id) throw new EndpointError("Open this app inside Telegram.");

    const row = await Database.getUser(user.id);
    if (!row) throw new EndpointError("Send /start to the bot first.");

    // DB row holds bot state (premium, credits, bans...);
    // caller holds verified Telegram identity (name, username, photo).
    const admin = user.id === OWNER_ID || Boolean(row.isAdmin ?? user.isAdmin);
    const premium = isActive(row.isPremium, row.expirePremium);
    const verified = isActive(row.isVerify, row.expireVerify);
    const uploader = Boolean(row.isUploader);

    let account = { created: "Unknown", age: "Unknown", status: "Unknown" };
    try {
        account = accountSummary(user.id) ?? account;
    } catch {
        // Very new IDs can fall outside the estimator's reference data.
    }

    const refers = await Database.getRefers(user.id);

    // If you already have a getDcId(user.id) helper, import it and use:
    // const dcId = await getDcId(user.id);
    const dcId = row.dcId ?? row.dc_id ?? user.dcId ?? "Unknown";

    const username =
        typeof user.username === "string" &&
        /^[A-Za-z0-9_]{5,32}$/.test(user.username)
            ? user.username
            : null;

    const name =
        [user.firstName, user.lastName].filter(Boolean).join(" ").trim() ||
        username ||
        "Telegram user";

    const photoUrl = safePhotoUrl(
        user.photoUrl ?? user.photo_url ?? row.photoUrl ?? row.photo_url,
    );

    return {
        isStaff: Boolean(isStaff),
        profile: {
            id: user.id,
            name,
            username,
            photoUrl,
        },
        info: {
            "User ID": user.id,
            Username: username ? "@" + username : "None",
            "DC ID": dcId,
            Admin: admin,
            Refers: refers ?? 0,
            Uploader: uploader,
            Banned: Boolean(row.isBan),
            Created: account.created ?? "Unknown",
            Age: account.age ?? "Unknown",
            Status: account.status ?? "Unknown",
            Premium: expiryUnix(row.isPremium, row.expirePremium),
            "Expires In": premium ? longDuration(row.expirePremium) : "N/A",
            "Expiry Date": premium ? when(row.expirePremium) : "N/A",
            Verified: expiryUnix(row.isVerify, row.expireVerify),
            "Verify Expires In": verified
                ? longDuration(row.expireVerify)
                : "N/A",
            Credits: Number(row.credits) || 0,
        },
    };
}
