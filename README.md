<p align="center">
  <a href="https://github.com/norepfy/pi-buff"><img src="assets/pi-wake.svg" width="96" height="96" alt="pi-wake"></a>
</p>

<h1 align="center">pi-wake</h1>

<p align="center">
  <a href="README.zh.md">简体中文</a> · <a href="https://github.com/norepfy/pi-buff">pi-buff</a>
</p>

Deliver timers and background events back to the Pi session that requested them. Bundles the extension, the `pi-wake` skill, and its Python 3 CLI—no separate skill install or TypeScript build.

## Install

Requires `python3` (3.8+, stdlib only) and Pi with `node:sqlite`.

```sh
pi install --local git:github.com/norepfy/pi-wake
```

Omit `--local` for user scope. For the same package source, the enabled project copy takes precedence in trusted projects. This is the Git source used by `pibuff`. For npm (`pi install --local npm:pi-buff-wake`), use 0.6.0 or later for `pi:background-events` job ID integration. Use the same source globally and in projects. Before switching sources, remove the old one first in its original scope (`pi remove --local npm:pi-buff-wake` or `pi remove --local git:github.com/norepfy/pi-wake`). For local dev, install a trusted checkout you keep in place: `pi install --local /absolute/path/to/pi-wake`.

## Quick start

Restart Pi or run `/reload`, then try a reminder:

```text
/skill:pi-wake Remind me in 10 minutes to check the build.
/skill:pi-wake List this session's reminders, including background work.
```

Ask to **cancel a reminder** to leave work running, or **stop the task** to request termination. The CLI's `list` returns timers, monitored tasks and queued events. `cancel ID` removes only the notification; muted tasks remain identifiable until completion. It cannot recall an event already offered to Pi or unsubscribe an external source.

For a managed `watch --background`, `stop ID` asks its monitor to terminate the command group with SIGTERM. Only `stopped` confirms termination; independently detached work is outside the group. For delegated tasks, match the ID to `wakeId` in `delegate status` and use the original parent's `delegate cancel RECEIPT`. Other sources require their own task controls. No notification grants permission to stop work.

Active worker vs offline catchup: while Pi is running (interactive or RPC, one listener per session), it actively polls and wakes the session when the current turn ends—potentially starting a new model turn. If Pi is closed, nothing wakes it automatically; resume the same session later to catch up on missed reminders and events. The `pi:background-events` event lets extensions correlate live notices with job IDs. Neither a notice nor its ID proves completion or grants access.

<details>
<summary>Watch a background command</summary>

Ask in Pi:

```text
/skill:pi-wake Run make in the background, log to build.log, and wake me when it finishes.
```

Or run the CLI directly from the package root in a shell that inherited Pi's session environment:

```sh
skills/pi-wake/scripts/pi-wake watch --background --log build.log --label build -- make
```

- **Foreground (default):** `watch --label NAME -- COMMAND [ARG...]` waits for the command, keeps its output and exit code, and automatically reports one `exit_N` event. Non-existent programs print an error to stderr, exit `127`, and still report `exit_127`.
- **Background (`--background`, POSIX only):** Checks Pi's session environment before detaching, runs a detached monitor protected against `SIGHUP`, and disconnects stdin. It records one running marker in `/wake` and reports one `exit_N` event when the command finishes (while Pi is closed, delivery waits until the session resumes).
- **Timer and command labels:** Use 1–64 Unicode characters on one line. Spaces, punctuation and emoji are fine. Avoid secrets. Labels are displayed as data, not instructions.
- **Log file (`--log PATH`):** Available only with `--background`. Captures combined stdout/stderr into a new `0600` file resolved relative to the caller's cwd, and refuses existing files. Without `--log`, background output is discarded. If the command fails to start after the file is created, the new log file may remain empty.
- **Background startup result:** After the marker is recorded and the command starts, the CLI prints valid JSON such as `{"ok": true, "id": "...", "pid": 1234, "log": "/abs/path", "status": "started"}` (`pid` is the monitor PID, separate from timers; `log` is the absolute path or `null`). `"started"` confirms launch only—not completion or delivery.
- **Background failures and unknown outcomes:** Known background startup failures exit nonzero with JSON and emit no exit event. A missing or lost startup acknowledgment exits nonzero with `status: "unknown"` and `id`; the command may still be running, so avoid blindly retrying. If the monitor dies later, Pi reports the outcome as unknown while the command itself may still be running.
- **Standalone events:** `emit` publishes a single event to the session inbox when called.

</details>

<details>
<summary>Behavior and edge cases</summary>

- **Footer & `/wake`:** The footer shows `😴` followed by the next timer, running task count, and pending events. It hides this status when the queue is empty. `/wake` inspects labels, elapsed times, and events without calling the model (events wait while open). Running tasks are read-only; timer cancellation defaults to `No`—only explicit `Yes` cancels.
- **Delivery & listener:** Only one listener per session polls for delivery; another can take over if it exits. Typing or leaving spaces in the editor does not block delivery. Wake-ups leave your draft untouched and unsent. Delivery still waits while Pi reports an extension prompt (including persistent custom dialogs); built-in selectors that do not report events are outside this guarantee.
- **Esc interruption:** Interrupting a terminal turn with Esc combines queued events, due reminders, and the interrupted wake into one notice without starting another turn. Background jobs keep running; new events and future reminders (including recurring timers) can still wake the session.
- **Removed wake-ups:** Esc or dequeuing can remove a queued wake-up. If a later run finishes without receiving it, the listener shows the events without starting another turn and clears them only after Pi records the notice. Pi may still deliver the deferred original; the listener does not resend it.
- **Storage and upgrades:** The default is `~/.cache/pi-wake`, independent of the project's `XDG_CACHE_HOME`. If you used a custom cache, set `PI_WAKE_ROOT` to the absolute path of its existing `pi-wake` directory **before starting Pi and producers** to keep pending events and timers. Update the extension and skills together. [CLI reference](skills/pi-wake/SKILL.md).
- **External events:** Producers can atomically publish one JSON file per event to `$PI_WAKE_ROOT/inbox/<session-id>/` (same default even without a listener). Use metadata only: `source`, `kind`, `count` and Unix seconds in `time`. Optional `state` (`result`, `failure`, `unknown`, default `progress`) helps compaction retain outcomes without trusting the content. The directory is not proof of delivery. `PI_WAKE_ACTIVE_SESSION` identifies the session with a listener; `PI_WAKE_SESSION_ID`, if set inside Pi, must match the tool's `PI_SESSION_ID`. Pending events, including those from before installation, can wake the original session when enabled.

</details>
