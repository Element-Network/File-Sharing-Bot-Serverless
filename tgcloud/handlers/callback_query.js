import { api, kv } from "sdk";
import { handlePanelCallback } from "../lib/plugins/panels.js";
import { handlePremiumCallback } from "../lib/plugins/premium.js";
import { handleLinkCallback } from "../lib/plugins/link_generator.js";
import { handleStyleCallback } from "../lib/plugins/style.js";
import { handleSettingsCallback } from "../lib/plugins/settingsUI.js";
import { handleMenuCallback } from "../lib/plugins/menu.js";
import { handleErrorCallback } from "../lib/plugins/errors.js";
import { handleBroadcastCallback } from "../lib/plugins/broadcast.js";
import { logErrorOnly } from "../lib/helper/errorLog.js";
import { handleImageCallback } from "../lib/plugins/imgupload.js";

const ROUTES = [
    [/^p[laidyrvt]:/, handlePanelCallback],
    [/^(buy_premuim$|refer_users$|prm_)/, handlePremiumCallback],
    [/^ln_/, handleLinkCallback],
    [/^font_/, handleStyleCallback],
    [/^(main_settings$|(sw|st|dl|ry|rm|tg|md)_)/, handleSettingsCallback],
    [/^(about|help|home|zchannelzzzz)$/, handleMenuCallback],
    [/^err_/, handleErrorCallback],
    [/^bc_/, handleBroadcastCallback],
    [/^img_/, handleImageCallback],
];

const answer = (query, text, alert = false) =>
    api
        .answerCallbackQuery({
            callback_query_id: query.id,
            ...(text && { text, show_alert: alert }),
        })
        .catch(() => {}); // too old to answer

async function close(query) {
    const message = query.message;
    if (!message) return answer(query);
    const target = { chat_id: message.chat.id, message_id: message.message_id };
    // answer and delete together, so the button never keeps spinning
    await Promise.all([
        answer(query),
        api.deleteMessage(target).catch(() =>
            api
                .editMessageReplyMarkup({
                    ...target,
                    reply_markup: { inline_keyboard: [] },
                })
                .catch(() => {}),
        ),
    ]);
}

export default async function (query) {
    const data = query.data ?? "";
    try {
        if (data === "close") return await close(query);

        // a new settings prompt replaces any other pending prompt
        if (data.startsWith("st_")) {
            await Promise.all([
                kv.delete(`panel:${query.from.id}`),
                kv.delete(`link:${query.from.id}`),
            ]);
        }

        const route = ROUTES.find(([pattern]) => pattern.test(data));
        if (route && (await route[1](query))) return;
        await answer(query, "Coming soon");
    } catch (e) {
        await Promise.all([
            answer(query, "Something went wrong", true),
            logErrorOnly("callback_query", e, {
                actor: query.from,
                extra: data,
            }),
        ]);
    }
}
