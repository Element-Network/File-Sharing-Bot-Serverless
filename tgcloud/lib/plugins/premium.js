import { api, kv } from "sdk";
import { Database } from "../database.js";
import { CLOSE_BTN, getConfigValue, trSmallCaps } from "../config.js";
import { button, markup } from "../keyboard.js";
import { changeFormat, getEmojiId } from "../helper/emoji.js";
import {
    safeFormat,
    randomChoice,
    parseDuration,
    formatDuration,
    pySplit,
} from "../helper/helper.js";
import { logErrorOnly } from "../helper/errorLog.js";
import { getBotUsername, OWNER_ID } from "../env.js";
import { accountSummary } from "../helper/accountAge.js";

const PENDING_TTL = 1800; // seconds a payment session stays open
const PAGE_SIZE = 8;

// ------------------------------------------------------------------ texts
const MANUAL_NOTICE = `<blockquote><b>{TG:time|😴} Please read: verification is NOT automatic</b>
A real person checks every payment. If it's night or we're sleeping, it can take several hours.

{TG:check|✅} Your screenshot reaches our admins.
{TG:info|🙏} Please don't pay twice or block the bot, or we can't tell you when your plan is active.
{TG:star|💬} No reply after 24 hours? Contact the owner with your screenshot.</blockquote>`;

const PREMIUM_TXT = `<b>{TG:vip|💎} Premium Plans {TG:vip|💎}</b>
{LINE}
<blockquote><b>{TG:time|⏳} Duration ➜ Price</b></blockquote>
<blockquote><b>{PRICE_TXT}</b></blockquote>
<b>{TG:send|👇} Select a plan below</b>`;

const PLAN_TXT = `<b>{TG:crown|👋} Hey {mention}!</b>
{LINE}
<blockquote><b>{TG:vip|💎} Plan ➜ <code>{plan_name}</code>
{TG:wallet|💳} Price ➜ <code>{plan}</code></b></blockquote>
<b>{TG:wallet|🏦} Choose a payment method below.</b>`;

const PAYMENT_TXT = `<b>{TG:crown|👋} Hey {mention}!</b>
{LINE}
<blockquote><b>{TG:vip|💎} Plan ➜ <code>{plan_name}</code> for <code>{plan}</code>
{TG:wallet|💳} Method ➜ {method}</b></blockquote>
<blockquote><b>{TG:send|📸} Pay, then send the screenshot here within 30 minutes.</b></blockquote>
${MANUAL_NOTICE}`;

// ------------------------------------------------------------------ helpers
const esc = (v) =>
    String(v ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;");
const fmt = (text) => trSmallCaps(changeFormat(text));
const isStaff = async (id) => id === OWNER_ID || (await Database.isAdmin(id));
const mention = (user) =>
    `<a href="tg://user?id=${user.id}">${esc(user.first_name)}</a>`;
const values = (user, extra) => ({
    mention: mention(user),
    first: esc(user.first_name),
    id: user.id,
    ...extra,
});

const btn = (label, icon, style, action) =>
    button(trSmallCaps(label), {
        ...action,
        style,
        icon_custom_emoji_id: getEmojiId(icon),
    });
const cbk = (label, icon, style, data) =>
    btn(label, icon, style, { callback_data: data });
const closeBtn = () => cbk("Close", "cross", "danger", "close");
const pairs = (list) => {
    const rows = [];
    for (let i = 0; i < list.length; i += 2) rows.push(list.slice(i, i + 2));
    return rows;
};

const when = (date) => {
    if (!date) return "N/A";
    const local = new Date(date.getTime() + (5 * 60 + 45) * 60 * 1000);
    return `${local.toISOString().slice(0, 16).replace("T", " ")} NPT`;
};
const remaining = (date) => {
    const left = date ? Math.floor((date.getTime() - Date.now()) / 1000) : 0;
    return left > 0 ? formatDuration(left) : "Expired / None";
};

async function preview() {
    const pics = await getConfigValue("startPics");
    return pics.length
        ? {
              url: randomChoice(pics),
              show_above_text: true,
              prefer_large_media: true,
          }
        : { is_disabled: true };
}

const send = async (chatId, text, rows) =>
    api.sendMessage({
        chat_id: chatId,
        text,
        parse_mode: "HTML",
        link_preview_options: await preview(),
        ...(rows && { reply_markup: markup(rows) }),
    });

async function edit(message, text, rows) {
    try {
        await api.editMessageText({
            chat_id: message.chat.id,
            message_id: message.message_id,
            text,
            parse_mode: "HTML",
            link_preview_options: await preview(),
            reply_markup: markup(rows),
        });
    } catch (e) {
        if (!String(e.description).includes("message is not modified")) throw e;
    }
}

// a blocked or unknown user must not break the admin's action
const tryNotify = (userId, text, rows) =>
    send(userId, text, rows)
        .then(() => true)
        .catch(() => false);

// ------------------------------------------------------------------ plans and methods
const SMALL = "ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ";
const plain = (s) =>
    Array.from(s, (c) => {
        const i = SMALL.indexOf(c);
        return i === -1 ? c : String.fromCharCode(97 + i);
    })
        .join("")
        .toLowerCase();

const CODES = { day: "d", week: "w", month: "mon", year: "y" };
const NAMES = { d: "Day", w: "Week", mon: "Month", y: "Year" };
const ICONS = { d: "gift", w: "sparkles", mon: "star", y: "crown" };

// "3 ᴅᴀʏꜱ ➜ ₹30 / $0.40"  ->  { "3d": "₹30 / $0.40" }
export function parsePlans(raw = "") {
    const plans = {};
    for (const line of raw.split("\n")) {
        const clean = line.replace(/<[^>]*>|\{TG[^}]*\}/g, "");
        const [duration, ...rest] = clean.split("➜");
        const price = rest.join("➜").trim();
        const match =
            price && plain(duration).match(/(\d+)\s*(day|week|month|year)s?/);
        if (match && Number(match[1]))
            plans[`${Number(match[1])}${CODES[match[2]]}`] = price;
    }
    return plans;
}

