import { api, kv } from "sdk";
import {
    DEFAULTS,
    getConfigValue,
    setConfig,
    resetConfig,
    trSmallCaps,
    escapeHtml,
    getConfigTxTBtn,
} from "../config.js";
import { button, markup } from "../keyboard.js";
import { getEmojiId, tgEmoji, changeFormat, LINE } from "../helper/emoji.js";
import { randomChoice } from "../helper/helper.js";
import { Database } from "../database.js";
import { OWNER_ID } from "../env.js";

const PAGE_SIZE = 8;
const INPUT_TTL = 300; // seconds to wait for a reply
const MODES = {
    default: "Default",
    credit: "Credit",
    time: "Time",
    per_link: "Per Link",
};
const SECRET_KEYS = ["adminKey"];

const URL_KEYS = [
    "channelButtonUrl",
    "ownerLink",
    "tutorial",
    "antiBypassUrl",
    "startPics",
    "forcePics",
    "shortenerPics",
    "paymentProofLink",
];
const CHANNEL_KEYS = [
    "logChannel",
    "dbChannel",
    "premiumLogChannel",
    "paymentProofChannel",
];

const inputKey = (userId) => `input:${userId}`;
const isList = (key) => Array.isArray(DEFAULTS[key].value);
const isRich = (key) => key.endsWith("Txt") || key === "customCaption";
const title = (key) => trSmallCaps(DEFAULTS[key].text.trim());

export const isStaff = async (userId) =>
    userId === OWNER_ID || (await Database.isAdmin(userId));

// latest value, so a screen never shows what was just changed as old
const read = async (key) =>
    (await kv.get(`config:${key}`, { consistent: true })) ??
    DEFAULTS[key].value;

const btn = (label, icon, style, data) =>
    button(trSmallCaps(label), {
        callback_data: data,
        style,
        icon_custom_emoji_id: getEmojiId(icon),
    });

const navRow = (backData) => [
    btn("Back", "back", "success", backData),
    btn("Close", "cross", "danger", "close"),
];

// short fingerprint, so an old button can't delete a different item
function fingerprint(text) {
    let h = 2166136261;
    for (const ch of String(text))
        h = Math.imul(h ^ ch.codePointAt(0), 16777619);
    return (h >>> 0).toString(36);
}

const clip = (text, max) =>
    text.length > max ? `${text.slice(0, max)}…` : text;

function show(key, value) {
    if (value === "" || value === undefined) return "<i>Not set</i>";
    if (SECRET_KEYS.includes(key)) return "<code>••••••••</code>";
    if (typeof value === "boolean")
        return value ? "🟢 <b>Enabled</b>" : "🔴 <b>Disabled</b>";
    if (DEFAULTS[key].type === "time")
        return `<code>${value}s</code> (${duration(value)})`;
    return `<code>${escapeHtml(clip(String(value), 700))}</code>`;
}

function duration(total) {
    if (!total) return "off";
    const parts = [];
    for (const [unit, size] of [
        ["d", 86400],
        ["h", 3600],
        ["m", 60],
        ["s", 1],
    ]) {
        const n = Math.floor(total / size);
        if (n) parts.push(`${n}${unit}`);
        total %= size;
    }
    return parts.join(" ");
}

// first list that has pictures: start, then force, then shortener
export async function previewOptions() {
    for (const key of ["startPics", "forcePics", "shortenerPics"]) {
        const pics = await getConfigValue(key);
        if (pics.length) {
            return {
                url: randomChoice(pics),
                show_above_text: true,
                prefer_large_media: true,
            };
        }
    }
    return { is_disabled: true };
}

async function edit(chatId, messageId, text, rows) {
    try {
        await api.editMessageText({
            chat_id: chatId,
            message_id: messageId,
            text,
            parse_mode: "HTML",
            reply_markup: markup(rows),
            link_preview_options: await previewOptions(),
        });
    } catch (e) {
        if (!String(e.description).includes("message is not modified")) throw e;
    }
}

function header(key) {
    return `${tgEmoji("settings", "⚙️")} <b>${title(key)}</b>\n${LINE}`;
}

function listView(key, list, page, note) {
    const pages = Math.max(Math.ceil(list.length / PAGE_SIZE), 1);
    page = Math.min(Math.max(page, 0), pages - 1);
    const start = page * PAGE_SIZE;
    const shown = list.slice(start, start + PAGE_SIZE);

    const lines = shown.map(
        (item, i) =>
            `${tgEmoji("star", "🔹")} <b>${start + i + 1}.</b> <code>${escapeHtml(clip(String(item), 180))}</code>`,
    );
    const removes = shown.map((item, i) =>
        btn(
            `Remove ${start + i + 1}`,
            "trash",
            "danger",
            `rm_${key}:${start + i}:${fingerprint(item)}`,
        ),
    );

    const rows = [[btn("Add", "plus", "success", `st_${key}`)]];
    for (let i = 0; i < removes.length; i += 2)
        rows.push(removes.slice(i, i + 2));
    const pager = [];
    if (page > 0)
        pager.push(btn("Prev", "prev", "primary", `sw_${key}:${page - 1}`));
    if (page < pages - 1)
        pager.push(btn("Next", "next", "primary", `sw_${key}:${page + 1}`));
    if (pager.length) rows.push(pager);
    rows.push(navRow("main_settings"));

    const text = [
        header(key),
        note,
        lines.join("\n") || "<i>Nothing added yet</i>",
        `${LINE}\n${tgEmoji("stats", "📊")} <b>Total:</b> <code>${list.length}</code>  •  <b>Page:</b> <code>${page + 1}/${pages}</code>`,
    ]
        .filter(Boolean)
        .join("\n\n");

    return [text, rows];
}

