import { db } from "sdk";
import { eq, gt, gte, and, sql } from "sdk/db";
import { users, tokens, channels } from "../schema.js";

import { randomToken } from "./helper/crypto.js";

const updateUser = (userId, values) =>
    db.update(users).set(values).where(eq(users.id, userId)).run();

const later = (seconds) => new Date(Date.now() + seconds * 1000);

export class Database {
    static async grantPremium(userId, seconds) {
        await this.addUser(userId);
        const now = Math.floor(Date.now() / 1000);
        await updateUser(userId, {
            isPremium: true,
            gotPremium: new Date(),
            expirePremium: sql`MAX(COALESCE(${users.expirePremium}, 0), ${now}) + ${seconds}`,
        });
    }

    static async addUserToChannel(channelId, userId) {
        await db
            .update(channels)
            .set({
                users: sql`CASE WHEN EXISTS (SELECT 1 FROM json_each(${channels.users}) WHERE value = ${userId})
                    THEN ${channels.users} ELSE json_insert(${channels.users}, '$[#]', ${userId}) END`,
            })
            .where(eq(channels.channelId, channelId))
            .run();
    }

    static async generateNewToken() {
        let token;
        do {
            token = randomToken();
        } while (await this.getToken(token));
        return token;
    }
    // ---------- Users ----------
    static async getUser(userId) {
        return db.select().from(users).where(eq(users.id, userId)).get();
    }

    static async presentUser(userId) {
        return Boolean(await this.getUser(userId));
    }

    static async addUser(userId, free = 0) {
        const result = await db
            .insert(users)
            .values({
                id: userId,
                credits: free,
                freeCredits: free,
                totalCredits: free,
            })
            .onConflictDoNothing()
            .run();
        return result.rowsAffected > 0;
    }

    static async allUsers() {
        return db.select().from(users).all();
    }

    static async countUsers() {
        return db.$count(users);
    }

    static async deleteUser(userId) {
        await db.delete(users).where(eq(users.id, userId)).run();
    }

    // ---------- Roles and ban ----------
    static async updateAdmin(userId, isAdmin) {
        await updateUser(userId, { isAdmin });
    }

    static async updateUploader(userId, isUploader) {
        await updateUser(userId, { isUploader });
    }

    static async updateBan(userId, isBan) {
        await updateUser(userId, { isBan });
    }

    static async isUserBan(userId) {
        return Boolean((await this.getUser(userId))?.isBan);
    }

    static async isAdmin(userId) {
        return Boolean((await this.getUser(userId))?.isAdmin);
    }

    static async isUploader(userId) {
        return Boolean((await this.getUser(userId))?.isUploader);
    }
    static async allAdmins() {
        return db.select().from(users).where(eq(users.isAdmin, true)).all();
    }

    static async allUploaders() {
        return db.select().from(users).where(eq(users.isUploader, true)).all();
    }

    // ---------- Credits and refers ----------
    static async addCredits(userId, amount) {
        const empty = sql`${users.credits} <= 0`;
        await updateUser(userId, {
            credits: sql`${users.credits} + ${amount}`,
            totalCredits: sql`CASE WHEN ${empty} THEN ${amount} ELSE ${users.totalCredits} + ${amount} END`,
            usedCredits: sql`CASE WHEN ${empty} THEN 0 ELSE ${users.usedCredits} END`,
            freeCredits: sql`CASE WHEN ${empty} THEN 0 ELSE ${users.freeCredits} END`,
        });
    }

    // only fills an empty balance, so it can't be paid twice
    static async giveRotatingCredits(userId, amount) {
        await db
            .update(users)
            .set({
                credits: amount,
                freeCredits: amount,
                totalCredits: amount,
                usedCredits: 0,
                gotRotaingCredits: new Date(),
            })
            .where(and(eq(users.id, userId), eq(users.credits, 0)))
            .run();
    }

    static async refundCredit(userId) {
        await updateUser(userId, {
            credits: sql`${users.credits} + 1`,
            usedCredits: sql`${users.usedCredits} - 1`,
        });
    }

    static async getCredits(userId) {
        return (await this.getUser(userId))?.credits ?? 0;
    }

    static async getRefers(userId) {
        return (await this.getUser(userId))?.refers ?? 0;
    }

