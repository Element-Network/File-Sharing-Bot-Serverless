import { api, kv } from "sdk";
import { Database } from "../database.js";
import { getConfigValue, trSmallCaps, escapeHtml } from "../config.js";
import { previewOptions } from "./settingsUI.js";
import { button, markup } from "../keyboard.js";
import { getEmojiId, tgEmoji, LINE } from "../helper/emoji.js";
import { parseDuration, formatDuration } from "../helper/helper.js";
import { OWNER_ID } from "../env.js";

const PAGE_SIZE = 8;
const INPUT_TTL = 300;
const KINDS = {
    admins: { title: "Admins", icon: "crown", ownerOnly: true },
    uploaders: { title: "Uploaders", icon: "send" },
    channels: { title: "Channels", icon: "channel" },
};

const stateKey = (userId) => `panel:${userId}`;
const isStaff = async (userId) =>
    userId === OWNER_ID || (await Database.isAdmin(userId));
// only the owner may change who is an admin
const canEdit = (userId, kind) => !KINDS[kind].ownerOnly || userId === OWNER_ID;

const btn = (label, icon, style, data) =>
    button(trSmallCaps(label), {
        callback_data: data,
        style,
        icon_custom_emoji_id: getEmojiId(icon),
    });
const closeBtn = () => btn("Close", "cross", "danger", "close");
const pairs = (list) => {
    const rows = [];
    for (let i = 0; i < list.length; i += 2) rows.push(list.slice(i, i + 2));
    return rows;
};
const header = (icon, title) =>
    `${tgEmoji(icon, "⚙️")} <b>${trSmallCaps(title)}</b>\n${LINE}`;

const screen = async (text, rows) => ({
    text,
    parse_mode: "HTML",
    reply_markup: markup(rows),
    link_preview_options: await previewOptions(),
});

async function edit(chatId, messageId, view) {
    try {
        await api.editMessageText({
            chat_id: chatId,
            message_id: messageId,
            ...view,
        });
    } catch (e) {
        if (!String(e.description).includes("message is not modified")) throw e;
    }
}

// ---------------------------------------------------------------- lists
const lookup = (id) => api.getChat({ chat_id: id }).catch(() => null);

function person(id, chat) {
    const name =
        [chat?.first_name, chat?.last_name].filter(Boolean).join(" ") ||
        "Unknown";
    const username = chat?.username ? `@${chat.username}` : "no username";
    return `<a href="tg://user?id=${id}">${escapeHtml(name)}</a>\n     ${username}  •  <code>${id}</code>`;
}

async function loadIds(kind) {
    if (kind === "admins") return (await Database.allAdmins()).map((u) => u.id);
    if (kind === "uploaders")
        return (await Database.allUploaders()).map((u) => u.id);
    return (await Database.allChannels()).map((c) => c.channelId);
}

async function listView(kind, userId, page = 0, note = "") {
    const { title, icon } = KINDS[kind];
    const ids = await loadIds(kind);
    const pages = Math.max(Math.ceil(ids.length / PAGE_SIZE), 1);
    page = Math.min(Math.max(page, 0), pages - 1);
    const start = page * PAGE_SIZE;
    const shown = ids.slice(start, start + PAGE_SIZE);
    const chats = await Promise.all(shown.map(lookup));

    const lines = shown.map((id, i) => {
        const info =
            kind === "channels"
                ? `<b>${escapeHtml(chats[i]?.title ?? "Unavailable")}</b>\n     <code>${id}</code>`
                : person(id, chats[i]);
        return `<b>${start + i + 1}.</b> ${info}`;
    });
    if (kind === "admins") {
        lines.unshift(
            `${tgEmoji("crown", "👑")} <b>Owner:</b> ${person(OWNER_ID, await lookup(OWNER_ID))}`,
        );
    }

    const rows = [];
    if (canEdit(userId, kind)) {
        rows.push([btn("Add", "plus", "success", `pa:${kind}`)]);
        rows.push(
            ...pairs(
                shown.map((id, i) =>
                    kind === "channels"
                        ? btn(
                              `${start + i + 1}. ${chats[i]?.title?.slice(0, 20) ?? id}`,
                              "settings",
                              "primary",
                              `pi:${id}`,
                          )
                        : btn(
                              `Remove ${start + i + 1}`,
                              "trash",
                              "danger",
                              `pd:${kind}:${id}`,
                          ),
                ),
            ),
        );
    }
    const pager = [];
    if (page > 0)
        pager.push(btn("Prev", "prev", "primary", `pl:${kind}:${page - 1}`));
    if (page < pages - 1)
        pager.push(btn("Next", "next", "primary", `pl:${kind}:${page + 1}`));
    if (pager.length) rows.push(pager);
    rows.push([btn("Back", "back", "success", "main_settings"), closeBtn()]);

    const text = [
        header(icon, title),
        note,
        lines.join("\n\n") || "<i>Nothing added yet</i>",
        `${LINE}\n${tgEmoji("stats", "📊")} <b>Total:</b> <code>${ids.length}</code>  •  <b>Page:</b> <code>${page + 1}/${pages}</code>`,
    ]
        .filter(Boolean)
        .join("\n\n");

    return screen(text, rows);
}

