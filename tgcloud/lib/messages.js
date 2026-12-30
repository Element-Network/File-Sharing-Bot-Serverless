import { changeFormat } from "./helper/emoji.js";

const TIME_FMT = `<blockquote><b><u>Time Format</u>
›› 1y ➜ 1 year
›› 1mo ➜ 1 month
›› 1w ➜ 1 week
›› 1d ➜ 1 day
›› 1h ➜ 1 hour
›› 1m ➜ 1 minute
›› 1s ➜ 1 second</b></blockquote>`;

export const AUTO_SET_MSG = changeFormat(`
<b>{TG:time|⏳} Send the time value</b>
{LINE}

${TIME_FMT}

<b>{TG:star|🔹} Example ➜ <code>1d</code>, <code>2h</code>, <code>30m</code>
{TG:cross|❌} Send /cancel to cancel this process.</b>`);

export const CCAPTION_SET_MSG = changeFormat(`
<b>{TG:text_edit|✍️} Custom Caption</b>
{LINE}

<b>Send the custom caption to add to files.</b>

<blockquote><b>{TG:info|ℹ️} To disable the custom caption, remove it from settings.
{TG:star|🔹} Example ➜ <code>By @Milfs_Hub</code></b></blockquote>

<b>{TG:cross|❌} Send /cancel to cancel this process.</b>`);

export const FCREDITS_SET_MSG = changeFormat(`
<b>{TG:gift|🎁} Free Credits</b>
{LINE}

<b>Send the free credits to give users when they first join.</b>

<blockquote><b>{TG:cross|🚫} To disable free credits, send 0.</b></blockquote>

<b>{TG:cross|❌} Send /cancel to cancel this process.</b>`);

export const SCREDITS_SET_MSG = changeFormat(`
<b>{TG:wallet|🪙} Shortener Credits</b>
{LINE}

<b>Send the credits to give users when they bypass the shortener.</b>

<blockquote><b>{TG:info|ℹ️} Needs Credit shortener mode.</b></blockquote>

<b>{TG:cross|❌} Send /cancel to cancel this process.</b>`);

export const MS_SET_MSG = changeFormat(`
<b>{TG:link|🔁} Multi Shortener</b>
{LINE}

<b>Send the multi shortener value.</b>

<blockquote><b>{TG:info|ℹ️} Must be a number. It decides how many times a user bypasses the shortener to get the final link.
{TG:star|🔹} Set 2 ➜ the user bypasses 2 times.
{TG:star|🔹} Set 1 ➜ the user bypasses 1 time.</b></blockquote>

<b>{TG:cross|❌} Send /cancel to cancel this process.</b>`);

export const R_C_TXT = changeFormat(`
<b>{TG:reset|🔄} Rotating Credits</b>
{LINE}

<b>Send the credits to give users every day when they reach 0 credits.</b>

<b>{TG:cross|❌} Send /cancel to cancel this process.</b>`);

export const START_TXT = `
<blockquote><b>{TG:sparkles|✨} ʜᴇʏ!! {mention} ~</b></blockquote>

<blockquote><b>ᴛʜᴇʀᴇ’ꜱ ᴀ Qᴜɪᴇᴛ ᴅᴀɴɢᴇʀ ɪɴ ᴛʜᴇ ᴡᴀʏ ʏᴏᴜ ꜱᴛᴀʏ ᴏɴ ᴍʏ ᴍɪɴᴅ. \
ɪ ᴅᴏɴ’ᴛ ɴᴇᴇᴅ ʏᴏᴜʀ ᴛᴏᴜᴄʜ ᴛᴏ ꜰᴇᴇʟ ᴛʜᴇ ᴘᴜʟʟ — \
ʏᴏᴜʀ ᴘʀᴇꜱᴇɴᴄᴇ ᴀʟᴏɴᴇ ɪꜱ ᴇɴᴏᴜɢʜ ᴛᴏ ᴜɴʀᴀᴠᴇʟ ᴍᴇ, ꜱʟᴏᴡʟʏ, ᴡɪʟʟɪɴɢʟʏ...</b></blockquote>

<b>{TG:send|👇} ᴜꜱᴇ ᴛʜᴇ ʙᴜᴛᴛᴏɴꜱ ʙᴇʟᴏᴡ ᴛᴏ ɢᴇᴛ ꜱᴛᴀʀᴛᴇᴅ</b>`;

export const FORCE_TXT = `
<blockquote><b>{TG:crown|👋} ʜᴇʏ {mention} ×</b></blockquote>

{TG:lock|🔒} ʏᴏᴜʀ ꜰɪʟᴇ ɪꜱ ʀᴇᴀᴅʏ ‼️
ʟᴏᴏᴋꜱ ʟɪᴋᴇ ʏᴏᴜ ʜᴀᴠᴇɴ'ᴛ ꜱᴜʙꜱᴄʀɪʙᴇᴅ ᴛᴏ ᴏᴜʀ ᴄʜᴀɴɴᴇʟꜱ ʏᴇᴛ.</b></blockquote>

{TG:send|👇} ꜱᴜʙꜱᴄʀɪʙᴇ ɴᴏᴡ ᴛᴏ ɢᴇᴛ ʏᴏᴜʀ ꜰɪʟᴇꜱ</b>`;

