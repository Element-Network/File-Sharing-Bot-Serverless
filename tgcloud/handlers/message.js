import { api } from "sdk";
import { Database } from "../lib/database.js";
import { logErrorOnly } from "../lib/helper/errorLog.js";
import { changeFormat } from "../lib/helper/emoji.js";
import { pySplit } from "../lib/helper/helper.js";
import { adminCommand } from "../lib/plugins/admins.js";
import { startCommand, reqCommandHandler } from "../lib/plugins/start.js";
import {
    linkCommands,
    handleLinkInput,
} from "../lib/plugins/link_generator.js";
import { styleCommand } from "../lib/plugins/style.js";
import { handleSettingInput } from "../lib/plugins/settingsUI.js";
import { panelCommands, handlePanelInput } from "../lib/plugins/panels.js";
import { needsToJoin, refreshUser } from "../lib/plugins/guards.js";
import {
    premiumCommands,
    premiumStaffCommands,
    handlePaymentScreenshot,
} from "../lib/plugins/premium.js";
import { errorCommands } from "../lib/plugins/errors.js";
import { commandSetup } from "../lib/plugins/commands.js";
import { broadcastCommands, rememberAlbum } from "../lib/plugins/broadcast.js";
import { CLOSE_BTN, getConfigValue } from "../lib/config.js";
import { OWNER_ID } from "../lib/env.js";
import { markup } from "../lib/keyboard.js";
import { appCommands, appStaffCommands } from "../lib/plugins/miniapp.js";
import { imageCommands } from "../lib/plugins/imgupload.js";

// open to everyone
const privateCommands = {
    start: startCommand,
    style: styleCommand,
    req: reqCommandHandler,
    ...premiumCommands,
    ...appCommands,
    ...imageCommands,
};

// owner and admins
const staffCommands = {
    ...adminCommand,
    ...panelCommands,
    ...premiumStaffCommands,
    ...errorCommands,
    ...commandSetup,
    ...broadcastCommands,
    ...appStaffCommands,
};

// owner, admins and uploaders
const uploadCommands = { ...linkCommands };

const TXT_FETCH_FAIL = changeFormat(
    "<b><i>{TG:cross|❌} Something went wrong. Please try again.</i></b>",
);

const esc = (val) =>
    String(val ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;");

async function registerUser(message) {
    const user = message.from;
    if (await Database.presentUser(user.id)) return;

    // false if another update added them first, so a referral pays only once
    const isNew = await Database.addUser(
        user.id,
        await getConfigValue("freeCredits"),
    );
    if (!isNew) return;

    const match = message.text?.match(/^\/start(?:@\w+)?\s+ref_(\d+)$/);
    let referrerId = match ? Number(match[1]) : null;
    if (
        referrerId === user.id ||
        (referrerId && !(await Database.presentUser(referrerId)))
    ) {
        referrerId = null;
    }

    const mention = `<a href="tg://user?id=${user.id}">${esc(user.first_name)}</a>`;

    if (referrerId) {
        await Database.addRefer(referrerId);
        const reward = await getConfigValue("referCredits");
        if (reward > 0) {
            await Database.addCredits(referrerId, reward);
            await api
                .sendMessage({
                    chat_id: referrerId,
                    parse_mode: "HTML",
                    text: `🎁 <b>You received ${reward} credits for referring ${mention}!</b>`,
                    reply_markup: markup([[CLOSE_BTN]]),
                })
                .catch(() => {}); // they may have blocked the bot
        }
    }

    const logChannel = await getConfigValue("logChannel");
    if (!logChannel) return;

    const name = [user.first_name, user.last_name].filter(Boolean).join(" ");
    const now = Math.floor(Date.now() / 1000);

    await api.sendMessage({
        chat_id: logChannel,
        parse_mode: "HTML",
        text: `<blockquote>➲  𝗡𝗘𝗪 𝗨𝗦𝗘𝗥 𝗦𝗧𝗔𝗥𝗧𝗘𝗗 𝗧𝗛𝗘 𝗕𝗢𝗧</blockquote>

<blockquote expandable>• <b>Name:</b> <code>${esc(name)}</code>
• <b>User ID:</b> <code>${user.id}</code>
• <b>Username:</b> ${user.username ? `@${user.username}` : "None"}
• <b>Mention:</b> ${mention}
• <b>Referred by:</b> ${referrerId ? `<code>${referrerId}</code>` : "None"}
• <b>Timestamp:</b> <tg-time unix="${now}" format="wDT">now</tg-time></blockquote>`,
    });
}

export default async function (message, ctx) {
    if (message.chat.type !== "private" || message.from.is_bot) return;

    const userId = message.from.id;
    // a failure here is logged but doesn't block the command
    const safely = (name, task) =>
        task.catch((e) => logErrorOnly(name, e, { actor: message.from }));

    try {
        await safely("registerUser", registerUser(message));
        await safely("refreshUser", refreshUser(userId));
        await safely(
            "saveUsername",
            Database.saveUsername(userId, message.from.username),
        );

        const isStaff = userId === OWNER_ID || (await Database.isAdmin(userId));
        const isUploader = isStaff || (await Database.isUploader(userId));

        if (isStaff && message.media_group_id) {
            await safely("rememberAlbum", rememberAlbum(message));
        }

        // replies to a pending prompt
        if (isUploader && (await handleLinkInput(message))) return;
        if (await handlePanelInput(message)) return;
        if (await handleSettingInput(message)) return;
        if (message.photo && (await handlePaymentScreenshot(message))) return;

        const entity = message.entities?.[0];
        if (entity?.type !== "bot_command" || entity.offset !== 0) return;

        const name = message.text.slice(1, entity.length).split("@")[0];

        // force join applies to /start for normal users
        if (name === "start" && !isUploader) {
            const [, payload = ""] = pySplit(message.text, null, 1);
            if (await needsToJoin(message, payload)) return;
        }

        if (name === "raw" && isStaff) {
            const json = esc(JSON.stringify(message, null, 2)).slice(0, 3900);
            await api.sendMessage({
                chat_id: userId,
                text: `raw:\n<pre>${json}</pre>`,
                parse_mode: "HTML",
            });
            return;
        }

        if (Object.hasOwn(privateCommands, name)) {
            await privateCommands[name](message, ctx);
        } else if (isStaff && Object.hasOwn(staffCommands, name)) {
            await staffCommands[name](message, ctx);
        } else if (isUploader && Object.hasOwn(uploadCommands, name)) {
            await uploadCommands[name](message, ctx);
        }
    } catch (e) {
        await logErrorOnly("message", e, {
            actor: message.from,
            chat: message.chat,
        });
        await api.sendMessage({
            chat_id: message.chat.id,
            text: TXT_FETCH_FAIL,
            parse_mode: "HTML",
        });
    }
}