async function channelView(channelId, note = "") {
    const channel = await Database.getChannel(channelId);
    if (!channel) return null;
    const chat = await lookup(channelId);
    const flag = (on) => (on ? "🟢 <b>On</b>" : "🔴 <b>Off</b>");
    const limit = channel.timeLimit
        ? formatDuration(channel.timeLimit)
        : "no limit";

    const text = [
        header("channel", escapeHtml(chat?.title ?? "Channel")),
        note,
        [
            `<b>ID:</b> <code>${channelId}</code>`,
            chat?.username && `<b>Username:</b> @${chat.username}`,
            `<b>Request mode:</b> ${flag(channel.requestMode)}`,
            `<b>Auto approve:</b> ${flag(channel.approve)}`,
            `<b>Link time limit:</b> <code>${limit}</code>`,
        ]
            .filter(Boolean)
            .join("\n"),
    ]
        .filter(Boolean)
        .join("\n\n");

    return screen(text, [
        [
            btn(
                `Request: ${channel.requestMode ? "On" : "Off"}`,
                "lock",
                channel.requestMode ? "success" : "primary",
                `pr:${channelId}`,
            ),
            btn(
                `Approve: ${channel.approve ? "On" : "Off"}`,
                "check",
                channel.approve ? "success" : "primary",
                `pv:${channelId}`,
            ),
        ],
        [
            btn("Time Limit", "time", "primary", `pt:${channelId}`),
            btn("Remove", "trash", "danger", `pd:channels:${channelId}`),
        ],
        [btn("Back", "back", "success", "pl:channels:0"), closeBtn()],
    ]);
}

function promptView(kind, error = "") {
    const hints = {
        admins: "Send the user ID, or forward a message from that user.",
        uploaders: "Send the user ID, or forward a message from that user.",
        channels:
            "Forward a post from the channel, or send its ID or @username.\nMake the bot an admin there first.",
        time: "Send a time such as <code>30m</code>, <code>2h</code> or <code>1d</code>.\nSend <code>0</code> for no limit.",
    };
    const back = kind === "time" ? "pl:channels:0" : `pl:${kind}:0`;
    const text = [
        header(
            "send",
            kind === "time" ? "Link Time Limit" : `Add ${KINDS[kind].title}`,
        ),
        error && `${tgEmoji("cross", "❌")} <b>${escapeHtml(error)}</b>`,
        hints[kind],
        "<i>Send /cancel to stop.</i>",
    ]
        .filter(Boolean)
        .join("\n\n");

    return screen(text, [[btn("Cancel", "cross", "danger", back)]]);
}

// ---------------------------------------------------------------- callbacks
export async function handlePanelCallback(query) {
    const data = query.data ?? "";
    const userId = query.from.id;
    const [action, first, second] = data.split(":");

    // any other button ends a pending panel input
    if (action !== "pa" && action !== "pt") await kv.delete(stateKey(userId));
    if (!/^p[laidyrvt]$/.test(action)) return false;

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
    const render = async (view) =>
        edit(
            chatId,
            messageId,
            (await view) ?? (await listView("channels", userId)),
        );

    const kind = ["pl", "pa", "pd", "py"].includes(action) ? first : "channels";
    if (!Object.hasOwn(KINDS, kind)) {
        await answer("Unknown list", true);
        return true;
    }
    if (action !== "pl" && !canEdit(userId, kind)) {
        await answer("Only the owner can change admins", true);
        return true;
    }

    const id = Number(["pd", "py"].includes(action) ? second : first);

    if (action === "pl") {
        await answer();
        await render(listView(kind, userId, Number(second) || 0));
    } else if (action === "pa" || action === "pt") {
        await Promise.all([
            kv.delete(`input:${userId}`),
            kv.delete(`link:${userId}`),
        ]);
        const mode = action === "pt" ? "time" : kind;
        await kv.set(
            stateKey(userId),
            { mode, chatId, messageId, channelId: id || null },
            { ttl: INPUT_TTL },
        );
        await answer();
        await render(promptView(mode));
    } else if (action === "pi") {
        await answer();
        await render(channelView(id));
    } else if (action === "pr" || action === "pv") {
        const channel = await Database.getChannel(id);
        const field = action === "pr" ? "requestMode" : "approve";
        if (channel)
            await Database.updateChannel(id, { [field]: !channel[field] });
        await answer(channel ? "Updated" : "Channel not found");
        await render(channelView(id));
    } else if (action === "pd") {
        await answer();
        const back = kind === "channels" ? `pi:${id}` : `pl:${kind}:0`;
        await render(
            screen(
                `${header("notif", "Remove?")}\n\nRemove <code>${id}</code> from ${KINDS[kind].title}?`,
                [
                    [
                        btn(
                            "Yes, remove",
                            "trash",
                            "danger",
                            `py:${kind}:${id}`,
                        ),
                        btn("Keep", "check", "success", back),
                    ],
                ],
            ),
        );
    } else if (action === "py") {
        if (kind === "admins") await Database.updateAdmin(id, false);
        else if (kind === "uploaders") await Database.updateUploader(id, false);
        else await Database.deleteChannel(id);
        await answer("Removed");
        await render(listView(kind, userId));
    }
    return true;
}

