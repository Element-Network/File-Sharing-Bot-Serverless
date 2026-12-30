import { api } from "sdk";
import { logErrorOnly } from "../lib/helper/errorLog.js";
import { getConfigValue, trSmallCaps } from "../lib/config.js";
import { markup, button } from "../lib/keyboard.js";
import { simpleEncode } from "../lib/helper/crypto.js";
import { getBotUsername } from "../lib/env.js";

const COMPLETE_TEXT = trSmallCaps(
    "<b><i>Your file has been successfully deleted. Thank you for using our service. ✅</i></b>",
);

export default async function ({ chatId, messageIds, statusMsg, decoded }) {
    try {
        for (let i = 0; i < messageIds.length; i += 100) {
            await api.deleteMessages({
                chat_id: chatId,
                message_ids: messageIds.slice(i, i + 100),
            });
        }

        if (!statusMsg) return;

        let replyMarkup;
        if (decoded && (await getConfigValue("autoDeleteBtn"))) {
            const url = `https://t.me/${await getBotUsername()}?start=${simpleEncode(decoded)}`;
            replyMarkup = markup([
                [button(trSmallCaps("Get your File Again !"), { url })],
            ]);
        }

        await api.editMessageText({
            chat_id: statusMsg.chat.id,
            message_id: statusMsg.message_id,
            text: COMPLETE_TEXT,
            parse_mode: "HTML",
            ...(replyMarkup && { reply_markup: replyMarkup }),
        });
    } catch (e) {
        await logErrorOnly("deleteMsg", e, { extra: { chatId, messageIds } });
    }
}
