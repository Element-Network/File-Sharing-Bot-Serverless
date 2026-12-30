import { api, db } from "sdk";
import { eq, desc } from "sdk/db";
import { errorLogs } from "../../schema.js";
import { Database } from "../database.js";
import { button, markup } from "../keyboard.js";
import { getEmojiId } from "../helper/emoji.js";
import { esc, nepalTime } from "../helper/errorLog.js";
import { OWNER_ID } from "../env.js";

const PAGE_SIZE = 5;
const isStaff = async (id) => id === OWNER_ID || (await Database.isAdmin(id));
const clip = (text, max) =>
    String(text).length > max ? `${String(text).slice(0, max)}…` : String(text);
const btn = (text, icon, style, data) =>
    button(text, {
        callback_data: data,
        style,
        icon_custom_emoji_id: getEmojiId(icon),
    });
const closeBtn = () => btn("Close", "cross", "danger", "close");
const when = (date) => (date ? nepalTime(date) : "unknown time");

async function listView(page = 0, note = "") {
    const total = await db.$count(errorLogs);
    const pages = Math.max(Math.ceil(total / PAGE_SIZE), 1);
    page = Math.min(Math.max(page, 0), pages - 1);
    const rows = await db
        .select()
        .from(errorLogs)
        .orderBy(desc(errorLogs.id))
        .limit(PAGE_SIZE)
        .offset(page * PAGE_SIZE)
        .all();

    const blocks = rows.map(
        (r) =>
            `<blockquote><b>#${r.id}</b>  •  <code>${esc(r.source)}</code>
${esc(clip(r.message, 140))}
<i>${when(r.createdAt)} • ${esc(r.actorName)}</i></blockquote>`,
    );
    const text = [
        "🚨 <b>Error Logs</b>",
        note,
        blocks.join("\n") || "✅ <b>No errors. Everything looks healthy.</b>",
        total &&
            `<b>Total:</b> <code>${total}</code>  •  <b>Page:</b> <code>${page + 1}/${pages}</code>\nTap a number for full details.`,
    ]
        .filter(Boolean)
        .join("\n\n");

    const keyboard = [];
    if (rows.length)
        keyboard.push(
            rows.map((r) =>
                button(`#${r.id}`, {
                    callback_data: `err_view:${r.id}:${page}`,
                    style: "primary",
                }),
            ),
        );
    const nav = [];
    if (page > 0)
        nav.push(btn("Newer", "prev", "primary", `err_list:${page - 1}`));
    if (page < pages - 1)
        nav.push(btn("Older", "next", "primary", `err_list:${page + 1}`));
    if (nav.length) keyboard.push(nav);
    keyboard.push([
        btn("Refresh", "reset", "success", "err_list:0"),
        ...(total ? [btn("Clear All", "trash", "danger", "err_ask")] : []),
    ]);
    keyboard.push([closeBtn()]);
    return [text, keyboard];
}

async function detailView(id, page) {
    const r = await db
        .select()
        .from(errorLogs)
        .where(eq(errorLogs.id, id))
        .get();
    if (!r) return listView(page, "⚠️ <b>That error was already deleted.</b>");

    const text = [
        `🐞 <b>Error #${r.id}</b>`,
        [
            `<b>Time:</b> <code>${when(r.createdAt)}</code>`,
            `<b>Source:</b> <code>${esc(r.source)}</code>`,
            `<b>User:</b> ${r.actorId ? `<a href="tg://user?id=${r.actorId}">${esc(r.actorName)}</a> (<code>${r.actorId}</code>)` : esc(r.actorName)}`,
            r.chatId && `<b>Chat:</b> <code>${r.chatId}</code>`,
            r.target && `<b>Target:</b> <code>${esc(r.target)}</code>`,
        ]
            .filter(Boolean)
            .join("\n"),
        `<b>Message</b>\n<pre>${esc(r.message)}</pre>`,
        r.extra && `<b>Details</b>\n<pre>${esc(r.extra)}</pre>`,
        r.stack &&
            `<b>Stack trace</b>\n<blockquote expandable><code>${esc(clip(r.stack, 1500))}</code></blockquote>`,
    ]
        .filter(Boolean)
        .join("\n\n");

    return [
        text,
        [
            [
                btn("Back", "back", "success", `err_list:${page}`),
                btn("Delete", "trash", "danger", `err_del:${r.id}:${page}`),
            ],
            [closeBtn()],
        ],
    ];
}

const options = ([text, rows]) => ({
    text,
    parse_mode: "HTML",
    reply_markup: markup(rows),
    link_preview_options: { is_disabled: true },
});

export async function handleErrorCallback(query) {
    const [action, a, b] = (query.data ?? "").split(":");
    if (!action.startsWith("err_")) return false;
    const answer = (text, alert = false) =>
        api.answerCallbackQuery({
            callback_query_id: query.id,
            ...(text && { text, show_alert: alert }),
        });

    if (!query.message || !(await isStaff(query.from.id)))
        return (answer("Admins only", true), true);

    let view;
    if (action === "err_list") view = await listView(Number(a) || 0);
    else if (action === "err_view")
        view = await detailView(Number(a), Number(b) || 0);
    else if (action === "err_del") {
        await db
            .delete(errorLogs)
            .where(eq(errorLogs.id, Number(a)))
            .run();
        view = await listView(
            Number(b) || 0,
            `✅ <b>Deleted #${Number(a)}</b>`,
        );
    } else if (action === "err_ask") {
        view = [
            "⚠️ <b>Delete every saved error?</b>",
            [
                [
                    btn("Yes, clear", "trash", "danger", "err_clear"),
                    btn("Keep", "check", "success", "err_list:0"),
                ],
            ],
        ];
    } else if (action === "err_solve") {
        await db
            .delete(errorLogs)
            .where(eq(errorLogs.id, Number(a)))
            .run();
        await answer("Marked as solved and deleted");
        await api.editMessageReplyMarkup({
            chat_id: query.message.chat.id,
            message_id: query.message.message_id,
            reply_markup: {
                inline_keyboard: [
                    [
                        {
                            text: `☑️ Solved by ${query.from.first_name}`,
                            callback_data: "err_done",
                        },
                    ],
                ],
            },
        });
        return true;
    } else if (action === "err_clear") {
        await db.delete(errorLogs).run();
        view = await listView(0, "✅ <b>All errors cleared.</b>");
    } else return (answer(), true);

    await answer();
    try {
        await api.editMessageText({
            chat_id: query.message.chat.id,
            message_id: query.message.message_id,
            ...options(view),
        });
    } catch (e) {
        if (!String(e.description).includes("message is not modified")) throw e;
    }
    return true;
}

export const errorCommands = {
    errors: async (message) =>
        api.sendMessage({
            chat_id: message.chat.id,
            ...options(await listView()),
        }),
};
