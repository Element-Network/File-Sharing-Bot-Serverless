import { kv } from "sdk";
import {
    AUTO_SET_MSG,
    CCAPTION_SET_MSG,
    FCREDITS_SET_MSG,
    SCREDITS_SET_MSG,
    MS_SET_MSG,
    R_C_TXT,
    START_TXT,
    FORCE_TXT,
    PRICE_TXT,
    SW_SHORNTER_TXT,
} from "./messages.js";
import { button } from "./keyboard.js";
import { getEmojiId, tgEmoji, LINE } from "./helper/emoji.js";
import { changeFormat } from "./helper/emoji.js";
import {
    Tutorial,
    ERROR_DB_CHANNEL_ID,
    ADMIN_KEY,
    BYPASS_URL,
    DB_CHANNEL,
    MINIAPP_URL,
} from "./env.js";

// One entry: text = button label, value = default, desc = prompt shown when editing
const item = (text, value, desc = `Send the new value for ${text}.`, type) => ({
    text,
    value,
    desc,
    type,
});

export const DEFAULTS = {
    autoDeleteTime: item("Auto Delete Time", 0, AUTO_SET_MSG, "time"),
    customCaption: item("Custom Caption", "", CCAPTION_SET_MSG),

    freeCredits: item("Free Credits", 0, FCREDITS_SET_MSG),
    rotatingCredits: item("Rotating Credits", 0, R_C_TXT),

    shortenerCredits: item("Shortener Credits", 0, SCREDITS_SET_MSG),
    shortenerTimeLimit: item("Shortener Time Limit", 0, AUTO_SET_MSG, "time"),
    multiShortener: item("Multi Shortener", 0, MS_SET_MSG),

    autoDelete: item("Auto Delete Mode", false),
    autoDeleteBtn: item("Get File Again Button", true),

    logChannel: item("Log Channel", String(ERROR_DB_CHANNEL_ID ?? "")),
    dbChannel: item("DB Channel", String(DB_CHANNEL ?? "")),

    tutorial: item(" Tutorial ", Tutorial),

    protectContent: item("Protect Content", false),
    channelButton: item("Channel Button", false),
    channelButtonUrl: item("Channel Button URL", ""),

    ownerLink: item("Owner Link", ""),

    premiumLogChannel: item("Premium Log Channel", "-1003627165041"),
    paymentProofChannel: item("Payment Proof Channel", "Premium_Proofs_Logs"),
    paymentProofLink: item(
        "Payment Proof Link",
        "https://t.me/Premium_Proofs_Logs",
    ),

    referCredits: item("Refer Credits", 0),

    adminKey: item(" Shornter ADMIN_KEY ", ADMIN_KEY),
    antiBypassUrl: item(" Shornter Anti Bypass Url ", BYPASS_URL),

    shortenerMode: item("Shortener Mode", "default", SW_SHORNTER_TXT),

    startTxt: item("Start Text", START_TXT),
    forceTxt: item("Force Join Text", FORCE_TXT),
    waitTxt: item("Wait Text", "<b>{TG:time|⏳} Processing...</b>"),

    helpTxt: item("Help Text", ""),
    aboutTxt: item("About Text", ""),
    channelsTxt: item("Channels Text", ""),

    banTxt: item(
        "Ban Text",
        "<blockquote><b>{TG:cross|🚫} Sᴏʀʀʏ, ʏᴏᴜ ᴀʀᴇ ʙᴀɴɴᴇᴅ</b></blockquote>",
    ),
    priceTxt: item("Price Text", PRICE_TXT),
    notAdminTxt: item(
        "Not Admin Text",
        "<b><blockquote>Yᴏᴜʀ ɴᴏᴛ ᴍʏ Sᴇɴᴘᴀɪ, sᴏ ғᴜᴄᴋ ᴏғғ !</blockquote></b>",
    ),

    startPics: item("Start Pics", []),
    forcePics: item("Force Pics", []),
    shortenerPics: item(" Shortener Pics", []),
    shortenerLinks: item("Shortener Links", []),
    paymentMethods: item("Payment Methods", []),
    miniAppUrl: item("MiniApp URL", MINIAPP_URL),
    multiChannel: item("Multi Channel", false),
};

function findItem(key) {
    if (!Object.hasOwn(DEFAULTS, key))
        throw new Error(`Unknown setting: ${key}`);
    return DEFAULTS[key];
}

function parseNumber(input, type) {
    const units = { s: 1, m: 60, h: 3600, d: 86400 };
    const pattern = type === "time" ? /^(\d+)\s*([smhd])?$/i : /^(\d+)$/;
    const match = String(input).trim().match(pattern);
    if (!match) throw new Error("Invalid number or time");
    return Number(match[1]) * (units[match[2]?.toLowerCase()] ?? 1);
}

