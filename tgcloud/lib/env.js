import { api } from "sdk";

export const OWNER_ID = 7225682334; // your Telegram user ID
export const SECRET_KEY = "change-me";
export const ERROR_DB_CHANNEL_ID = "-100"; // replace with your channel ID
export const Tutorial = "https://t.me/+2ITANi8WV204M2M1";
export const BYPASS_URL = "";
export const ADMIN_KEY = "";
export let BOT_USERNAME = null;
export const DB_CHANNEL = "-100";
export const MINIAPP_URL = "https://app<app_id>.tgcloud.ai/";
export const IMGBB_API_KEY = "";
export const FREEIMAGE_API_KEY = "";
export const CATBOX_USERHASH = "";

export async function getBotUsername() {
    if (!BOT_USERNAME) {
        BOT_USERNAME ??= (await api.getMe()).username;
    }
    return BOT_USERNAME;
}
