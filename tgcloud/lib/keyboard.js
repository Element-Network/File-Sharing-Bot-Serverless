export const button = (text, options = {}) => {
    const btn = { text, ...options };

    if (
        "icon_custom_emoji_id" in btn &&
        !/^\d+$/.test(btn.icon_custom_emoji_id)
    ) {
        console.warn("Bad icon ID:", text, btn.icon_custom_emoji_id);
        delete btn.icon_custom_emoji_id;
    }

    return { ...btn };
};

export const markup = (rows) => ({ inline_keyboard: rows });
