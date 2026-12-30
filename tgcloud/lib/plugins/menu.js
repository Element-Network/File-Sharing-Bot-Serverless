import { api } from "sdk";
import { getConfigValue, trSmallCaps } from "../config.js";
import { previewOptions } from "./settingsUI.js";
import { button, markup } from "../keyboard.js";
import { getEmojiId } from "../helper/emoji.js";
import { safeFormat } from "../helper/helper.js";

const PAGES = {
    zchannelzzzz: {
        label: "Channels",
        icon: "channel",
        key: "channelsTxt",
        fallback:
            "<b>{TG:channel|📢} Our Channels</b>\n{LINE}\n<blockquote>Channel links will appear here.</blockquote>",
    },
    home: {
        label: "Home",
        icon: "home",
        key: "startTxt",
        fallback: "<b>{TG:sparkles|✨} Hey {mention}!</b>",
    },
    about: {
        label: "About Me",
        icon: "info",
        key: "aboutTxt",
        fallback:
            "<b>{TG:bot|🤖} My name ➜ {botname}</b>\n{LINE}\n<blockquote>A private file sharing bot.</blockquote>",
    },
};

const esc = (v) =>
    String(v ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;");

const btn = (label, icon, style, action) =>
    button(trSmallCaps(label), {
        ...action,
        style,
        icon_custom_emoji_id: getEmojiId(icon),
    });

function normalizeUrl(link) {
    const url = String(link ?? "").trim();
    if (/^(https?|tg):\/\//i.test(url)) return url;
    return /^(t|telegram)\.me\//i.test(url) ? `https://${url}` : null;
}

let botName = null;
async function botMention() {
    if (!botName) {
        const me = await api.getMe();
        botName = `<a href="https://t.me/${me.username}">${esc(me.first_name)}</a>`;
    }
    return botName;
}

async function renderPage(query, name) {
    const page = PAGES[name];
    const user = query.from;

    const text = safeFormat((await getConfigValue(page.key)) || page.fallback, {
        first: esc(user.first_name),
        last: esc(user.last_name),
        username: user.username ? `@${user.username}` : "",
        mention: `<a href="tg://user?id=${user.id}">${esc(user.first_name)}</a>`,
        id: user.id,
        botname: await botMention(),
    });

    const nav = Object.entries(PAGES)
        .filter(([id]) => id !== name)
        .map(([id, p]) =>
            btn(p.label, p.icon, "primary", { callback_data: id }),
        );

    const rows = [];
    const owner = normalizeUrl(await getConfigValue("ownerLink"));
    if (owner) rows.push([btn("Owner", "crown", "success", { url: owner })]);
    for (let i = 0; i < nav.length; i += 2) rows.push(nav.slice(i, i + 2));
    rows.push([btn("Close", "cross", "danger", { callback_data: "close" })]);

    try {
        await api.editMessageText({
            chat_id: query.message.chat.id,
            message_id: query.message.message_id,
            text,
            parse_mode: "HTML",
            reply_markup: markup(rows),
            link_preview_options: await previewOptions(),
        });
    } catch (e) {
        if (!String(e.description).includes("message is not modified")) throw e;
    }
}

async function close(query) {
    const answer = (extra) =>
        api.answerCallbackQuery({ callback_query_id: query.id, ...extra });
    const message = query.message;
    if (!message) return answer();

    const reply = message.reply_to_message;
    if (reply?.from && !reply.from.is_bot && reply.from.id !== query.from.id) {
        return answer({ text: "❌ This is not for you", show_alert: true });
    }

    await answer();
    const ids = [message.message_id, reply?.message_id].filter(Boolean);
    for (const id of ids) {
        await api
            .deleteMessage({ chat_id: message.chat.id, message_id: id })
            .catch(() => {});
    }
}

export async function handleMenuCallback(query) {
    if (query.data === "close") {
        await close(query);
        return true;
    }
    if (!Object.hasOwn(PAGES, query.data ?? "")) return false;

    await api.answerCallbackQuery({ callback_query_id: query.id });
    if (query.message) await renderPage(query, query.data);
    return true;
}
