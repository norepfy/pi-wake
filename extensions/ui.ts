import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { batchSize, cancelTimer, type Queue, type Timer } from "./queue.ts";

function interval(ms: number) {
    if (ms % 86_400_000 === 0) return ms / 86_400_000 + "d";
    if (ms % 3_600_000 === 0) return ms / 3_600_000 + "h";
    if (ms % 60_000 === 0) return ms / 60_000 + "m";
    return ms / 1000 + "s";
}

function remaining(ms: number) {
    if (ms <= 0) return "due";
    if (ms < 60_000) return "in " + interval(Math.ceil(ms / 1000) * 1000);
    const minutes = Math.ceil(ms / 60_000);
    if (minutes < 60 || minutes % 60 === 0) return "in " + interval(minutes * 60_000);
    return `in ${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

export function footer({ timers, events, running }: Queue, sending: Set<string>) {
    const parts = [];
    const first = timers[0];
    if (first) {
        const chars = Array.from(first.label);
        const label = chars.length > 18 ? chars.slice(0, 17).join("") + "…" : first.label;
        const name = timers.length > 1 ? `${timers.length} · next` : label;
        const repeat = first.interval ? " · every " + interval(first.interval) : "";
        const when = sending.has(first.path) ? "delivering" : remaining(first.next - Date.now());
        parts.push(`${name} ${when}${repeat}`);
    }
    if (running.length) parts.push(`${running.length} running`);
    const waiting = events.filter(e => !sending.has(e.path)).length;
    if (waiting) parts.push(`${waiting}${events.length > batchSize ? "+" : ""} pending`);
    if (waiting < events.length && !sending.has(first?.path)) parts.push("delivering");
    return parts.length ? "😴 " + parts.join(" · ") : undefined;
}

function timerRow(timer: Timer, sending: Set<string>) {
    const when = sending.has(timer.path) ? "delivering" :
        timer.next <= Date.now() ? "due" : new Date(timer.next).toLocaleString();
    return `${timer.label} · ${when} · ${timer.interval ? "every " + interval(timer.interval) : "once"}`;
}

function elapsed(started: number) {
    const seconds = Math.max(0, Math.floor((Date.now() - started) / 1000));
    if (seconds < 60) return seconds + "s";
    const minutes = Math.floor(seconds / 60);
    return minutes < 60 ? minutes + "m" : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

export async function manage(ui: ExtensionContext["ui"], { timers, events, running }: Queue, sending: Set<string>, signal: AbortSignal) {
    const rows = [
        ...timers.map(timer => timerRow(timer, sending)),
        ...running.map(task => `Running · ${task.label} · ${elapsed(task.started)} · Job ${task.id}`),
        ...events.map(event => `${sending.has(event.path) ? "Delivering" : "Pending"} · ${event.text}`),
    ].map((row, i) => `${i + 1}. ${row}`);
    if (!rows.length) return ui.notify("Wake · No timers, running tasks or pending events", "info");

    const choice = await ui.select("Wake · Manage a timer or inspect a task or event", rows, { signal });
    if (!choice || signal.aborted) return;
    const index = rows.indexOf(choice);
    const timer = timers[index];
    if (!timer) {
        const task = running[index - timers.length];
        return ui.notify(task ? `${task.label} · Started ${new Date(task.started).toLocaleString()} · Job ${task.id}` : choice, "info");
    }
    if (sending.has(timer.path) && !timer.interval) return ui.notify("Already delivering · " + timer.text, "info");

    const action = timer.interval ? "Cancel future reminders" : "Cancel reminder";
    const details = `${timerRow(timer, sending)}\nJob ${timer.id}`;
    const answer = await ui.select(`${action}?\n${details}`, ["No", "Yes"], { signal });
    if (answer !== "Yes" || signal.aborted) return;
    try {
        const cleaned = await cancelTimer(timer);
        if (signal.aborted) return;
        if (cleaned) ui.notify(`Cancelled · ${timer.label}`, "info");
        else ui.notify(`Cancelled · ${timer.label} (could not remove delivery timestamp)`, "warning");
    } catch (error: any) {
        if (signal.aborted) return;
        ui.notify(error.code === "ENOENT" ? "Timer no longer exists" : `Could not cancel timer: ${error.message}`, "warning");
    }
}
