import { api, kv } from "sdk";
import { MINIAPP_URL } from "../env.js";
import { randomToken } from "../helper/crypto.js";
import { getConfigValue } from "../config.js";
const MAX_BYTES = 20 * 1024 * 1024; // Bot API download limit

const open = (chatId, text, url) =>
    api.sendMessage({
        chat_id: chatId,
        text,
        reply_markup: {
            inline_keyboard: [[{ text: "Open", web_app: { url } }]],
        },
    });

async function stream(message) {
    const reply = message.reply_to_message;
    const photo = reply?.photo?.at(-1);
    const file =
        reply?.video ||
        reply?.audio ||
        reply?.voice ||
        reply?.animation ||
        reply?.document ||
        photo;
    const mime = photo ? "image/jpeg" : (file?.mime_type ?? "");
    const say = (text) => api.sendMessage({ chat_id: message.chat.id, text });

    if (!file) return say("Reply to a video, audio or image with /stream.");
    if (!/^(video|audio|image)\//.test(mime) || mime === "image/svg+xml")
        return say("That file type can't be played.");

    if (!file.file_size)
        //|| file.file_size > MAX_BYTES)
        return say(
            "Bots can only load files up to 20 MB. Use Telegram's own player.",
        );

    const id = randomToken(16);
    await kv.set(
        `media:${id}`,
        {
            fileId: file.file_id,
            size: file.file_size,
            mime,
            name: file.file_name ?? "media",
        },
        { ttl: 86400 },
    );

    const miniApp = (await getConfigValue("miniAppUrl")) || MINIAPP_URL;
    await open(
        message.chat.id,
        "Ready to play (valid for 24 hours).",
        `${miniApp}?m=${id}`,
    );
}

async function openHandler(message) {
    const miniApp = (await getConfigValue("miniAppUrl")) || MINIAPP_URL;
    await open(message.chat.id, "Your account", miniApp);
}
export const appCommands = {
    app: openHandler,
};
export const appStaffCommands = { stream };
