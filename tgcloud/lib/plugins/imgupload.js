import { api, kv, fetch, FormData, InputFile } from "sdk";
import * as env from "../env.js";
import { setConfig } from "../config.js";
import { Database } from "../database.js";
import { button, markup } from "../keyboard.js";
import { logErrorOnly } from "../helper/errorLog.js";

const MAX_BYTES = 20 * 1024 * 1024; // Bot API download limit
const TARGETS = { s: "startPics", f: "forcePics", h: "shortenerPics" };

// ------------------------------------------------------------------ providers
// a host is used only if it needs no key or its key is set in env.js
const form = (fields, fileField, file) => {
    const data = new FormData();
    for (const [name, value] of Object.entries(fields))
        data.append(name, value);
    data.append(fileField, file);
    return data;
};

async function post(url, body) {
    const res = await fetch(url, { method: "POST", body });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res;
}

const PROVIDERS = [
    {
        name: "ImgBB",
        ready: () => Boolean(env.IMGBB_API_KEY),
        upload: async (file) => {
            const body = form({ key: env.IMGBB_API_KEY }, "image", file);
            return (
                await (
                    await post("https://api.imgbb.com/1/upload", body)
                ).json()
            ).data?.url;
        },
    },
    {
        name: "Freeimage",
        ready: () => Boolean(env.FREEIMAGE_API_KEY),
        upload: async (file) => {
            const body = form(
                {
                    key: env.FREEIMAGE_API_KEY,
                    action: "upload",
                    format: "json",
                },
                "source",
                file,
            );
            return (
                await (
                    await post("https://freeimage.host/api/1/upload", body)
                ).json()
            ).image?.url;
        },
    },
    {
        name: "Catbox",
        ready: () => true,
        upload: async (file) => {
            const fields = { reqtype: "fileupload" };
            if (env.CATBOX_USERHASH) fields.userhash = env.CATBOX_USERHASH;
            const res = await post(
                "https://catbox.moe/user/api.php",
                form(fields, "fileToUpload", file),
            );
            return (await res.text()).trim();
        },
    },
];

// the real type comes from the first bytes, not the file name
function sniff(b) {
    if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff)
        return ["image/jpeg", "jpg"];
    if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47)
        return ["image/png", "png"];
    if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46)
        return ["image/gif", "gif"];
    if (b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45)
        return ["image/webp", "webp"];
    return null;
}

export async function uploadImage(bytes) {
    const type = sniff(bytes);
    if (!type) throw new Error("Not a JPEG, PNG, GIF or WebP image");
    const file = new InputFile(bytes, `image.${type[1]}`, { type: type[0] });

    const errors = [];
    for (const provider of PROVIDERS.filter((p) => p.ready())) {
        try {
            const url = await provider.upload(file);
            if (!/^https:\/\/\S+$/.test(url ?? ""))
                throw new Error("No link returned");
            return { url, provider: provider.name };
        } catch (e) {
            errors.push(`${provider.name}: ${e.message}`);
        }
    }
    throw new Error(errors.join(" | "));
}

// ------------------------------------------------------------------ /img
const linkRows = (url) => [
    [
        button("🔗 Open", { url }),
        button("📋 Copy", { copy_text: { text: url }, style: "success" }),
    ],
    [
        button("➕ Start Pics", { callback_data: "img_s", style: "primary" }),
        button("➕ Force Pics", { callback_data: "img_f", style: "primary" }),
    ],
    [button("➕ Shortener Pics", { callback_data: "img_h", style: "primary" })],
    [button("✖ Close", { callback_data: "close", style: "danger" })],
];

export async function imgCommand(message) {
    const chatId = message.chat.id;
    const reply = message.reply_to_message;
    const doc = reply?.document?.mime_type?.startsWith("image/")
        ? reply.document
        : null;
    const file = reply?.photo?.at(-1) ?? doc;
    const say = (text) =>
        api.sendMessage({ chat_id: chatId, text, parse_mode: "HTML" });

    if (!file)
        return say("🖼 Reply to a photo or image file with <code>/img</code>.");
    if (file.file_size > MAX_BYTES)
        return say("❌ The image must be 20 MB or smaller.");

    const wait = await say("⏳ <b>Uploading…</b>");
    const edit = (text, rows) =>
        api.editMessageText({
            chat_id: chatId,
            message_id: wait.message_id,
            text,
            parse_mode: "HTML",
            ...(rows && { reply_markup: markup(rows) }),
        });

    let result;
    try {
        result = await uploadImage(await api.getFileContent(file.file_id));
    } catch (e) {
        await logErrorOnly("imgCommand", e, { actor: message.from });
        return edit("❌ <b>Upload failed.</b> See /errors for the reason.");
    }

    await kv.set(`img:${chatId}:${wait.message_id}`, result.url, {
        ttl: 86400,
    });
    await edit(
        `✅ <b>Uploaded to ${result.provider}</b>\n\n<code>${result.url}</code>\n\n<i>Anyone with the link can view it.</i>`,
        linkRows(result.url),
    );
}

export async function handleImageCallback(query) {
    const key = TARGETS[query.data?.slice(4)];
    if (!query.data?.startsWith("img_") || !key) return false;
    const answer = (text, alert = false) =>
        api.answerCallbackQuery({
            callback_query_id: query.id,
            text,
            show_alert: alert,
        });

    const userId = query.from.id;
    if (
        !query.message ||
        !(userId === env.OWNER_ID || (await Database.isAdmin(userId)))
    ) {
        return (answer("Admins only", true), true);
    }
    const url = await kv.get(
        `img:${query.message.chat.id}:${query.message.message_id}`,
    );
    if (!url) return (answer("Expired. Upload the image again.", true), true);

    await setConfig(key, url); // adds to the list, ignoring duplicates
    await answer(`Added to ${key}`);
    return true;
}

export const imageCommands = { img: imgCommand };
