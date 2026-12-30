import { api } from "sdk";
import { Database } from "../lib/database.js";
import { logErrorOnly } from "../lib/helper/errorLog.js";
import { changeFormat, getEmojiId } from "../lib/helper/emoji.js";
import { button, markup } from "../lib/keyboard.js";
import { trSmallCaps } from "../lib/config.js";
import { previewOptions } from "../lib/plugins/settingsUI.js";

const INVITE_SECONDS = 600;

const esc = (v) =>
    String(v ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;");

export default async function (request) {
    const { chat, from: user } = request;

    try {
        const channel = await Database.getChannel(chat.id);
        if (!channel?.requestMode) return;

        await Database.addUserToChannel(chat.id, user.id);
        if (!channel.approve) return;

        await api.approveChatJoinRequest({
            chat_id: chat.id,
            user_id: user.id,
        });
    } catch (e) {
        await logErrorOnly("chat_join_request", e, { actor: user, chat });
        return;
    }

    // the welcome message is a bonus: the user is already approved
    try {
        const invite = await api.createChatInviteLink({
            chat_id: chat.id,
            expire_date: Math.floor(Date.now() / 1000) + INVITE_SECONDS,
            member_limit: 1,
        });

        const mention = `<a href="tg://user?id=${user.id}">${esc(user.first_name)}</a>`;
        const title = esc(chat.title);

        await api.sendMessage({
            chat_id: request.user_chat_id,
            parse_mode: "HTML",
            link_preview_options: await previewOptions(),
            text: changeFormat(`<b>{TG:sparkles|✨} ${trSmallCaps("Hey")} ${mention}!</b>
{LINE}
<blockquote><b>{TG:check|✅} ${trSmallCaps("Your request to join")} ${title} ${trSmallCaps("has been approved.")}</b></blockquote>
<i>{TG:time|⏳} ${trSmallCaps("The button works for 10 minutes.")}</i>`),
            reply_markup: markup([
                [
                    button(trSmallCaps("Open Channel"), {
                        url: invite.invite_link,
                        style: "success",
                        icon_custom_emoji_id: getEmojiId("link"),
                    }),
                ],
                [
                    button(trSmallCaps("Close"), {
                        callback_data: "close",
                        style: "danger",
                        icon_custom_emoji_id: getEmojiId("cross"),
                    }),
                ],
            ]),
        });
    } catch (e) {
        if (e.code !== 403) {
            await logErrorOnly("join_welcome", e, { actor: user, chat });
        }
    }
}
