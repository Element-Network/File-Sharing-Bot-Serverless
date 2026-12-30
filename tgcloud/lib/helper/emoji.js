import { kv } from "sdk";
import { EMOJI_IDS } from "./emoji_ids.js";

export const UI_BTN_ICONS = {
    home: "5444869180899752137",
    tv: "5447607759421863856",
    movie: "5445344161333015312",
    anime: "5445388803223091254",
    manga: "5444854925903295394",
    auto: "5447602197439218445",
    settings: "5444869180899752137",
    post_settings: "5445347129155419150",
    caption: "5444889156792646660",
    buttons: "5445385947069838800",
    template: "5447642819239903347",
    branding: "5447460764166158313",
    font: "5445137435967126342",
    back: "5447651546613449378",
    check: "5206607081334906820",
    cross: "5445092669522996408",
    star: "5444939047132755535",
    notif: "5445333299360723379",
    link: "5447479640547428304",
    lock: "5445373775132522312",
    text_edit: "5445128296276718145",
    image_set: "5447637214307579793",
    reset: "5445362436418859744",
    ongoing: "5445388803223091254",
    help: "5447602197439218445",
    channel: "5447607759421863856",
    send: "5447213867971144371",
    search: "5444989577422993015",
    plus: "5444987348334965906",
    trash: "5445092669522996408",
    photo: "5447637214307579793",
    time: "5447602197439218445",
    menu: "5444869180899752137",
    bot: "5447607759421863856",
    sparkles: "5445388803223091254",
    info: "5447602197439218445",
    prev: "5447651546613449378",
    next: "5447213867971144371",
    wallet: "5444987348334965906",
    vip: "5444939047132755535",
    gift: "5445388803223091254",
    cart: "5445385947069838800",
    history: "5444854925903295394",
    stats: "5447389832781264371",
    miniapp: "5447602197439218445",
    fire: "5445388803223091254",
    crown: "5444939047132755535",
    diamond: "5444939047132755535",
    profile: "6141155560801707032",
    cal: "6141148783343316868",
};

export const LINE = "━".repeat(20);
const TG_RE =
    /\{TG(?:\(\s*['"](\w*)['"]\s*(?:,\s*['"]([^'"]*)['"]\s*)?\)|:(\w+)(?:\|([^}]*))?)?\}/g;

export function getEmojiId(emojiId = null) {
    if (emojiId) {
        return Object.hasOwn(UI_BTN_ICONS, emojiId)
            ? UI_BTN_ICONS[emojiId]
            : String(emojiId);
    }

    const ids = EMOJI_IDS.flat().filter((id) => /^\d+$/.test(id));
    const pool = ids.length ? ids : Object.values(UI_BTN_ICONS);
    return pool[Math.floor(Math.random() * pool.length)];
}

export function tgEmoji(emojiId = null, fallback = "✦") {
    return `<tg-emoji emoji-id="${getEmojiId(emojiId)}">${fallback}</tg-emoji>`;
}

export function changeFormat(text) {
    return text
        .replace(TG_RE, (match, aName, aFallback, bName, bFallback) => {
            const name = aName || bName || null;
            const fallback = aFallback || bFallback || "✦";
            if (
                name &&
                !Object.hasOwn(UI_BTN_ICONS, name) &&
                !/^\d+$/.test(name)
            ) {
                return fallback;
            }
            return tgEmoji(name, fallback);
        })
        .replaceAll("{LINE}", LINE);
}
