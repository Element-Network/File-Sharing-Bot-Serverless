import { api } from "sdk";
import { logErrorOnly } from "../lib/helper/errorLog.js";

export default async function ({ chatId, messageIds }) {
    try {
        for (let i = 0; i < messageIds.length; i += 100) {
            await api.deleteMessages({
                chat_id: chatId,
                message_ids: messageIds.slice(i, i + 100),
            });
        }
    } catch (e) {
        await logErrorOnly("deleteMsg", e, { extra: { chatId, messageIds } });
    }
}
