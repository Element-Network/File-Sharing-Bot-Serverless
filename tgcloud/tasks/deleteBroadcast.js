import { deleteItems, runPurge } from "../lib/plugins/broadcast.js";

export default async function (input) {
    // { items } = timed delete from /b -t, otherwise a whole broadcast
    if (input.items) await deleteItems(input.items);
    else await runPurge(input);
}