export const ABOUT_TXT = `
<b>{TG:bot|🤖} ᴍʏ ɴᴀᴍᴇ ➜ {botname}</b>
{LINE}

<blockquote expandable><b>{TG:channel|📢} ᴜᴘᴅᴀᴛᴇꜱ ➜ <a href='https://t.me/Wizard_Bots'>Cʟɪᴄᴋ ʜᴇʀᴇ</a>
{TG:star|🐍} ʟᴀɴɢᴜᴀɢᴇ ➜ <a href='https://docs.python.org/3/'>Pʏᴛʜᴏɴ 3</a>
{TG:star|📚} ʟɪʙʀᴀʀʏ ➜ <a href='https://docs.pyrogram.org/'>Pʏʀᴏɢʀᴀᴍ ᴠ2</a>
{TG:star|🗄} ᴅᴀᴛᴀʙᴀꜱᴇ ➜ <a href='https://www.mongodb.com/docs/'>Mᴏɴɢᴏ ᴅʙ</a>
{TG:crown|👑} ᴅᴇᴠᴇʟᴏᴘᴇʀ ➜ @shanks_pro</b></blockquote>`;

export const CHANNELS_TXT = `
<b>{TG:channel|📢} ᴏᴜʀ ᴄʜᴀɴɴᴇʟꜱ</b>
{LINE}

<blockquote expandable><b>{TG:star|🔹} ᴀɴɪᴍᴇ ➜ <a href='https://t.me/anime_airing'>ᴀɴɪᴍᴇ ᴀɪʀɪɴɢ</a>
{TG:star|🔹} ᴡᴇʙꜱᴇʀɪᴇꜱ ➜ <a href='https://t.me/Element_Series'>ᴇʟᴇᴍᴇɴᴛ ꜱᴇʀɪᴇꜱ</a>
{TG:star|🔹} ᴀᴅᴜʟᴛ ➜ <a href='https://t.me/Astro_Corns'>ᴄᴏʀɴʜᴜʙ</a>
{TG:crown|👑} ᴏᴡɴᴇʀ ➜ <a href='https://t.me/owner_x_bot'>ᴏᴡɴᴇʀ</a>
{TG:bot|🤖} ᴅᴇᴠᴇʟᴏᴘᴇʀ ➜ @Shanks_Pro</b></blockquote>`;

export const SW_SHORNTER_TXT = changeFormat(`
<b>{TG:link|🔗} Shortner Mode</b>
{LINE}

<b>{TG:star|🔹} Current Mode ➜ {}</b>

<blockquote><b>{TG:wallet|🪙} Credit ➜ users receive credits after bypassing the shortner. Set the credit value.
{TG:time|⏳} Time Limit ➜ access lasts until the time expires. Set the time value.
{TG:link|🔗} Per Link ➜ users must bypass the shortner for every link.
{TG:check|✅} Default ➜ no need to bypass the shortner.</b></blockquote>

<b>{TG:send|👇} Use the buttons below to change the mode.</b>`);

export const BYPASS_TXT = changeFormat(`
<b>{TG:notif|🚨} Bypass Detected {TG:notif|🚨}</b>
{LINE}

<blockquote><b>Please try again and kindly avoid bypassing our link.
Your support helps us maintain and improve our community.</b></blockquote>

<b>{TG:gift|🙏} We hope you will continue to support our service.</b>`);

export const PRICE_TXT = `
3 ᴅᴀʏꜱ ➜ ₹30 ɪɴʀ / $0.40 ᴜꜱᴅ
1 ᴡᴇᴇᴋ ➜ ₹50 ɪɴʀ / $0.60 ᴜꜱᴅ
1 ᴍᴏɴᴛʜ ➜ ₹150 ɪɴʀ / $1.70 ᴜꜱᴅ
3 ᴍᴏɴᴛʜꜱ ➜ ₹390 ɪɴʀ / $4.50 ᴜꜱᴅ
6 ᴍᴏɴᴛʜꜱ ➜ ₹750 ɪɴʀ / $8.50 ᴜꜱᴅ
9 ᴍᴏɴᴛʜꜱ ➜ ₹900 ɪɴʀ / $10.00 ᴜꜱᴅ
1 ʏᴇᴀʀ ➜ ₹1200 ɪɴʀ / $13.50 ᴜꜱᴅ`;

export const SHORNTER_CREDIT_FORMAT = changeFormat(`
<b>{TG:wallet|🪙} No Credits Left</b>
{LINE}

<blockquote><i>You've used all your available credits.</i></blockquote>

<b>{TG:gift|🎁} Complete the short link below to earn {credit} credits.</b>`);

export const SHORNTER_TIME_FORMAT = changeFormat(`
<b>{TG:stats|📊} ʜᴇʏ ʙʀᴏ/sɪs,
{LINE}

{TG:time|⏳} ᴛɪᴍᴇ ʟɪᴍɪᴛ ➜ {time_limit}

{TG:link|🔗} ʏᴏᴜʀ ʟɪɴᴋ ɪꜱ ʀᴇᴀᴅʏ, ᴋɪɴᴅʟʏ ᴄʟɪᴄᴋ ᴏɴ ᴛʜᴇ ᴏᴘᴇɴ ʟɪɴᴋ ʙᴜᴛᴛᴏɴ.</b>`);

export const SHORNTER_MSG_FORMAT = changeFormat(`
<b>{TG:stats|📊} ʜᴇʏ ʙʀᴏ/sɪs,
{LINE}

{TG:fire|🔥} ɢᴇᴛ ᴀʟʟ ꜰɪʟᴇꜱ ɪɴ ᴀ ꜱɪɴɢʟᴇ ʟɪɴᴋ {TG:fire|🔥}

{TG:link|🔗} ʏᴏᴜʀ ʟɪɴᴋ ɪꜱ ʀᴇᴀᴅʏ, ᴋɪɴᴅʟʏ ᴄʟɪᴄᴋ ᴏɴ ᴛʜᴇ ᴏᴘᴇɴ ʟɪɴᴋ ʙᴜᴛᴛᴏɴ.</b>`);