async function view(key, page = 0, note = "") {
    const value = await read(key);
    if (isList(key)) return listView(key, value, page, note);

    let actions;
    if (typeof DEFAULTS[key].value === "boolean") {
        actions = [
            [
                btn(
                    value ? "Disable" : "Enable",
                    value ? "cross" : "check",
                    value ? "danger" : "success",
                    `tg_${key}`,
                ),
            ],
        ];
    } else if (key === "shortenerMode") {
        const modes = Object.entries(MODES).map(([id, label]) =>
            button(trSmallCaps(`${id === value ? "● " : ""}${label}`), {
                callback_data: `md_${id}`,
                style: id === value ? "success" : "primary",
            }),
        );
        actions = [modes.slice(0, 2), modes.slice(2)];
    } else {
        actions = [
            [
                btn("Set", "text_edit", "primary", `st_${key}`),
                btn("Delete", "trash", "danger", `dl_${key}`),
            ],
        ];
    }

    const text = [
        header(key),
        note,
        `${tgEmoji("info", "ℹ️")} <b>Current value</b>\n<blockquote expandable>${show(key, value)}</blockquote>`,
    ]
        .filter(Boolean)
        .join("\n\n");

    return [text, [...actions, navRow("main_settings")]];
}

function prompt(key, error = "") {
    const { desc, type } = DEFAULTS[key];
    let hint = changeFormat(desc).replace("{}", "");
    if (key === "shortenerLinks") {
        hint =
            "Send <code>domain.com APIKEY</code>\nor a full link with <code>{}</code> where the URL goes.";
    } else if (key.endsWith("Pics")) {
        hint = "Send a direct image link (https://…).";
    } else if (type === "time" && !hint.includes("Time Format")) {
        hint +=
            "\nExamples: <code>30m</code>, <code>2h</code>, <code>1d</code>";
    }

    const text = [
        header(key),
        error && `${tgEmoji("cross", "❌")} <b>${escapeHtml(error)}</b>`,
        hint,
        `<i>Send /cancel to stop. Waiting ${INPUT_TTL / 60} minutes.</i>`,
    ]
        .filter(Boolean)
        .join("\n\n");

    return [text, [[btn("Cancel", "cross", "danger", `sw_${key}`)]]];
}

// ---------------------------------------------------------------- callbacks
export async function handleSettingsCallback(query) {
    const data = query.data ?? "";
    const match = data.match(/^(sw|st|dl|ry|rm|tg|md)_(.+)$/);
    if (data !== "main_settings" && !match) return false;

    const userId = query.from.id;
    const answer = (text, alert = false) =>
        api.answerCallbackQuery({
            callback_query_id: query.id,
            ...(text && { text, show_alert: alert }),
        });

    if (!query.message || !(await isStaff(userId))) {
        await answer("Not allowed", true);
        return true;
    }
    const chatId = query.message.chat.id;
    const messageId = query.message.message_id;
    const render = ([text, rows]) => edit(chatId, messageId, text, rows);

    // any other tap ends a pending input
    if (match?.[1] !== "st") await kv.delete(inputKey(userId));

    if (data === "main_settings") {
        await answer();
        await render(await getConfigTxTBtn());
        return true;
    }

    const [, action, rest] = match;
    const [name, a, b] = rest.split(":");
    const key = action === "md" ? "shortenerMode" : name;
    if (!Object.hasOwn(DEFAULTS, key)) {
        await answer("Unknown setting", true);
        return true;
    }

    if (action === "sw") {
        await answer();
        await render(await view(key, Number(a) || 0));
    } else if (action === "st") {
        await kv.set(
            inputKey(userId),
            { key, chatId, messageId },
            { ttl: INPUT_TTL },
        );
        await answer();
        await render(prompt(key));
    } else if (action === "tg") {
        await setConfig(key);
        await answer("Updated");
        await render(await view(key));
    } else if (action === "md") {
        if (!Object.hasOwn(MODES, name)) return (answer("Unknown mode"), true);
        await setConfig(key, name);
        await answer("Mode changed");
        await render(await view(key));
    } else if (action === "dl") {
        await answer();
        await render([
            `${header(key)}\n\n${tgEmoji("notif", "⚠️")} <b>Reset this setting to its default?</b>`,
            [
                [
                    btn("Yes, reset", "trash", "danger", `ry_${key}`),
                    btn("Keep", "check", "success", `sw_${key}`),
                ],
            ],
        ]);
    } else if (action === "ry") {
        await resetConfig(key);
        await answer("Reset to default");
        await render(await view(key));
    } else if (action === "rm") {
        const list = isList(key) ? await read(key) : [];
        const index = Number(a);
        const stale = index >= list.length || fingerprint(list[index]) !== b;
        if (!stale)
            await setConfig(
                key,
                list.filter((_, i) => i !== index),
            );
        await answer(stale ? "List changed, try again" : "Removed");
        await render(await view(key, Math.floor(index / PAGE_SIZE)));
    }
    return true;
}