// ---------------------------------------------------------------- input
function userIdsFrom(message) {
    const origin = message.forward_origin;
    if (origin) {
        if (origin.type === "user" && !origin.sender_user.is_bot)
            return [origin.sender_user.id];
        throw new Error("Their account is hidden. Send the user ID instead.");
    }
    const parts = (message.text ?? "").trim().split(/[\s,]+/);
    if (!parts.every((p) => /^\d{4,15}$/.test(p)))
        throw new Error("Send a numeric user ID");
    return parts.map(Number);
}

function channelRefsFrom(message) {
    const origin = message.forward_origin;
    if (origin) {
        if (origin.type === "channel") return [origin.chat.id];
        throw new Error("Forward a post from a channel");
    }
    const parts = (message.text ?? "").trim().split(/[\s,]+/);
    if (!parts.every((p) => /^(-100\d+|@\w{4,})$/.test(p))) {
        throw new Error("Send a channel ID (-100…) or @username");
    }
    return parts;
}

async function addChannelRef(ref, botId) {
    const chat = await api.getChat({ chat_id: ref }).catch(() => null);
    const member =
        chat &&
        (await api
            .getChatMember({ chat_id: chat.id, user_id: botId })
            .catch(() => null));
    if (member?.status !== "administrator")
        throw new Error(`Make the bot an admin in ${ref} first`);
    if (!member.can_invite_users)
        throw new Error(`Give the bot "invite users" permission in ${ref}`);
    await Database.addChannel(chat.id);
}

async function applyInput(state, message) {
    if (state.mode === "time") {
        const text = (message.text ?? "").trim();
        const seconds = text === "0" ? 0 : parseDuration(text);
        await Database.updateChannel(state.channelId, { timeLimit: seconds });
        return;
    }
    if (state.mode === "channels") {
        const refs = channelRefsFrom(message);
        const { id: botId } = await api.getMe();
        for (const ref of refs) await addChannelRef(ref, botId);
        return;
    }
    const free = await getConfigValue("freeCredits");
    for (const id of userIdsFrom(message)) {
        await Database.addUser(id, free); // no effect if they already exist
        if (state.mode === "admins") await Database.updateAdmin(id, true);
        else await Database.updateUploader(id, true);
    }
}

// Call in the message handler. true = the message was used as input.
export async function handlePanelInput(message) {
    const userId = message.from.id;
    if (!(await isStaff(userId))) return false;

    const key = stateKey(userId);
    const state = await kv.get(key, { consistent: true });
    if (!state || state.chatId !== message.chat.id) return false;

    const { mode, chatId, messageId, channelId } = state;
    const text = message.text ?? "";
    const cancelled = /^\/cancel(@\w+)?$/.test(text);
    if (!cancelled && text.startsWith("/")) {
        await kv.delete(key);
        return false;
    }

    const cleanUp = () =>
        api
            .deleteMessage({ chat_id: chatId, message_id: message.message_id })
            .catch(() => {});

    let note = `${tgEmoji("cross", "❌")} <b>Cancelled</b>`;
    if (!cancelled) {
        if (mode !== "time" && !canEdit(userId, mode)) return false;
        try {
            await applyInput(state, message);
            note = `${tgEmoji("check", "✅")} <b>Saved</b>`;
        } catch (e) {
            await edit(
                chatId,
                messageId,
                await promptView(mode, e.description ?? e.message),
            );
            await cleanUp();
            return true; // keep waiting
        }
    }

    await kv.delete(key);
    await cleanUp();
    const view = mode === "time" ? await channelView(channelId, note) : null;
    await edit(
        chatId,
        messageId,
        view ??
            (await listView(
                mode === "time" ? "channels" : mode,
                userId,
                0,
                note,
            )),
    );
    return true;
}

// /admins, /uploaders, /channels
const open = (kind) => async (message) =>
    api.sendMessage({
        chat_id: message.chat.id,
        ...(await listView(kind, message.from.id)),
    });

export const panelCommands = {
    admins: open("admins"),
    uploaders: open("uploaders"),
    channels: open("channels"),
};
