import { runBroadcast } from "../lib/plugins/broadcast.js";

export default async function (job) {
    await runBroadcast(job);
}