const planLabel = (key) => {
    const [, n, unit] = key.match(/^(\d+)(mon|d|w|y)$/);
    return `${n} ${NAMES[unit]}${n === "1" ? "" : "s"}`;
};

// saved in /settings as "Name - https://link-to-qr"
async function payMethods() {
    const list = await getConfigValue("paymentMethods");
    return list
        .map((line) => String(line).match(/^(.+?)\s*-\s*(https?:\/\/\S+)$/))
        .filter(Boolean)
        .map(([, name, url]) => ({ name: name.trim(), url }));
}

// a profile photo's file_id contains the DC where the photo is stored
function dcFromFileId(fileId) {
    const chars =
        "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    const raw = [];
    let buffer = 0;
    let bits = 0;
    for (const ch of fileId) {
        buffer = ((buffer << 6) | chars.indexOf(ch)) & 0xffffff;
        bits += 6;
        if (bits >= 8) {
            bits -= 8;
            raw.push((buffer >> bits) & 255);
        }
    }

    // zeros are compressed as: 0, count
    const bytes = [];
    for (let i = 0; i < raw.length && bytes.length < 8; i++) {
        if (raw[i] === 0) bytes.push(...Array(raw[++i] ?? 0).fill(0));
        else bytes.push(raw[i]);
    }

    const dc = bytes[4]; // bytes 4-7 hold the DC number
    return dc >= 1 && dc <= 5 ? dc : null;
}

async function getDcId(userId) {
    try {
        const result = await api.getUserProfilePhotos({
            user_id: userId,
            limit: 1,
        });
        const fileId = result.photos?.[0]?.[0]?.file_id;
        return (fileId && dcFromFileId(fileId)) || "N/A";
    } catch {
        return "N/A";
    }
}

