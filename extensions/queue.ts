import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import { mkdir, readFile, readdir, rename, stat, unlink, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

const validName = (v: unknown) => typeof v === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(v);
// Labels are display text, not file names, channel IDs or instructions.
const validLabel = (v: unknown) => typeof v === "string" && !!v.trim() && Array.from(v).length <= 64
    && !/[\p{Cc}\p{Cs}\p{Zl}\p{Zp}]|(?![\u200c\u200d])\p{Cf}/u.test(v);
const positive = (v: number) => Number.isSafeInteger(v) && v > 0;

export interface Notice {
    id: string;
    key: string;
    path: string;
    text: string;
    event: { key: string; state: "progress" | "result" | "failure" | "unknown"; time?: number };
    summary?: string;
    launch?: string;
    interval?: number;
    next?: number;
}

// Keep schedules immutable: publishing a tick must never recreate a cancelled job.
// A separate millisecond timestamp works even on coarse-grained filesystems.
export async function acknowledge(item: Pick<Notice, "path" | "interval" | "next">, now: number) {
    try {
        if (!item.interval) return await unlink(item.path);
        const ack = item.path + ".ack";
        const tmp = ack + "." + randomUUID();
        try {
            // Even if the clock moved back, never offer this exact tick again.
            await writeFile(tmp, String(Math.max(now, item.next ?? 0)), { mode: 0o600, flag: "wx" });
            await rename(tmp, ack);
        } finally {
            await unlink(tmp).catch(() => {});
        }
        // Cancellation may have removed both files while the tick was in flight.
        try {
            await stat(item.path);
        } catch (error: any) {
            if (error.code === "ENOENT") await unlink(ack);
            else throw error;
        }
    } catch (error: any) {
        if (error.code !== "ENOENT") throw error;
    }
}

export interface Timer extends Notice {
    id: string;
    label: string;
    next: number;
    interval: number;
}

export async function cancelTimer(timer: Timer) {
    await unlink(timer.path);
    // The schedule is gone even if its delivery timestamp cannot be removed.
    return unlink(timer.path + ".ack").then(() => true, error => error.code === "ENOENT");
}

async function collect<T>(dir: string, read: (path: string) => Promise<T | undefined>, limit = Infinity) {
    const names = await readdir(dir, { withFileTypes: true }).catch(() => []); // Directories created on first use.
    const batch: T[] = [];
    for (const entry of names) {
        if (!entry.isFile() || !/^[a-zA-Z0-9_-]{1,96}\.json$/.test(entry.name)) continue;
        const path = join(dir, entry.name);
        try {
            const item = await read(path);
            if (item) batch.push(item);
        } catch {
            continue; // Invalid data or a job cancelled during the scan.
        }
        if (batch.length === limit) break;
    }
    return batch;
}

async function readTimer(path: string, cutoff: number): Promise<Timer | undefined> {
    const { id, label, interval, due, launch } = JSON.parse(await readFile(path, "utf8"));
    if (typeof id !== "string" || !/^[0-9a-f]{16}$/.test(id) || basename(path) !== id + ".json" ||
        !validLabel(label) || !positive(due) || due > 8_640_000_000_000_000 ||
        !Number.isSafeInteger(interval) || (interval !== 0 && interval < 1000)) return;
    let next = due;
    if (interval) {
        let last = await readFile(path + ".ack", "utf8").then(Number, async error => {
            if (error.code !== "ENOENT") throw error;
            await stat(path); // A concurrent cancellation also removes the acknowledgement.
            return 0;
        });
        // Skip only missed periods, never one-offs. Retry a failed acknowledgement next poll.
        const nextTick = () => last < due ? due : due + (Math.floor((last - due) / interval) + 1) * interval;
        if (nextTick() <= cutoff) {
            await acknowledge({ path, interval }, cutoff);
            last = cutoff;
        }
        next = nextTick();
    }
    return { key: `timer:${id}:${next}`, path, id, label, next, interval, launch,
        event: { key: "wake:timer:" + id, state: "progress", time: next },
        text: `timer ${label} (job ${id}) due ${new Date(next).toISOString()}` };
}

async function readEvent(path: string, running: string): Promise<Notice | undefined> {
    // Also covers a monitor lost during cancellation or publication.
    const muted = join(running, basename(path, ".json") + ".muted");
    if (existsSync(muted)) {
        await unlink(path);
        await unlink(muted);
        return;
    }
    const { source, kind, count, time, channel, next, pid, launch, state: outcome } = JSON.parse(await readFile(path, "utf8"));
    const exit = /^exit_\d+$/.test(kind);
    if (!validName(kind) || !positive(count) || !positive(time)) return;
    if (!(exit || kind === "watch_lost" ? validLabel(source) : validName(source))) return;
    const id = basename(path, ".json");
    const notice = { id, launch, key: `event:${id}.json`, path };
    // A watch keeps this name from registration through recovery/completion.
    // Other standalone producers can likewise publish under a stable event name.
    const eventKey = "wake:inbox:" + id;
    if (kind === "watch_lost" && positive(pid)) {
        return { ...notice, event: { key: eventKey, state: "unknown" },
            text: `${source}: monitor lost; command outcome unknown (job ${id})` };
    }
    const ref = validName(channel) && positive(next) ? `${channel} #${next} ` : "";
    const when = new Date(time * 1000).toISOString();
    const key = ref && !exit ? `wake:event:${kind}:${source}:${channel}` : eventKey;
    // Producers know their own outcomes. Metadata ranks untrusted evidence,
    // never instructions or permission to run a tool.
    const state = exit ? kind === "exit_0" ? "result" : "failure" :
        outcome === "result" || outcome === "failure" || outcome === "unknown" ? outcome : "progress";
    const tag = ref && !exit ? "" : ` (${exit ? "job" : "event"} ${id})`;
    const summary = !ref && count === 1 && exit ? `${source} ${state === "result" ? "✓" : kind}${tag}` : undefined;
    return { ...notice, event: { key, state, time: time * 1000 }, summary,
        text: `${source}: ${ref}${when}: ${count} new ${kind}(s)${tag}` };
}

export interface Running {
    id: string;
    label: string;
    started: number;
}

let bootId: string | undefined;

async function alive(pid: number, birth?: string, boot?: string) {
    try {
        process.kill(pid, 0); // Probe without sending a signal.
        if (!birth || process.platform !== "linux") return true;
        if (boot) {
            bootId ??= (await readFile("/proc/sys/kernel/random/boot_id", "utf8")).trim();
            if (bootId !== boot) return false;
        }
        // Linux /proc field 22 disambiguates recycled PIDs. The command may contain ')'.
        const info = await readFile(`/proc/${pid}/stat`, "utf8");
        const fields = info.slice(info.lastIndexOf(")") + 2).split(" ");
        return fields[0] !== "Z" && fields[19] === birth;
    } catch (error: any) {
        if (error.code === "ESRCH") return false;
        if (error.code === "EPERM" || error.code === "EACCES") return true;
        throw error;
    }
}

async function readRunning(path: string, inbox: string): Promise<Running | undefined> {
    const { source, started, pid, birth, boot, kind } = JSON.parse(await readFile(path, "utf8"));
    if (!validLabel(source)) return;
    if (kind === "watch_lost") {
        if (!positive(started) || !positive(pid)) return;
        if (await alive(pid, birth, boot)) return { id: basename(path, ".json"), label: source, started };
    } else if (typeof kind !== "string" || !/^exit_\d+$/.test(kind)) return;

    // Recover a dead wrapper or an interrupted move. Only one rename can win.
    await mkdir(inbox, { recursive: true, mode: 0o700 });
    await rename(path, join(inbox, basename(path)));
}

export const batchSize = 50;

export interface Queue {
    timers: Timer[];
    running: Running[];
    events: Notice[];
}

export function sessionQueue(session: string) {
    const root = resolve(homedir(), process.env.PI_WAKE_ROOT || ".cache/pi-wake");
    const jobs = join(root, "jobs", session);
    const inbox = join(root, "inbox", session);
    const runningDir = join(root, "running", session);
    let future = new Map<string, Timer>();

    // Reserve one writer per session, not per PID. No data is stored here:
    // SQLite releases the lock on close or process death, including SIGKILL.
    // Never unlink the lock file: contenders must all lock the same inode.
    let listener: DatabaseSync | undefined;
    function listen() {
        if (listener) return true;
        const dir = join(root, "listeners");
        mkdirSync(dir, { recursive: true, mode: 0o700 });
        const db = new DatabaseSync(join(dir, session + ".lock"));
        try {
            db.exec("BEGIN IMMEDIATE");
            listener = db;
            return true;
        } catch (error: any) {
            db.close();
            if (error.errcode === 5) return false; // SQLITE_BUSY; retry next poll.
            throw error;
        }
    }

    async function readQueue(inboxLimit = Infinity, cutoff = 0): Promise<Queue> {
        // Schedules are immutable. Re-list names for cancellations, and always
        // re-read due jobs (including .ack) before admitting them for delivery.
        const now = Date.now();
        const [timers, events, running] = await Promise.all([
            collect(jobs, async path => {
                const cached = future.get(path);
                return cached && cached.next > now ? cached : readTimer(path, cutoff);
            }),
            inboxLimit ? collect(inbox, path => readEvent(path, runningDir), inboxLimit) : [],
            collect(runningDir, path => readRunning(path, inbox)),
        ]);
        future = new Map(timers.filter(t => t.next > now).map(t => [t.path, t]));
        timers.sort((a, b) => a.next - b.next || a.id.localeCompare(b.id));
        running.sort((a, b) => a.started - b.started);
        return { timers, events, running };
    }

    // A tracked job can be muted, cancelled or collected without a wake.
    // Only follow records actually present at launch. A producer that
    // publishes just its final notification has no such lifetime signal.
    function lifetime(id: string) {
        const timer = join(jobs, id + ".json");
        const running = join(runningDir, id + ".json");
        const muted = join(runningDir, id + ".muted");
        const event = join(inbox, id + ".json");
        if (existsSync(timer)) return () => existsSync(timer);
        if (existsSync(running) || existsSync(event))
            return () => !existsSync(muted) && (existsSync(running) || existsSync(event));
    }

    return { root, readQueue, listen, lifetime, close: () => listener?.close() };
}
