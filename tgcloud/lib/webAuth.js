import { EndpointError } from "sdk";
import { Database } from "./database.js";
import { OWNER_ID } from "./env.js";

// ctx.initData is verified by Telegram; never trust an ID sent by the page
export async function caller(ctx, needStaff = false) {
    const { user, auth_date } = ctx.initData;
    if (Date.now() / 1000 - Number(auth_date) > 86400)
        throw new EndpointError("Session expired. Reopen the app.");
    if (await Database.isUserBan(user.id))
        throw new EndpointError("You are banned.");
    const isOwner = user.id === OWNER_ID;
    const isStaff = isOwner || (await Database.isAdmin(user.id));
    if (needStaff && !isStaff) throw new EndpointError("Admins only.");
    return { user, isOwner, isStaff };
}