async function extraRow() {
    const row = [];
    const owner = await getConfigValue("ownerLink");
    const proofs = await getConfigValue("paymentProofLink");
    if (/^https?:\/\//.test(owner))
        row.push(btn("Owner", "crown", "success", { url: owner }));
    if (/^https?:\/\//.test(proofs))
        row.push(btn("Payment Proofs", "check", "success", { url: proofs }));
    return row;
}

async function plansView(userId) {
    const raw = await getConfigValue("priceTxt");
    const plans = parsePlans(raw);
    const buttons = Object.keys(plans).map((key) =>
        cbk(
            planLabel(key),
            ICONS[key.replace(/\d+/, "")],
            "primary",
            `prm_plan:${key}`,
        ),
    );
    const rows = pairs(buttons);
    if (await isStaff(userId))
        rows.push([cbk("Premium Users", "stats", "success", "prm_list:0")]);
    rows.push([closeBtn()]);

    const text = safeFormat(PREMIUM_TXT, {
        PRICE_TXT: buttons.length ? fmt(raw.trim()) : "No plans are set yet.",
    });
    return [text, rows];
}

// ------------------------------------------------------------------ user list
async function usersView(page = 0) {
    const all = await Database.allPremiums();
    all.sort((a, b) => a.expirePremium - b.expirePremium); // ending soonest first
    const pages = Math.max(Math.ceil(all.length / PAGE_SIZE), 1);
    page = Math.min(Math.max(page, 0), pages - 1);
    const shown = all.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
    const chats = await Promise.all(
        shown.map((u) => api.getChat({ chat_id: u.id }).catch(() => null)),
    );

    const blocks = shown.map((u, i) => {
        const chat = chats[i];
        const name =
            [chat?.first_name, chat?.last_name].filter(Boolean).join(" ") ||
            "Unknown";
        return `<blockquote><b>${page * PAGE_SIZE + i + 1}.</b> <a href="tg://user?id=${u.id}">${esc(name)}</a>
${chat?.username ? `@${chat.username}` : "no username"}  •  <code>${u.id}</code>
<b>Bought:</b> ${when(u.gotPremium)}
<b>Expires:</b> ${when(u.expirePremium)}
<b>Left:</b> <code>${remaining(u.expirePremium)}</code></blockquote>`;
    });

    const text =
        fmt(`<b>{TG:vip|💎} Premium Users</b>
{LINE}
`) +
        (blocks.join("\n") || "<i>No premium users yet.</i>") +
        `\n<b>Total:</b> <code>${all.length}</code>  •  <b>Page:</b> <code>${page + 1}/${pages}</code>`;

    const nav = [];
    if (page > 0)
        nav.push(cbk("Prev", "prev", "primary", `prm_list:${page - 1}`));
    if (page < pages - 1)
        nav.push(cbk("Next", "next", "primary", `prm_list:${page + 1}`));
    return [
        text,
        [
            ...(nav.length ? [nav] : []),
            [cbk("Plans", "back", "success", "buy_premuim"), closeBtn()],
        ],
    ];
}

// ------------------------------------------------------------------ activation
async function activate(userId, seconds, label) {
    await Database.grantPremium(userId, seconds);
    const { expirePremium } = await Database.getUser(userId);
    const told = await tryNotify(
        userId,
        fmt(
            `<b>{TG:vip|💎} Premium Activated</b>\n{LINE}\n<blockquote><b>Added ➜ <code>${esc(label)}</code>\nExpires ➜ <code>${when(expirePremium)}</code></b></blockquote>\n{TG:gift|🎁} Enjoy your premium access!`,
        ),
    );
    return { expires: expirePremium, told };
}

async function announceProof(userId, plan, price, expires) {
    const channel = await getConfigValue("paymentProofChannel");
    if (!channel) return;
    const id = String(userId);
    await send(
        channel,
        fmt(
            `<b>{TG:check|✅} Payment Proof</b>\n{LINE}\n<blockquote><b>User ➜ ${id.slice(0, 2)}*****${id.slice(-2)}\nPlan ➜ ${planLabel(plan)}\nAmount ➜ ****\nExpires ➜ ${when(expires)}</b></blockquote>`,
        ),
    ).catch((e) => logErrorOnly("announceProof", e));
}

// ------------------------------------------------------------------ callbacks
export async function handlePremiumCallback(query) {
    const data = query.data ?? "";
    if (!(
        data !== "buy_premuim" ||
        data !== "refer_users" ||
        data.startsWith("prm_")
    ))
        return false;

    const [action, arg, extra] = data.split(":");
    const user = query.from;
    const message = query.message;
    const answer = (text, alert = false) =>
        api.answerCallbackQuery({
            callback_query_id: query.id,
            ...(text && { text, show_alert: alert }),
        });

    if (!message) return (answer("This message is too old.", true), true);

    const staffOnly = ["prm_list", "prm_ok", "prm_no"].includes(action);
    if (staffOnly && !(await isStaff(user.id)))
        return (answer("Admins only", true), true);

    if (action === "buy_premuim") {
        await answer();
        await edit(message, ...(await plansView(user.id)));
    } else if (action == "refer_users") {
        let referCredits = (await getConfigValue("referCredits")) || 0;
        let referuser = (await Database.getRefers(user.id)) || 0;
        let text = safeFormat(`
<blockquote><b>{TG:gift|🎁} Refer & Earn Credits!

Your Referral Link:
{ https://t.me/${await getBotUsername()}?start=ref_${user.id} }

How it works:
1. Share your link with friends
2. They join using your link
3. When they access their first file, you get 5 credits!

{TG:stats|📊} Your Stats:
• Referrals: ${referuser} users
• Earned: ${referCredits * referuser} credits</b></blockquote>`);

        await answer();
        await edit(message, text, [
            [cbk("Buy Premium", "vip", "primary", "buy_premuim"), closeBtn()],
        ]);
    } else if (action === "prm_list") {
        await answer();
        await edit(message, ...(await usersView(Number(arg) || 0)));
    } else if (action === "prm_plan") {
        const price = parsePlans(await getConfigValue("priceTxt"))[arg];
        const methods = await payMethods();
        if (!price || !methods.length) {
            return (
                answer(
                    price
                        ? "No payment method is set yet."
                        : "That plan is gone.",
                    true,
                ),
                true
            );
        }
        await answer();
        const rows = pairs(
            methods.map((m, i) =>
                cbk(m.name, "wallet", "primary", `prm_pay:${arg}:${i}`),
            ),
        );
        const links = await extraRow();
        if (links.length) rows.push(links);
        rows.push([cbk("Back", "back", "success", "buy_premuim"), closeBtn()]);
        await edit(
            message,
            safeFormat(
                PLAN_TXT,
                values(user, { plan: esc(price), plan_name: planLabel(arg) }),
            ),
            rows,
        );
    } else if (action === "prm_pay") {
        const price = parsePlans(await getConfigValue("priceTxt"))[arg];
        const method = (await payMethods())[Number(extra)];
        if (!price || !method)
            return (answer("Please choose the plan again.", true), true);
        await answer();
        const sent = await api.sendPhoto({
            chat_id: message.chat.id,
            photo: method.url,
            parse_mode: "HTML",
            caption: safeFormat(
                PAYMENT_TXT,
                values(user, {
                    plan: esc(price),
                    plan_name: planLabel(arg),
                    method: esc(method.name),
                }),
            ),
            reply_markup: markup([
                [cbk("Cancel", "cross", "danger", "prm_cancel")],
            ]),
        });
        await kv.set(
            `pay:${user.id}`,
            {
                plan: arg,
                price,
                method: method.name,
                messageId: sent.message_id,
            },
            { ttl: PENDING_TTL },
        );
    } else if (action === "prm_cancel") {
        await kv.delete(`pay:${user.id}`);
        await answer("Payment cancelled");
        await api
            .deleteMessage({
                chat_id: message.chat.id,
                message_id: message.message_id,
            })
            .catch(() => {});
    } else if (action === "prm_ok" || action === "prm_no") {
        const userId = Number(extra);
        const price = parsePlans(await getConfigValue("priceTxt"))[arg];

        // removing the buttons works only once, so a double tap can't pay out twice
        try {
            await api.editMessageReplyMarkup({
                chat_id: message.chat.id,
                message_id: message.message_id,
                reply_markup: markup([]),
            });
        } catch {
            return (answer("Already handled", true), true);
        }

        let status;
        if (action === "prm_ok") {
            const { expires, told } = await activate(
                userId,
                parseDuration(arg),
                planLabel(arg),
            );
            status = `✅ Approved by ${mention(user)}`;
            await answer(
                told
                    ? "Premium activated"
                    : "Activated, but the user couldn't be messaged",
                !told,
            );
            await announceProof(userId, arg, price ?? "N/A", expires);
        } else {
            status = `❌ Rejected by ${mention(user)}`;
            await answer("Rejected");
            await tryNotify(
                userId,
                fmt(
                    `<b>{TG:cross|❌} Payment Not Confirmed</b>\n{LINE}\nYour payment for <code>${planLabel(arg)}</code> was not confirmed.`,
                ),
                [
                    [cbk("Try Again", "reset", "primary", "buy_premuim")],
                    await extraRow(),
                ].filter((r) => r.length),
            );
        }
        await api.editMessageCaption({
            chat_id: message.chat.id,
            message_id: message.message_id,
            parse_mode: "HTML",
            caption: `${esc(message.caption)}\n\n<b>${status}</b>`,
        });
    } else {
        await answer();
    }
    return true;
}

// ------------------------------------------------------------------ screenshot
// Call in the message handler for photos. true = handled.
export async function handlePaymentScreenshot(message) {
    const user = message.from;
    const state = await kv.get(`pay:${user.id}`, { consistent: true });
    if (!state) {
        if (await isStaff(user.id)) return false;
        const row = await extraRow();
        await send(
            message.chat.id,
            fmt(
                "<b>{TG:time|⏳} No open payment session.</b>\nChoose a plan with /premium, then send your screenshot. If you already paid, contact the owner.",
            ),
            row.length ? [row] : undefined,
        );
        return true;
    }

    const channel =
        (await getConfigValue("premiumLogChannel")) ||
        (await getConfigValue("logChannel"));
    if (!channel) {
        await send(
            message.chat.id,
            "Payments can't be checked right now. Please contact the owner.",
        );
        return true;
    }

    const { plan, price, method, messageId } = state;
    await api.copyMessage({
        chat_id: channel,
        from_chat_id: message.chat.id,
        message_id: message.message_id,
        parse_mode: "HTML",
        caption: fmt(`<b>{TG:wallet|💳} New Payment</b>
{LINE}
<blockquote>Plan ➜ <code>${planLabel(plan)}</code>
Price ➜ <code>${esc(price)}</code>
Method ➜ <code>${esc(method)}</code></blockquote>
<blockquote>User ➜ ${mention(user)}
ID ➜ <code>${user.id}</code>
Username ➜ ${user.username ? `@${user.username}` : "None"}</blockquote>`),
        reply_markup: markup([
            [
                cbk("Approve", "check", "success", `prm_ok:${plan}:${user.id}`),
                cbk("Reject", "cross", "danger", `prm_no:${plan}:${user.id}`),
            ],
        ]),
    });

    await kv.delete(`pay:${user.id}`);
    await api
        .deleteMessage({ chat_id: message.chat.id, message_id: messageId })
        .catch(() => {});
    await send(
        message.chat.id,
        fmt(
            `<b>{TG:check|✅} Screenshot received!</b>\n{LINE}\n${MANUAL_NOTICE}`,
        ),
        [await extraRow()].filter((row) => row.length),
    );
    return true;
}

// ------------------------------------------------------------------ commands
const openPlans = async (message) =>
    send(message.chat.id, ...(await plansView(message.from.id)));

// "/cmd <id> <time>", or reply to the user's forwarded message with "/cmd <time>"
function target(message) {
    const args = pySplit(message.text, null).slice(1);
    const replied = message.reply_to_message?.forward_origin?.sender_user?.id;
    if (replied) return { userId: replied, time: args[0] };
    return {
        userId: /^\d+$/.test(args[0] ?? "") ? Number(args[0]) : null,
        time: args[1],
    };
}

const usage = (message) =>
    send(
        message.chat.id,
        "<b>Usage</b>\n<code>/addpremium user_id 1mon</code>\n<code>/rm_premium user_id</code>\nTime: <code>3d</code>, <code>1w</code>, <code>1mon</code>, <code>1y</code>",
    );

async function addPremium(message) {
    const { userId, time } = target(message);
    let seconds = 0;
    try {
        seconds = time ? parseDuration(time) : 0;
    } catch {
        seconds = 0;
    }
    if (!userId || seconds <= 0) return usage(message);

    const { expires, told } = await activate(userId, seconds, time);
    await send(
        message.chat.id,
        fmt(
            `<b>{TG:check|✅} Premium added</b>\n<code>${userId}</code> until <code>${when(expires)}</code>${told ? "" : "\n⚠️ The user couldn't be messaged."}`,
        ),
    );
}

async function removePremium(message) {
    const { userId } = target(message);
    if (!userId) return usage(message);
    await Database.removePremium(userId);
    await tryNotify(
        userId,
        fmt("<b>{TG:cross|❌} Your premium subscription has been removed.</b>"),
    );
    await send(
        message.chat.id,
        fmt(`<b>{TG:check|✅} Premium removed from <code>${userId}</code></b>`),
    );
}

// 376270479 -> "11 years, 11 months, 5 days, ..."
function longDuration(date) {
    let left = date ? Math.floor((date.getTime() - Date.now()) / 1000) : 0;
    if (left <= 0) return "Expired / None";
    const parts = [];
    for (const [name, size] of [
        ["year", 31536000],
        ["month", 2592000],
        ["day", 86400],
        ["hour", 3600],
        ["minute", 60],
        ["second", 1],
    ]) {
        const n = Math.floor(left / size);
        if (n) parts.push(`${n} ${name}${n === 1 ? "" : "s"}`);
        left %= size;
    }
    return parts.join(", ");
}

const sc = (text) => trSmallCaps(text);
const yesNo = (on) =>
    on ? `{TG:check|✅} ${sc("Yes")}` : `{TG:cross|❌} ${sc("No")}`;

// "/info", "/info 12345", "/info @name", or reply to a forwarded message
async function findUser(message) {
    const replied = message.reply_to_message?.forward_origin?.sender_user?.id;
    const arg =
        pySplit(message.text, null)[1] ?? (replied ? String(replied) : "");
    const own = message.from.id;
    if (!arg) return { user: await Database.getUser(own) };

    const user = /^\d+$/.test(arg)
        ? await Database.getUser(Number(arg))
        : await Database.getUserByUsername(arg);
    if (user?.id !== own && !(await isStaff(own))) return { denied: true };
    return { user };
}

async function info(message) {
    const { user, denied } = await findUser(message);
    if (denied)
        return send(
            message.chat.id,
            fmt("<b>{TG:lock|🔒} Only admins can look up other users.</b>"),
        );
    if (!user) {
        return send(
            message.chat.id,
            fmt(
                "<b>{TG:cross|❌} User not found.</b>\nThey must have used the bot. Try their numeric ID.",
            ),
        );
    }

    const admin = user.id === OWNER_ID || user.isAdmin;
    const premium = Boolean(user.isPremium && user.expirePremium > new Date());
    const verified = Boolean(user.isVerify && user.expireVerify > new Date());
    const dcId = await getDcId(user.id);
    const uploader = Boolean(user.isUploader);

    const row = (emoji, label, value) =>
        `{TG:${emoji}} ${sc(label)} ➜ ${value}`;
    const account = accountSummary(user.id);

    const text = fmt(`<b>{TG:crown|👑} ${sc("User Info")} {TG:crown|👑}</b>
{LINE}

<blockquote><b>${row("star|🔹", "User ID", `<code>${user.id}</code>`)}
${row("star|🔹", "Username", user.username ? `@${esc(user.username)}` : sc("None"))}
${row("star|🔹", "DC ID", `<code>${dcId}</code>`)}
${row("star|🔹", "Admin", yesNo(admin))}
${row("star|🔹", "Refers", await Database.getRefers(user.id))}
${row("star|🔹", "Uploader", yesNo(uploader))}
${row("star|🔹", "Banned", yesNo(user.isBan))}</b></blockquote>

<blockquote><b>${fmt(`{TG:cal|📅} ${sc("Account Age & Activity")} {TG:cal|📅}`)}
${row("profile|🗓️", "Created", account.created)}
${row("time|⏳", "Age", account.age)}
${row("stats|📜", "Status", account.status)}</b></blockquote>

<blockquote><b>${row("vip|💎", "Premium", yesNo(premium))}
${row("time|⏳", "Expires In", sc(longDuration(premium ? user.expirePremium : null)))}
${row("history|📜", "Expiry Date", premium ? when(user.expirePremium) : "N/A")}</b></blockquote>

<blockquote><b>${row("check|✅", "Verified", yesNo(verified))}
${row("time|⏳", "Verify Expires In", sc(longDuration(verified ? user.expireVerify : null)))}
${row("wallet|🪙", "Credits", `<code>${user.credits}</code>`)}</b></blockquote>`);

    const second = [];
    const proofs = await getConfigValue("paymentProofLink");
    if (/^https?:\/\//.test(proofs))
        second.push(btn("Payment Proofs", "check", "success", { url: proofs }));

    second.push(closeBtn());

    await send(message.chat.id, text, [
        [
            cbk("Buy Premium", "vip", "primary", "buy_premuim"),
            cbk("Refer", "diamond", "primary", "refer_users"),
        ],
        second,
    ]);
}

export const premiumCommands = { premium: openPlans, premuim: openPlans, info };

export const premiumStaffCommands = {
    addpremium: addPremium,
    add_premuim: addPremium,
    rm_premium: removePremium,
    remove_premium: removePremium,
    premium_users: async (message) =>
        send(message.chat.id, ...(await usersView(0))),
};