// Returns all values: { autoDelete: false, startPics: [], ... }
export async function getConfig() {
    const keys = Object.keys(DEFAULTS);
    const saved = await kv.getMany(keys.map((key) => `config:${key}`));
    return Object.fromEntries(
        keys.map((key, i) => [key, saved[i] ?? DEFAULTS[key].value]),
    );
}

export async function getConfigValue(key) {
    const { value: fallback } = findItem(key); // throws on an unknown key
    const saved = await kv.get(`config:${key}`);
    return saved ?? fallback;
}

export async function setConfig(key, input) {
    const { value: fallback, type } = findItem(key);
    const current =
        (await kv.get(`config:${key}`, { consistent: true })) ?? fallback;
    let value;

    if (Array.isArray(fallback)) {
        // an array replaces the list, a single item is added to it
        value = Array.isArray(input)
            ? input
            : [...new Set([...current, input])];
    } else if (typeof fallback === "boolean") {
        // no input means toggle
        value =
            input === undefined
                ? !current
                : ["true", "on", "1"].includes(String(input).toLowerCase());
    } else if (typeof fallback === "number") {
        value = parseNumber(input, type);
    } else {
        value = String(input);
    }

    await kv.set(`config:${key}`, value);
    return value;
}

export async function resetConfig(key) {
    findItem(key);
    await kv.delete(`config:${key}`);
}

const SMALL_CAPS = "ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ";
const PATTERN = /\{[^}]*\}|<[^>]*>|[^{}<>]+/g;

export function trSmallCaps(text) {
    if (!text) return "";

    return String(text).replace(PATTERN, (part) => {
        // leave {placeholders} and <html tags> as they are
        if (part.startsWith("{") || part.startsWith("<")) return part;

        return part
            .toLowerCase()
            .replace(/[a-z]/g, (ch) => SMALL_CAPS[ch.charCodeAt(0) - 97]);
    });
}

export const BACK_BTN = button(trSmallCaps("« Back"), {
    callback_data: "main_settings",
    style: "SUCCESS",
    icon_custom_emoji_id: getEmojiId("back"),
});

export const CLOSE_BTN = button(trSmallCaps("✕ Close"), {
    callback_data: "close",
    style: "DANGER",
    icon_custom_emoji_id: getEmojiId("cross"),
});

export const escapeHtml = (value) =>
    String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;");

export const splitList = (list, size = 2) => {
    const rows = [];
    for (let i = 0; i < list.length; i += size)
        rows.push(list.slice(i, i + size));
    return rows;
};

const preview = (value) => {
    if (Array.isArray(value)) return `${value.length} item(s)`;
    if (value === "") return "None";

    const text = String(value);
    return escapeHtml(text.length > 40 ? `${text.slice(0, 40)}…` : text);
};

export async function getConfigTxTBtn() {
    const config = await getConfig();
    const gear = tgEmoji("settings", "⚙️");

    const parts = [trSmallCaps(`<b>${gear} Bot Settings ${gear}\n${LINE}\n\n`)];
    const buttons = [];
    const style = { style: "primary", icon_custom_emoji_id: getEmojiId() };

    for (const [key, { text }] of Object.entries(DEFAULTS)) {
        const label = trSmallCaps(text);

        parts.push(
            `${tgEmoji("star", "🔹")} ${label} ➜ <code>${preview(config[key])}</code>\n`,
        );
        buttons.push(button(label, { callback_data: `sw_${key}`, ...style }));
    }

    parts.push(
        `\n${LINE}\n${tgEmoji("info", "ℹ️")} ${trSmallCaps("Tap a button below to edit a setting")}</b>`,
    );
    const people = [
        [
            button(trSmallCaps("Admins"), {
                callback_data: "pl:admins:0",
                style: "success",
                icon_custom_emoji_id: getEmojiId("crown"),
            }),
            button(trSmallCaps("Uploaders"), {
                callback_data: "pl:uploaders:0",
                style: "success",
                icon_custom_emoji_id: getEmojiId("send"),
            }),
        ],
        [
            button(trSmallCaps("Channels"), {
                callback_data: "pl:channels:0",
                style: "success",
                icon_custom_emoji_id: getEmojiId("channel"),
            }),
        ],
    ];

    return [parts.join(""), [...splitList(buttons), ...people, [CLOSE_BTN]]];
}

export async function getTxt(key) {
    return trSmallCaps(changeFormat(await getConfigValue(key)));
}
