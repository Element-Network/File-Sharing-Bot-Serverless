import { api, EndpointError } from "sdk";
import { caller } from "../lib/webAuth.js";
import { DEFAULTS, getConfig, setConfig } from "../lib/config.js";
import { changeFormat } from "../lib/helper/emoji.js";

// money, secrets and data sources: owner only
const OWNER_ONLY = [
    "adminKey",
    "antiBypassUrl",
    "shortenerLinks",
    "paymentMethods",
    "dbChannel",
    "logChannel",
    "premiumLogChannel",
    "paymentProofChannel",
    "miniAppUrl",
];
const URLS = [
    "channelButtonUrl",
    "ownerLink",
    "tutorial",
    "antiBypassUrl",
    "paymentProofLink",
    "startPics",
    "forcePics",
    "shortenerPics",
];
const MODES = ["default", "credit", "time", "per_link"];

function check(key, value) {
    const fallback = DEFAULTS[key].value;
    if (typeof fallback === "boolean") return value === true ? "true" : "false";
    const items = String(value)
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);
    const rules = [
        [URLS.includes(key), /^https?:\/\/\S+$/i, "Use an http(s) link"],
        [/Channel$/.test(key), /^-100\d+$/, "Use a channel ID like -100…"],
        [
            key === "shortenerLinks",
            /^https?:\/\/\S*\{(url)?\}\S*$/i,
            "Each link needs {}",
        ],
        [
            key === "paymentMethods",
            /^.+?\s*-\s*https?:\/\/\S+$/,
            "Use: Name - https://qr-link",
        ],
    ];
    for (const [applies, pattern, message] of rules) {
        if (applies && !items.every((v) => pattern.test(v)))
            throw new EndpointError(message);
    }
    if (key === "shortenerMode" && !MODES.includes(value))
        throw new EndpointError(`Use: ${MODES.join(", ")}`);
    return Array.isArray(fallback) ? items : String(value).trim();
}

export default async function (input, ctx) {
    const { user, isOwner } = await caller(ctx, true);
    const allowed = (key) => isOwner || !OWNER_ONLY.includes(key);

    if (input.key !== undefined) {
        const key = String(input.key);
        if (!Object.hasOwn(DEFAULTS, key) || !allowed(key))
            throw new EndpointError("Not allowed.");
        if (String(input.value).length > 4000)
            throw new EndpointError("Too long.");
        const value = check(key, input.value);

        // send a preview first, so broken HTML is never saved
        if (key.endsWith("Txt") && value) {
            try {
                await api.sendMessage({
                    chat_id: user.id,
                    text: changeFormat(value),
                    parse_mode: "HTML",
                });
            } catch (e) {
                throw new EndpointError(
                    e.description ?? "Could not preview the text.",
                );
            }
        }
        try {
            await setConfig(key, value);
        } catch (e) {
            throw new EndpointError(e.message);
        }
        return { saved: true };
    }

    const config = await getConfig();
    return {
        items: Object.entries(DEFAULTS)
            .filter(([key]) => allowed(key))
            .map(([key, d]) => ({
                key,
                label: d.text.trim(),
                type: Array.isArray(d.value)
                    ? "list"
                    : typeof d.value === "boolean"
                      ? "bool"
                      : "text",
                // the admin key is write-only
                value:
                    key === "adminKey"
                        ? ""
                        : Array.isArray(d.value)
                          ? config[key].join("\n")
                          : config[key],
            })),
    };
}
