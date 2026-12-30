import { api } from "sdk";
import { getConfigTxTBtn } from "../config.js";
import { markup } from "../keyboard.js";
import { OWNER_ID } from "../env.js";
import { Database } from "../database.js";
import { previewOptions } from "./settingsUI.js";

export async function settings_command(message) {
    const userId = message.from.id;
    if (userId !== OWNER_ID && !(await Database.isAdmin(userId))) return;

    const [text, rows] = await getConfigTxTBtn();
    await api.sendMessage({
        chat_id: message.chat.id,
        text,
        reply_markup: markup(rows),
        parse_mode: "HTML",
        link_preview_options: await previewOptions(),
    });
}

export const adminCommand = {
    settings: settings_command,
};
