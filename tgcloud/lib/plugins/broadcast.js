import { api, db, kv, tasks } from "sdk";
import { eq, gt, asc, sql } from "sdk/db";
import { users } from "../../schema.js";
import { Database } from "../database.js";
import { button, markup } from "../keyboard.js";
import { logErrorOnly } from "../helper/errorLog.js";
import { parseDuration, formatDuration, pySplit } from "../helper/helper.js";
import { OWNER_ID } from "../env.js";

const BATCH = 25; // messages per task run
const MAX_DELETE_AFTER = 86400; // a task can wait 24 hours at most
const DELETE_WINDOW = 7200; // the Delete button works for 2 hours
const RECORD_TTL = 14400; // kept longer, so a late delete can still finish
const PURGE_KEYS = 5; // saved batches removed per task run
const LOCK = "bc:lock";
const LOCK_TTL = 3600;

const metaKey = (id) => `bcmeta:${id}`;
const sentPrefix = (id) => `bcsent:${id}:`;
const cancelKey = (id) => `bccancel:${id}`;
const albumPrefix = (groupId) => `album:${groupId}:`;

const isStaff = async (id) => id === OWNER_ID || (await Database.isAdmin(id));
const esc = (v) =>
    String(v ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;");
const cbk = (text, data, style = "primary") =>
    button(text, { callback_data: data, style });
const send = (chatId, text, rows) =>
    api.sendMessage({
        chat_id: chatId,
        text,
        parse_mode: "HTML",
        ...(rows && { reply_markup: markup(rows) }),
    });
const setButtons = (chatId, messageId, rows) =>
    api
        .editMessageReplyMarkup({
            chat_id: chatId,
            message_id: messageId,
            reply_markup: markup(rows),
        })
        .catch(() => {});
const deleteRows = (id) => [
    [cbk("🗑 Delete broadcast", `bc_del:${id}`, "danger")],
];

// ------------------------------------------------------------------ albums
// call for every album item a staff member sends
export async function rememberAlbum(message) {
    await kv.set(
        `${albumPrefix(message.media_group_id)}${message.message_id}`,
        1,
        { ttl: 2592000 },
    );
}

async function albumIds(groupId) {
    const { keys } = await kv.list({ prefix: albumPrefix(groupId) });
    return keys.map((key) => Number(key.split(":")[2])).sort((a, b) => a - b);
}

// ------------------------------------------------------------------ /b flags
export function parseFlags(text) {
    const flags = { pin: false, forward: false, deleteAfter: 0 };
    let wantsTime = false;
    let time = "";

    for (const arg of pySplit(text, null).slice(1)) {
        if (!arg.startsWith("-")) {
            time += arg;
            continue;
        }
        const letters = arg.slice(1).toLowerCase();
        if (!/^[pft]+$/.test(letters))
            throw new Error(`Unknown option: ${arg}`);
        flags.pin ||= letters.includes("p");
        flags.forward ||= letters.includes("f");
        wantsTime ||= letters.includes("t");
    }

    if (time && !wantsTime)
        throw new Error("Add -t before the time, like: /b -t 1h");
    if (wantsTime) {
        flags.deleteAfter = parseDuration(time);
        if (flags.deleteAfter <= 0 || flags.deleteAfter > MAX_DELETE_AFTER) {
            throw new Error("Delete time must be between 1s and 24h");
        }
    }
    return flags;
}

// ------------------------------------------------------------------ progress
function report(job, title) {
    const done = job.ok + job.blocked + job.failed;
    const ratio = job.total ? Math.min(done / job.total, 1) : 1;
    const filled = Math.round(ratio * 12);
    const check = job.mode === "check";

    return [
        `<b>${title}</b>`,
        `<code>${"▰".repeat(filled)}${"▱".repeat(12 - filled)}</code> <b>${Math.floor(ratio * 100)}%</b>`,
        [
            `👥 Processed: <code>${done}/${job.total}</code>`,
            `✅ ${check ? "Live" : "Sent"}: <code>${job.ok}</code>`,
            `🚫 Blocked or deleted: <code>${job.blocked}</code>`,
            `⚠️ Failed: <code>${job.failed}</code>`,
            !check && `🗑 Removed from bot: <code>${job.removed}</code>`,
        ]
            .filter(Boolean)
            .join("\n"),
    ].join("\n\n");
}

async function show(job, title, rows) {
    await api
        .editMessageText({
            chat_id: job.adminChat,
            message_id: job.statusId,
            text: report(job, title),
            parse_mode: "HTML",
            reply_markup: markup(rows),
        })
        .catch(() => {}); // a missed progress update must not stop the job
}

const runningRows = (job) => [
    [
        cbk(
            job.mode === "check" ? "✖ Cancel" : "✖ Cancel & delete sent",
            `bc_stop:${job.id}`,
            "danger",
        ),
    ],
];

async function finish(job, title) {
    await kv.delete(LOCK);
    await show(
        job,
        title,
        job.mode === "send" && job.ok ? deleteRows(job.id) : [],
    );
}

// ------------------------------------------------------------------ start
async function start(adminChat, data) {
    const id = `${adminChat}-${Date.now()}`;
    if (!(await kv.add(LOCK, id, { ttl: LOCK_TTL }))) {
        return send(
            adminChat,
            "⏳ <b>Another broadcast or check is running.</b>",
            [[cbk("Stop it", "bc_stop:current", "danger")]],
        );
    }

    try {
        const total = await db.$count(users);
        const status = await send(adminChat, "⏳ <b>Starting…</b>");
        if (data.mode === "send") {
            await kv.set(
                metaKey(id),
                { startedAt: Date.now() },
                { ttl: RECORD_TTL },
            );
        }
        await tasks.enqueue("broadcast", {
            ...data,
            id,
            adminChat,
            statusId: status.message_id,
            total,
            cursor: 0,
            ok: 0,
            blocked: 0,
            failed: 0,
            removed: 0,
            errors: 0,
        });
    } catch (e) {
        await kv.delete(LOCK);
        throw e;
    }
}

// ------------------------------------------------------------------ sending
const isGone = (e) =>
    e.code === 403 ||
    /chat not found|user is deactivated|peer_id_invalid/i.test(
        e.description ?? "",
    );

// premium users, staff and banned users are never removed
async function removeIfAllowed(user) {
    const premium =
        user.expirePremium && user.expirePremium.getTime() > Date.now();
    if (
        premium ||
        user.isAdmin ||
        user.isUploader ||
        user.isBan ||
        user.id === OWNER_ID
    )
        return false;
    await Database.deleteUser(user.id);
    return true;
}

// returns the IDs of the messages sent to this user
async function deliver(job, chatId) {
    if (job.mode === "check") {
        await api.sendChatAction({ chat_id: chatId, action: "typing" });
        return [];
    }
    const from = { chat_id: chatId, from_chat_id: job.fromChat };
    let ids;

    if (job.messageIds.length > 1) {
        // keeps the album grouped, with the captions exactly as sent
        const params = { ...from, message_ids: job.messageIds };
        const sent = job.forward
            ? await api.forwardMessages(params)
            : await api.copyMessages(params);
        ids = sent.map((m) => m.message_id);
    } else {
        const params = { ...from, message_id: job.messageIds[0] };
        const sent = job.forward
            ? await api.forwardMessage(params)
            : await api.copyMessage({
                  ...params,
                  ...(job.replyMarkup && { reply_markup: job.replyMarkup }),
              });
        ids = [sent.message_id];
    }

    if (job.pin && ids.length) {
        await api
            .pinChatMessage({ chat_id: chatId, message_id: ids[0] })
            .catch(() => {});
    }
    return ids;
}

// items: [[chatId, messageId], ...]
export async function deleteItems(items) {
    const byChat = new Map();
    for (const [chatId, messageId] of items) {
        if (!byChat.has(chatId)) byChat.set(chatId, []);
        byChat.get(chatId).push(messageId);
    }
    for (const [chatId, ids] of byChat) {
        try {
            await api.deleteMessages({ chat_id: chatId, message_ids: ids });
        } catch (e) {
            if (e.parameters?.retry_after) throw e;
            console.warn("Could not delete for", chatId, e.description);
        }
    }
}

export async function runBroadcast(job) {
    const check = job.mode === "check";
    const sent = [];
    let wait = 0;

    try {
        if ((await kv.get(LOCK, { consistent: true })) !== job.id) return;
        await kv.set(LOCK, job.id, { ttl: LOCK_TTL });

        const size = Math.max(
            Math.floor(BATCH / (job.messageIds?.length ?? 1)),
            1,
        );
        const batch = await db
            .select()
            .from(users)
            .where(gt(users.id, job.cursor))
            .orderBy(asc(users.id))
            .limit(size)
            .all();

        for (const user of batch) {
            try {
                const ids = await deliver(job, user.id);
                sent.push(...ids.map((id) => [user.id, id]));
                job.ok++;
            } catch (e) {
                if (e.parameters?.retry_after) {
                    wait = e.parameters.retry_after; // resume from this same user
                    break;
                }
                if (isGone(e)) {
                    job.blocked++;
                    if (!check && (await removeIfAllowed(user))) job.removed++;
                } else {
                    job.failed++;
                    console.warn(
                        "Broadcast failed for",
                        user.id,
                        e.description,
                    );
                }
            }
            job.cursor = user.id;
        }

        if (sent.length) {
            // remember what was sent, so it can be deleted later
            const record = `${sentPrefix(job.id)}${sent[0][0]}`;
            await kv.set(record, sent, { ttl: RECORD_TTL });
            // cancelled while this batch was sending: take it back now
            if (await kv.get(cancelKey(job.id), { consistent: true })) {
                await deleteItems(sent);
                return kv.delete(record);
            }
            if (job.deleteAfter) {
                await tasks.enqueue(
                    "deleteBroadcast",
                    { items: sent },
                    { delay: job.deleteAfter },
                );
            }
        }
        if ((await kv.get(LOCK, { consistent: true })) !== job.id) return;

        if (!wait && batch.length < size) {
            return finish(
                job,
                check ? "✅ Live user check finished" : "✅ Broadcast finished",
            );
        }

        const title = wait
            ? `⏸ Telegram limit, resuming in ${formatDuration(wait)}`
            : check
              ? "🔎 Checking users…"
              : "📢 Broadcasting…";
        await show(job, title, runningRows(job));
        await tasks.enqueue("broadcast", job, {
            delay: Math.min(wait || 1, MAX_DELETE_AFTER),
        });
    } catch (e) {
        await logErrorOnly("broadcast", e, {
            extra: { cursor: job.cursor, ok: job.ok },
        });
        // carry on after the last user already handled, so nobody gets it twice
        job.errors++;
        if (job.errors <= 3)
            await tasks.enqueue("broadcast", job, { delay: 30 });
        else await finish(job, "❌ Stopped after repeated errors. See /errors");
    }
}

// ------------------------------------------------------------------ deleting
export async function runPurge(job) {
    try {
        const { keys, cursor } = await kv.list({
            prefix: sentPrefix(job.id),
            limit: PURGE_KEYS,
            cursor: job.cursor ?? null,
        });
        for (const key of keys) {
            const items = await kv.get(key);
            if (!items) continue;
            await deleteItems(items);
            await kv.delete(key);
            job.deleted += items.length;
        }
        job.cursor = cursor;

        await api
            .editMessageText({
                chat_id: job.adminChat,
                message_id: job.statusId,
                parse_mode: "HTML",
                text: `<b>${cursor ? "🗑 Deleting broadcast…" : "✅ Broadcast deleted"}</b>\n\nMessages removed: <code>${job.deleted}</code>`,
            })
            .catch(() => {});

        if (cursor) await tasks.enqueue("deleteBroadcast", job, { delay: 1 });
    } catch (e) {
        if (e.parameters?.retry_after) {
            return tasks.enqueue("deleteBroadcast", job, {
                delay: e.parameters.retry_after,
            });
        }
        await logErrorOnly("purgeBroadcast", e, { extra: { id: job.id } });
    }
}

const startPurge = (id, message, delay = 0) =>
    tasks.enqueue(
        "deleteBroadcast",
        {
            id,
            adminChat: message.chat.id,
            statusId: message.message_id,
            cursor: null,
            deleted: 0,
        },
        delay ? { delay } : undefined,
    );

const canDelete = async (id) => {
    const meta = await kv.get(metaKey(id), { consistent: true });
    return Boolean(meta && Date.now() - meta.startedAt <= DELETE_WINDOW * 1000);
};

// ------------------------------------------------------------------ commands
const HELP = `❌ <b>Reply message not found.</b>
Use the command as a reply to the message you want to send.

<code>/b</code> copy to all users
<code>/b -p</code> pin it
<code>/b -f</code> forward with sender name
<code>/b -t 1h</code> delete after a time (max 24h)
<code>/b -pft 1h</code> all together`;

async function broadcast(message) {
    const reply = message.reply_to_message;
    if (!reply) return send(message.chat.id, HELP);

    let flags;
    try {
        flags = parseFlags(message.text);
    } catch (e) {
        return send(message.chat.id, `❌ <b>${esc(e.message)}</b>`);
    }

    let messageIds = [reply.message_id];
    if (reply.media_group_id) {
        messageIds = await albumIds(reply.media_group_id);
        if (messageIds.length < 2) {
            return send(
                message.chat.id,
                "❌ <b>I don't have the whole album.</b>\nSend it to me again, then reply with /b.",
            );
        }
    }

    await start(message.chat.id, {
        mode: "send",
        fromChat: message.chat.id,
        messageIds,
        replyMarkup: reply.reply_markup ?? null,
        ...flags,
    });
}

async function usersStats(message) {
    const now = Math.floor(Date.now() / 1000);
    const [total, premium, banned] = await Promise.all([
        db.$count(users),
        db.$count(users, sql`${users.expirePremium} > ${now}`),
        db.$count(users, eq(users.isBan, true)),
    ]);
    await send(
        message.chat.id,
        `👥 <b>Users</b>

<blockquote>Total: <code>${total}</code>
💎 Premium: <code>${premium}</code>
🚫 Banned: <code>${banned}</code></blockquote>
Tap below to check who can still receive messages.`,
        [
            [cbk("🔎 Check live users", "bc_check", "success")],
            [cbk("✖ Close", "close", "danger")],
        ],
    );
}

// ------------------------------------------------------------------ callbacks
export async function handleBroadcastCallback(query) {
    const data = query.data ?? "";
    if (!data.startsWith("bc_")) return false;
    const [action, arg] = data.split(":");
    const message = query.message;
    const answer = (text, alert = false) =>
        api.answerCallbackQuery({
            callback_query_id: query.id,
            ...(text && { text, show_alert: alert }),
        });

    if (!message || !(await isStaff(query.from.id)))
        return (answer("Admins only", true), true);

    if (action === "bc_check") {
        await answer();
        await start(message.chat.id, { mode: "check" });
    } else if (action === "bc_stop") {
        const current = await kv.get(LOCK, { consistent: true });
        const id = arg === "current" ? current : arg;
        if (!id || id !== current)
            return (answer("It's no longer running", true), true);

        const isSend = Boolean(await kv.get(metaKey(id), { consistent: true }));
        await kv.set(cancelKey(id), 1, { ttl: RECORD_TTL });
        await kv.delete(LOCK);
        await answer(isSend ? "Cancelling and deleting" : "Cancelled");
        await api.editMessageText({
            chat_id: message.chat.id,
            message_id: message.message_id,
            parse_mode: "HTML",
            text: isSend
                ? "<b>✖ Cancelled. Deleting sent messages…</b>"
                : "<b>✖ Cancelled</b>",
        });
        // a short delay lets the batch in progress save what it sent
        if (isSend) await startPurge(id, message, 5);
    } else if (action === "bc_del" || action === "bc_yes") {
        if (!(await canDelete(arg))) {
            await answer("Older than 2 hours, so it can't be deleted", true);
            await setButtons(message.chat.id, message.message_id, []);
        } else if (action === "bc_del") {
            await answer();
            await setButtons(message.chat.id, message.message_id, [
                [cbk("Yes, delete for everyone", `bc_yes:${arg}`, "danger")],
                [cbk("Keep", `bc_keep:${arg}`, "success")],
            ]);
        } else if (!(await kv.add(`bcpurge:${arg}`, 1, { ttl: RECORD_TTL }))) {
            await answer("Already deleting", true);
        } else {
            await answer("Deleting");
            await setButtons(message.chat.id, message.message_id, []);
            await startPurge(arg, message);
        }
    } else if (action === "bc_keep") {
        await answer();
        await setButtons(message.chat.id, message.message_id, deleteRows(arg));
    } else {
        await answer();
    }
    return true;
}

export const broadcastCommands = { b: broadcast, users: usersStats };
