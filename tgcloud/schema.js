import { table, integer, text, boolean, json, index } from "sdk/db";

export const users = table("users", {
    id: integer("id").primaryKey(), // Telegram user ID
    credits: integer("credits").default(0),
    refers: integer("refers").default(0),

    freeCredits: integer("free_credits").default(0),
    usedCredits: integer("used_credits").default(0),
    totalCredits: integer("total_credits").default(0),

    gotRotaingCredits: integer("got_rotaing_credits", { mode: "timestamp" }),
    username: text("username"), // lowercase, without @

    isBan: boolean("is_ban").default(false),
    isAdmin: boolean("is_admin").default(false),
    isUploader: boolean("is_uploader").default(false),

    isVerify: boolean("is_verify").default(false),
    gotVerify: integer("got_verify", { mode: "timestamp" }),
    expireVerify: integer("expire_verify", { mode: "timestamp" }),

    isPremium: boolean("is_premium").default(false),
    gotPremium: integer("got_premium", { mode: "timestamp" }),
    expirePremium: integer("expire_premium", { mode: "timestamp" }),
});

export const tokens = table(
    "tokens",
    {
        tokenId: text("token_id").primaryKey(),
        userId: integer("user_id"),
        timeUse: integer("time_use").default(0),
        shortenerLink: text("shortener_link"),
        referLink: text("refer_link"),
        createdAt: integer("created_at", { mode: "timestamp" }),
    },
    (t) => ({
        createdIdx: index("idx_tokens_created").on(t.createdAt),
    }),
);

export const channels = table("channels", {
    channelId: integer("channel_id").primaryKey(),
    requestMode: boolean("request_mode").default(false),
    timeLimit: integer("time_limit"), // seconds
    users: json("users").default([]),
    approve: boolean("approve").default(false),
});

export const errorLogs = table("error_logs", {
    id: integer("id").primaryKey({ autoIncrement: true }),
    source: text("source"),
    message: text("message"),
    stack: text("stack"),
    actorId: integer("actor_id"),
    actorName: text("actor_name"),
    chatId: integer("chat_id"),
    target: text("target"),
    extra: text("extra"),
    createdAt: integer("created_at", { mode: "timestamp" }),
});
