import {
    pySplit,
    safeFormat,
    randomChoice,
    formatDuration,
} from "../helper/helper.js";
import { changeFormat, getEmojiId } from "../helper/emoji.js";
import { button, markup } from "../keyboard.js";
import { decode } from "../helper/crypto.js";

import { api, tasks } from "sdk";
import { CLOSE_BTN, getConfigValue, trSmallCaps } from "../config.js";
import { Database } from "../database.js";
import { logErrorOnly } from "../helper/errorLog.js";
import { getBotUsername } from "../env.js";
import { createToken, tokenSystem } from "../helper/shornter.js";
import { simpleEncode } from "../helper/crypto.js";

const MAX_FILES = 100;

const esc = (v) =>
    String(v ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;");

const styled = (text) => trSmallCaps(changeFormat(text));

const TXT_FETCH_FAIL = styled(
    "<b><i>{TG:cross|❌} Something went wrong while fetching files ! {TG:cross|❌}</i></b>",
);
const TXT_DECODE_FAIL = styled(
    "<b><i>{TG:cross|❌} Failed to decode the message ! {TG:cross|❌}</i></b>",
);
const TXT_INVALID_REQ = styled(
    "<b>{TG:cross|❌} Invalid request link ! {TG:cross|❌}</b>",
);
const DB_INVALID_CHANNEL = styled(
    "<b>{TG:cross|❌} Invalid Channel ID ! {TG:cross|❌}</b>",
);
const TXT_BAD_LINK = styled(
    "<b><i>{TG:cross|❌} Invalid or corrupted link {TG:cross|❌}</i></b>",
);
const TXT_FETCH = styled(
    "<b><i>{TG:search|🔍} Fetching your files from database...</i></b>",
);
const TXT_NO_FILES = styled(
    "<b><i>{TG:info|🔍} No files found in database.</i></b>",
);
const TXT_NO_CREDITS = styled(
    "<b>{TG:wallet|🪙} You need credits or premium to get this file.</b>",
);

// saved text, or a fallback while it's still empty
export const getText = async (key, fallback) =>
    changeFormat((await getConfigValue(key)) || fallback);

export const btn = (label, icon, style, action) =>
    button(trSmallCaps(label), {
        ...action,
        style,
        icon_custom_emoji_id: getEmojiId(icon),
    });

const editFail = (msg, text = TXT_FETCH_FAIL) =>
    api.editMessageText({
        chat_id: msg.chat.id,
        message_id: msg.message_id,
        text,
        parse_mode: "HTML",
    });

const remove = (msg) =>
    api.deleteMessage({ chat_id: msg.chat.id, message_id: msg.message_id });

async function showStartMessage(message) {
    const rows = [
        [
            btn("Channels", "channel", "primary", {
                callback_data: "zchannelzzzz",
            }),
            btn("About", "info", "primary", { callback_data: "about" }),
        ],
        [btn("Close", "cross", "danger", { callback_data: "close" })],
    ];

    const ownerLink = await getConfigValue("ownerLink");
    if (ownerLink) {
        rows.unshift([btn("Owner", "crown", "success", { url: ownerLink })]);
    }

    const user = message.from;
    const text = safeFormat(
        await getText("startTxt", "<b>{TG:sparkles|✨} Hey {mention}!</b>"),
        {
            first: esc(user.first_name),
            last: esc(user.last_name),
            username: user.username ? `@${user.username}` : "",
            mention: `<a href="tg://user?id=${user.id}">${esc(user.first_name)}</a>`,
            id: user.id,
        },
    );

    const startPics = await getConfigValue("startPics");

    await api.sendMessage({
        chat_id: message.chat.id,
        text,
        parse_mode: "HTML",
        reply_markup: markup(rows),
        link_preview_options: startPics.length
            ? {
                  url: randomChoice(startPics),
                  show_above_text: true,
                  prefer_large_media: true,
              }
            : { is_disabled: true },
    });
}

// "req:<channelId>:<seconds>" -> join-request invite link
async function reqCommand(tempMsg, decoded, payload) {
    const parts = decoded.split(":");
    const channelId = Number(parts[1]);
    if (parts.length !== 3 || !channelId)
        return editFail(tempMsg, TXT_INVALID_REQ);

    const timeSec = Math.max(Number(parts[2]) || 0, 0);
    const invite = await api.createChatInviteLink({
        chat_id: channelId,
        creates_join_request: true,
        ...(timeSec && {
            expire_date: Math.floor(Date.now() / 1000) + timeSec,
        }),
    });
    const chat = await api.getChat({ chat_id: channelId });
    const members = await api.getChatMemberCount({ chat_id: channelId });

    const expiry = timeSec
        ? `ʟɪɴᴋ ᴇxᴘɪʀᴇs ɪɴ ${formatDuration(timeSec)}`
        : "ʟɪɴᴋ ᴅᴏᴇs ɴᴏᴛ ᴇxᴘɪʀᴇ";

    const startPics = await getConfigValue("startPics");
    await api.sendMessage({
        chat_id: tempMsg.chat.id,
        parse_mode: "HTML",
        link_preview_options: startPics.length
            ? {
                  url: randomChoice(startPics),
                  show_above_text: true,
                  prefer_large_media: true,
              }
            : { is_disabled: true },
        text: changeFormat(`<b>{TG:link|🔗} ʜᴇʀᴇ ɪs ʏᴏᴜʀ ʟɪɴᴋ ꜰᴏʀ ${esc(chat.title || "This Channel")}!</b>
{LINE}
<b>{TG:stats|📊} sᴜʙs ➜</b> <code>${members}</code>

<blockquote><b>{TG:time|⏳} ${expiry}</b></blockquote>`),
        reply_markup: markup([
            [
                btn("Join Channel", "link", "success", {
                    url: invite.invite_link,
                }),
            ],
            [
                btn("Reload", "reset", "primary", {
                    url: `https://t.me/${await getBotUsername()}?start=${payload}`,
                }),
                btn("Close", "cross", "danger", { callback_data: "close" }),
            ],
        ]),
    });
    await remove(tempMsg);
}

function divExact(value, divisor) {
    const num = BigInt(value);
    const div = BigInt(divisor);
    if (div === 0n || num % div !== 0n) throw new Error("Invalid message ID");
    return Number(num / div);
}

// "get-<id>" or "get-<start>-<end>", each ID multiplied by the channel ID
function parseIds(decoded, channelAbs) {
    const parts = decoded.split("-");
    if (parts.length !== 2 && parts.length !== 3) return [];

    try {
        const [start, end = start] = parts
            .slice(1)
            .map((p) => divExact(p, channelAbs));
        const count = Math.min(Math.abs(end - start) + 1, MAX_FILES);
        const step = start <= end ? 1 : -1;
        return Array.from({ length: count }, (_, i) => start + i * step);
    } catch {
        return [];
    }
}

async function sendCreditNotice(userId, sent) {
    if ((await getConfigValue("shortenerMode")) !== "credit") return;
    if (await Database.isPremium(userId)) return;

    const user = await Database.getUser(userId);
    const label = user.freeCredits
        ? `🆓 Free used: ${user.usedCredits}/${user.freeCredits}`
        : `🪙 Credits used: ${user.usedCredits}/${user.totalCredits}`;

    const notice = await api.sendMessage({
        chat_id: userId,
        text: `<b>${label} • Remaining: ${user.credits}</b>`,
        parse_mode: "HTML",
        reply_markup: markup([
            [
                btn("Buy Premium", "vip", "success", {
                    callback_data: "buy_premuim",
                }),
                CLOSE_BTN,
            ],
        ]),
    });
    sent.push(notice.message_id);
}

async function sendUserFiles(tempMsg, ids, dbChannel, decoded = null) {
    await editFail(tempMsg, TXT_FETCH);

    const caption = await getConfigValue("customCaption");
    const protect = Boolean(await getConfigValue("protectContent"));
    const channelUrl = (await getConfigValue("channelButton"))
        ? await getConfigValue("channelButtonUrl")
        : "";

    const sent = [];
    for (const id of ids) {
        try {
            const copy = await api.copyMessage({
                chat_id: tempMsg.chat.id,
                from_chat_id: dbChannel,
                message_id: id,
                protect_content: protect,
                ...(caption && { caption, parse_mode: "HTML" }),
                ...(channelUrl && {
                    reply_markup: markup([
                        [
                            button(trSmallCaps("Update Channel"), {
                                url: channelUrl,
                            }),
                        ],
                    ]),
                }),
            });
            sent.push(copy.message_id);
        } catch (e) {
            console.warn("Could not copy", id, e.description);
        }
    }

    if (!sent.length) {
        await editFail(tempMsg, TXT_NO_FILES);
        return false;
    }
    await sendCreditNotice(tempMsg.chat.id, sent);

    const delay = await getConfigValue("autoDeleteTime"); // seconds
    if (delay && (await getConfigValue("autoDelete"))) {
        let statusMsg = await api.sendMessage({
            chat_id: tempMsg.chat.id,
            text: trSmallCaps(
                `<b><i>This file will be automatically deleted in ${formatDuration(delay)}. Please ensure you have saved any necessary content before this time.</i></b>`,
            ),
            parse_mode: "HTML",
        });

        await tasks.enqueue(
            "startDeleteMsg",
            {
                chatId: tempMsg.chat.id,
                messageIds: sent,
                statusMsg: statusMsg,
                decoded: decoded,
            },
            { delay: Math.min(delay, 86400) },
        );
    }
    await remove(tempMsg);
    return true;
}

async function handleFileLink(message, tempMsg, decoded, unlocked = false) {
    const dbChannel = Number(await getConfigValue("dbChannel"));
    if (!dbChannel) return editFail(tempMsg, DB_INVALID_CHANNEL);

    const ids = parseIds(decoded, Math.abs(dbChannel));
    if (!ids.length) return editFail(tempMsg, TXT_BAD_LINK);

    const userId = message.from.id;
    const mode = await getConfigValue("shortenerMode");
    let allowed =
        unlocked ||
        mode === "default" ||
        (await Database.isPremium(userId)) ||
        (await Database.isVerified(userId));

    let spent = false;
    if (!allowed && mode === "credit") {
        spent = await Database.useCredits(userId, 1);
        allowed = spent;
    }

    if (!allowed) {
        await createToken(message, decoded);
        await remove(tempMsg);
        return;
    }

    const delivered = await sendUserFiles(tempMsg, ids, dbChannel, decoded);
    if (!delivered && spent) await Database.refundCredit(userId);
}

export async function startCommand(message) {
    const tempMsg = await api.sendMessage({
        chat_id: message.chat.id,
        text: await getText("waitTxt", "<b>{TG:time|⏳} Processing...</b>"),
        parse_mode: "HTML",
    });

    try {
        await remove(message);

        if (await Database.isUserBan(message.from.id)) {
            await editFail(
                tempMsg,
                await getText("banTxt", "<b>You are banned.</b>"),
            );
            return;
        }

        const [, argument] = pySplit(message.text ?? "", null, 1);
        if (!argument) {
            await showStartMessage(message);
            await remove(tempMsg);
            return;
        }

        if (argument == "start" || argument.startsWith("ref")) {
            await showStartMessage(message);
            await remove(tempMsg);
            return;
        }

        let decoded;
        try {
            decoded = decode(argument);
        } catch {
            await editFail(tempMsg, TXT_DECODE_FAIL);
            return;
        }

        if (decoded.startsWith("req:")) {
            await reqCommand(tempMsg, decoded, argument);
            return;
        }

        if (decoded.startsWith("tk:")) {
            const referLink = await tokenSystem(message, decoded, tempMsg);
            if (referLink) {
                await handleFileLink(message, tempMsg, decode(referLink), true);
            }
            return;
        }

        await handleFileLink(message, tempMsg, decoded);
    } catch (e) {
        await logErrorOnly("start_command", e, {
            actor: message.from,
            chat: message.chat,
        });
        await editFail(tempMsg);
    }
}

export async function reqCommandHandler(message) {
    const [, channelId, timeArg = "120"] = pySplit(message.text ?? "", null);
    const timeLimit = Number(timeArg);

    if (
        !/^-100\d+$/.test(channelId ?? "") ||
        !Number.isInteger(timeLimit) ||
        timeLimit < 0
    ) {
        await api.sendMessage({
            chat_id: message.chat.id,
            text: "<b>Usage:</b> <code>/req channel_id seconds</code>",
            parse_mode: "HTML",
        });
        return;
    }

    const payload = simpleEncode(`req:${channelId}:${timeLimit}`);
    const link = `https://t.me/${await getBotUsername()}?start=${payload}`;

    await api.sendMessage({
        chat_id: message.chat.id,
        text: `<b>Request Link:</b> ${link}`,
        parse_mode: "HTML",
    });
}