// ---------------------------------------------------------------- text input
const TAGS = {
    bold: "b",
    italic: "i",
    underline: "u",
    strikethrough: "s",
    spoiler: "tg-spoiler",
    code: "code",
    pre: "pre",
    blockquote: "blockquote",
    expandable_blockquote: "blockquote",
};

// keeps the admin's formatting; entity offsets match JS string positions
function toHtml(text, entities = []) {
    const marks = [];
    for (const e of entities) {
        let open = null;
        let close = TAGS[e.type];
        if (close)
            open =
                e.type === "expandable_blockquote"
                    ? "<blockquote expandable>"
                    : `<${close}>`;
        else if (e.type === "text_link")
            [open, close] = [`<a href="${escapeHtml(e.url)}">`, "a"];
        else if (e.type === "custom_emoji")
            [open, close] = [
                `<tg-emoji emoji-id="${e.custom_emoji_id}">`,
                "tg-emoji",
            ];
        if (open)
            marks.push({
                start: e.offset,
                end: e.offset + e.length,
                open,
                close: `</${close}>`,
            });
    }
    if (!marks.length) return text; // hand-typed HTML is kept as it is

    let out = "";
    for (let i = 0; i <= text.length; i++) {
        marks
            .filter((m) => m.end === i)
            .reverse()
            .forEach((m) => (out += m.close));
        marks.filter((m) => m.start === i).forEach((m) => (out += m.open));
        if (i < text.length)
            out +=
                { "&": "&amp;", "<": "&lt;", ">": "&gt;" }[text[i]] ?? text[i];
    }
    return out;
}

function clean(key, message) {
    const raw = (message.text ?? "").trim();

    if (!raw) throw new Error("Please send a text message");

    if (key === "paymentMethods" && !/^.+?\s*-\s*https?:\/\/\S+$/.test(raw)) {
        throw new Error("Send it as: Name - https://link-to-qr-image");
    }

    if (URL_KEYS.includes(key) && !/^https?:\/\/\S+$/i.test(raw)) {
        throw new Error("Send a link starting with http:// or https://");
    }
    if (CHANNEL_KEYS.includes(key) && !/^-100\d+$/.test(raw)) {
        throw new Error("Send a channel ID such as -1001234567890");
    }
    if (key === "shortenerLinks") {
        const pair = raw.match(/^([\w.-]+\.\w+)\s+(\S+)$/);
        if (pair)
            return `https://${pair[1]}/api?api=${encodeURIComponent(pair[2])}&url={}`;
        if (!/^https?:\/\/\S*\{(url)?\}\S*$/i.test(raw))
            throw new Error("Send domain.com APIKEY, or a link with {}");
        return raw;
    }
    return isRich(key) ? toHtml(message.text, message.entities).trim() : raw;
}

// Call first in the message handler. true = the message was used as input.
export async function handleSettingInput(message) {
    const userId = message.from.id;
    if (!(await isStaff(userId))) return false;

    const state = await kv.get(inputKey(userId), { consistent: true });
    if (!state || state.chatId !== message.chat.id) return false;

    const { key, chatId, messageId } = state;
    const cancelled = /^\/cancel(@\w+)?$/.test(message.text ?? "");

    if (!cancelled && message.text?.startsWith("/")) {
        await kv.delete(inputKey(userId)); // another command: stop waiting
        return false;
    }

    let note = `${tgEmoji("cross", "❌")} <b>Cancelled</b>`;
    if (!cancelled) {
        try {
            await setConfig(key, clean(key, message));
            note = `${tgEmoji("check", "✅")} <b>Saved</b>`;
        } catch (e) {
            const [text, rows] = prompt(key, e.message);
            await edit(chatId, messageId, text, rows); // keep waiting
            await api
                .deleteMessage({
                    chat_id: chatId,
                    message_id: message.message_id,
                })
                .catch(() => {});
            return true;
        }
    }

    await kv.delete(inputKey(userId));
    await api
        .deleteMessage({ chat_id: chatId, message_id: message.message_id })
        .catch(() => {});
    const [text, rows] = await view(key, isList(key) ? Infinity : 0, note);
    await edit(chatId, messageId, text, rows);
    return true;
}