    static async useCredits(userId, amount = 1) {
        const result = await db
            .update(users)
            .set({
                credits: sql`${users.credits} - ${amount}`,
                usedCredits: sql`${users.usedCredits} + ${amount}`,
            })
            .where(and(eq(users.id, userId), gte(users.credits, amount)))
            .run();
        return result.rowsAffected > 0;
    }

    static async addRefer(userId) {
        await updateUser(userId, { refers: sql`${users.refers} + 1` });
    }

    // ---------- Verify and premium ----------
    static async setVerify(userId, seconds) {
        await updateUser(userId, {
            isVerify: true,
            gotVerify: new Date(),
            expireVerify: later(seconds),
        });
    }

    static async removeVerify(userId) {
        await updateUser(userId, {
            isVerify: false,
            gotVerify: null,
            expireVerify: null,
        });
    }

    static async isVerified(userId) {
        const user = await this.getUser(userId);
        return Boolean(user?.isVerify && user.expireVerify > new Date());
    }

    static async setPremium(userId, seconds) {
        await updateUser(userId, {
            isPremium: true,
            gotPremium: new Date(),
            expirePremium: later(seconds),
        });
    }

    static async removePremium(userId) {
        await updateUser(userId, {
            isPremium: false,
            gotPremium: null,
            expirePremium: null,
        });
    }

    static async isPremium(userId) {
        const user = await this.getUser(userId);
        return Boolean(user?.isPremium && user.expirePremium > new Date());
    }
    static async allPremiums() {
        const now = Math.floor(Date.now() / 1000);
        return db
            .select()
            .from(users)
            .where(
                and(
                    eq(users.isPremium, true),
                    sql`${users.expirePremium} > ${now}`,
                ),
            )
            .all();
    }

    static async saveUsername(userId, username) {
        const name = username?.toLowerCase() ?? null;
        const result = await db
            .update(users)
            .set({ username: name })
            .where(
                and(
                    eq(users.id, userId),
                    sql`${users.username} IS NOT ${name}`,
                ),
            )
            .run();

        // usernames can change hands, so remove it from the previous owner
        if (name && result.rowsAffected > 0) {
            await db
                .update(users)
                .set({ username: null })
                .where(
                    and(
                        eq(users.username, name),
                        sql`${users.id} != ${userId}`,
                    ),
                )
                .run();
        }
    }

    static async getUserByUsername(username) {
        const name = username.replace(/^@/, "").toLowerCase();
        return db.select().from(users).where(eq(users.username, name)).get();
    }

    // ---------- Tokens ----------
    static async addToken(
        tokenId,
        userId,
        shortenerLink,
        referLink,
        timeUse = 0,
    ) {
        await db
            .insert(tokens)
            .values({
                tokenId,
                userId,
                shortenerLink,
                referLink,
                timeUse,
                createdAt: new Date(),
            })
            .run();
    }

    static async getToken(tokenId) {
        return db
            .select()
            .from(tokens)
            .where(eq(tokens.tokenId, tokenId))
            .get();
    }

    static async useToken(tokenId) {
        await db
            .update(tokens)
            .set({ timeUse: sql`${tokens.timeUse} + 1` })
            .where(eq(tokens.tokenId, tokenId))
            .run();
    }

    static async deleteToken(tokenId) {
        await db.delete(tokens).where(eq(tokens.tokenId, tokenId)).run();
    }

    static async getTokenByRefer(userId, referId) {
        return db
            .select()
            .from(tokens)
            .where(
                and(eq(tokens.userId, userId), eq(tokens.referLink, referId)),
            )
            .get();
    }

    static async updateTokenTime(tokenId) {
        await db
            .update(tokens)
            .set({ createdAt: new Date() })
            .where(eq(tokens.tokenId, tokenId))
            .run();
    }

    // ---------- Channels ----------
    static async addChannel(channelId, values = {}) {
        await db
            .insert(channels)
            .values({ channelId, ...values })
            .onConflictDoNothing()
            .run();
    }

    static async getChannel(channelId) {
        return db
            .select()
            .from(channels)
            .where(eq(channels.channelId, channelId))
            .get();
    }

    static async allChannels() {
        return db.select().from(channels).all();
    }

    static async updateChannel(channelId, values) {
        await db
            .update(channels)
            .set(values)
            .where(eq(channels.channelId, channelId))
            .run();
    }

    static async deleteChannel(channelId) {
        await db
            .delete(channels)
            .where(eq(channels.channelId, channelId))
            .run();
    }
}
