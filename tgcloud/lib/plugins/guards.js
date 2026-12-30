import { api } from "sdk";
import { Database } from "../database.js";
import { getConfigValue, trSmallCaps, CLOSE_BTN } from "../config.js";
import { button, markup } from "../keyboard.js";
import { getEmojiId } from "../helper/emoji.js";
import { safeFormat, randomChoice } from "../helper/helper.js";
import { logErrorOnly } from "../helper/errorLog.js";
import { getBotUsername } from "../env.js";

const DAY_MS = 86_400_000;
const JOINED = ["creator", "administrator", "member"];

const esc = (v) =>
    String(v ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;");

async function isJoined(channel, userId) {
    // in request mode, a pending request is enough
    if (channel.requestMode && (channel.users ?? []).includes(userId))
        return true;

    const member = await api
        .getChatMember({ chat_id: channel.channelId, user_id: userId })
        .catch(() => null);
    return (
        JOINED.includes(member?.status) ||
        (member?.status === "restricted" && member.is_member)
    );
}

async function inviteButton(channel, number) {
    try {
        const seconds = channel.timeLimit ?? 0;
        const invite = await api.createChatInviteLink({
            chat_id: channel.channelId,
            creates_join_request: Boolean(channel.requestMode),
            ...(seconds > 0 && {
                expire_date: Math.floor(Date.now() / 1000) + seconds,
            }),
        });
        return button(trSmallCaps(`Join Channel ${number}`), {
            url: invite.invite_link,
            style: "success",
            icon_custom_emoji_id: getEmojiId("link"),
        });
    } catch (e) {
        // a broken channel shouldn't lock everyone out
        await logErrorOnly("inviteButton", e, { target: channel.channelId });
        return null;
    }
}

// true = the user still has channels to join, and has been told so
export async function needsToJoin(message, payload = "") {
    const channels = await Database.allChannels();
    if (!channels.length) return false;

    const user = message.from;
    const joined = await Promise.all(channels.map((c) => isJoined(c, user.id)));
    const missing = channels.filter((_, i) => !joined[i]);

    const buttons = (
        await Promise.all(missing.map((c, i) => inviteButton(c, i + 1)))
    ).filter(Boolean);
    if (!buttons.length) return false;

    const rows = [];
    for (let i = 0; i < buttons.length; i += 2)
        rows.push(buttons.slice(i, i + 2));

    // reopens the bot with the same link, so the file isn't lost
    const retry = `https://t.me/${await getBotUsername()}?start=${payload || "start"}`;
    rows.push([
        button(trSmallCaps("Try Again"), {
            url: retry,
            style: "primary",
            icon_custom_emoji_id: getEmojiId("reset"),
        }),
        CLOSE_BTN,
    ]);

    const text = safeFormat(
        (await getConfigValue("forceTxt")) ||
            "<b>{TG:lock|🔒} Hey {mention}, join our channels first.</b>",
        {
            first: esc(user.first_name),
            last: esc(user.last_name),
            username: user.username ? `@${user.username}` : "",
            mention: `<a href="tg://user?id=${user.id}">${esc(user.first_name)}</a>`,
            id: user.id,
        },
    );
    const pics = await getConfigValue("forcePics");

    const options = {
        chat_id: message.chat.id,
        reply_markup: markup(rows),
        link_preview_options: pics.length
            ? {
                  url: randomChoice(pics),
                  show_above_text: true,
                  prefer_large_media: true,
              }
            : { is_disabled: true },
    };

    try {
        await api.sendMessage({ ...options, text, parse_mode: "HTML" });
    } catch (e) {
        if (!String(e.description).includes("can't parse entities")) throw e;
        await logErrorOnly("forceTxt", e, { extra: text.slice(0, 600) });
        await api.sendMessage({
            ...options,
            text: trSmallCaps("Please join our channels, then tap Try Again."),
        });
    }
    return true;
}

// clears expired access and hands out the daily rotating credits
export async function refreshUser(userId) {
    const user = await Database.getUser(userId);
    if (!user) return;
    const now = Date.now();
    const expired = (date) => !date || date.getTime() <= now;

    if (user.isVerify && expired(user.expireVerify))
        await Database.removeVerify(userId);
    if (user.isPremium && expired(user.expirePremium))
        await Database.removePremium(userId);

    if (user.credits > 0) return;
    const amount = await getConfigValue("rotatingCredits");
    const last = user.gotRotaingCredits?.getTime() ?? 0;
    if (amount && now - last >= DAY_MS)
        await Database.giveRotatingCredits(userId, amount);
}
