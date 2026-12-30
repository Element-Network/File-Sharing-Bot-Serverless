import { api } from "sdk";
import { Database } from "../database.js";
import { logErrorOnly } from "../helper/errorLog.js";
import { OWNER_ID } from "../env.js";

const list = (entries) =>
    entries.map(([command, description]) => ({ command, description }));

const PUBLIC = list([
    ["start", "🚀 Start the bot"],
    ["premium", "💎 View premium plans"],
    ["info", "👤 Your account and plan"],
    ["style", "✨ Turn text into fancy fonts"],
    ["req", "🔗 Create a channel request link"],
]);

const UPLOADER = list([
    ["genlink", "📎 Link for one post"],
    ["batch", "📚 Link for a range of posts"],
    ["flink", "🎬 Links grouped by quality"],
    ["cancel", "❌ Cancel the current step"],
]);

const STAFF = list([
    ["settings", "⚙️ Bot settings"],
    ["errors", "🚨 Error logs"],
    ["admins", "👑 Manage admins"],
    ["uploaders", "📤 Manage uploaders"],
    ["channels", "📢 Manage channels"],
    ["premium_users", "📊 Premium user list"],
    ["addpremium", "➕ Give premium: id time"],
    ["rm_premium", "➖ Remove premium: id"],
    ["setcommands", "📋 Refresh the command menu"],
    ["b", "📢 Broadcast the replied message"],
    ["users", "👥 User stats and live check"],
]);

// each person sees only the commands they can use
export async function setBotCommands() {
    await api.setMyCommands({
        commands: PUBLIC,
        scope: { type: "all_private_chats" },
    });

    const roles = new Map();
    for (const u of await Database.allUploaders())
        roles.set(u.id, [...PUBLIC, ...UPLOADER]);
    const admins = (await Database.allAdmins()).map((u) => u.id);
    for (const id of [OWNER_ID, ...admins])
        roles.set(id, [...PUBLIC, ...UPLOADER, ...STAFF]);

    let done = 0;
    for (const [chatId, commands] of roles) {
        try {
            await api.setMyCommands({
                commands,
                scope: { type: "chat", chat_id: chatId },
            });
            done++;
        } catch (e) {
            await logErrorOnly("setBotCommands", e, { target: chatId });
        }
    }
    return { done, total: roles.size };
}

export const commandSetup = {
    setcommands: async (message) => {
        const { done, total } = await setBotCommands();
        await api.sendMessage({
            chat_id: message.chat.id,
            parse_mode: "HTML",
            text: `✅ <b>Command menu updated.</b>\nStaff menus set: <code>${done}/${total}</code>`,
        });
    },
};
