import { api, db } from "sdk";
import { errorLogs } from "../../schema.js";
import { ERROR_DB_CHANNEL_ID } from "../env.js";
import { getConfigValue } from "../config.js";

export const esc = (val) =>
    String(val ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;");

export function nepalTime(date = new Date()) {
    const d = new Date(date.getTime() + (5 * 60 + 45) * 60 * 1000);
    const [day, time] = d.toISOString().slice(0, 19).split("T");
    return `${day.split("-").reverse().join("-")} ${time} NPT`;
}

// keeps API keys and bot tokens out of the database and the alerts
const redact = (text) =>
    String(text)
        .replace(/\b(api|apikey|api_key|key|token)=[^&\s"']+/gi, "$1=***")
        .replace(/\b\d{6,}:[\w-]{30,}\b/g, "***");

function stringify(extra) {
    if (!extra) return null;
    if (typeof extra === "string") return extra;
    try {
        return JSON.stringify(extra);
    } catch {
        return String(extra); // circular or BigInt values
    }
}

export async function logErrorOnly(
    sourceFn,
    err,
    {
        actor = null,
        chat = null,
        target = null,
        extra = null,
        errorChannelId = ERROR_DB_CHANNEL_ID,
    } = {},
) {
    const source = String(sourceFn || "unknown").slice(0, 120);
    const message = redact(
        err?.message || err?.description || err || "Unknown error",
    ).slice(0, 500);
    const stack = err?.stack ? redact(err.stack).slice(0, 1500) : null;
    const actorId = actor?.id ?? null;
    const actorName = actor
        ? [actor.first_name, actor.last_name].filter(Boolean).join(" ") ||
          String(actor.id)
        : "System";
    const chatId = chat?.id ?? null;
    const extraText = extra ? redact(stringify(extra)).slice(0, 500) : null;
    const targetText = target ? String(target).slice(0, 160) : null;

    // 1. save, so /errors can show it even if the alert fails
    let errorId = null;
    try {
        const result = await db
            .insert(errorLogs)
            .values({
                source,
                message,
                stack,
                actorId,
                actorName: actorName.slice(0, 120),
                chatId,
                target: targetText,
                extra: extraText,
                createdAt: new Date(),
            })
            .run();
        errorId = result.lastInsertRowid;
    } catch (e) {
        console.error("Could not save error log:", e);
    }

    // 2. alert the channel
    try {
        let channel = errorChannelId;
        try {
            channel = (await getConfigValue("logChannel")) || channel;
        } catch (e) {
            console.error("Could not read logChannel:", e);
        }
        const targetCh = String(channel || "").trim();
        if (!targetCh || String(chatId) === targetCh) return;

        const lines = [
            "🚨 <b>Runtime Error Alert</b>",
            `• <b>Time:</b> <code>${nepalTime()}</code>`,
            `• <b>Source:</b> <code>${esc(source)}</code>`,
            `• <b>Actor:</b> ${actorId ? `<a href="tg://user?id=${actorId}">${esc(actorName)}</a> (<code>${actorId}</code>)` : esc(actorName)}`,
            chatId && `• <b>Chat:</b> <code>${chatId}</code>`,
            targetText && `• <b>Target:</b> <code>${esc(targetText)}</code>`,
            `• <b>Error:</b> <code>${esc(message)}</code>`,
            extraText && `• <b>Details:</b> <code>${esc(extraText)}</code>`,
            stack &&
                `\n<blockquote expandable><code>${esc(stack.slice(0, 1200))}</code></blockquote>`,
            "\nOpen /errors to see the history.",
        ].filter(Boolean);

        await api.sendMessage({
            chat_id: targetCh,
            text: lines.join("\n"),
            parse_mode: "HTML",
            link_preview_options: { is_disabled: true },
            ...(errorId && {
                reply_markup: {
                    inline_keyboard: [
                        [
                            {
                                text: "✅ Solved",
                                callback_data: `err_solve:${errorId}`,
                                style: "success",
                            },
                        ],
                    ],
                },
            }),
        });
    } catch (e) {
        console.error("Could not send error alert:", e);
    }
}
