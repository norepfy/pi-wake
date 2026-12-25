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
pi install --local npm:pi-buff-wake
```

Omit `--local` for user scope. Choose one source (Git alternative, also used by `pibuff`: `pi install --local git:github.com/norepfy/pi-wake`). Before switching sources, remove the old one first in its original scope (`pi remove --local npm:pi-buff-wake` or `pi remove --local git:github.com/norepfy/pi-wake`). For local dev, install a trusted checkout you keep in place: `pi install --local /absolute/path/to/pi-wake`.

## Quick start

Restart Pi or run `/reload`, then try a reminder:

```text
/skill:pi-wake Remind me in 10 minutes to check the build.
/skill:pi-wake List this session's timers.
```

Active worker vs offline catchup: while Pi is running (interactive or RPC, one listener per session), it actively polls and wakes the session when the current turn ends—potentially starting a new model turn. If Pi is closed, nothing wakes it automatically; resume the same session later to catch up on missed reminders and events.

<details>
<summary>Watch a background command</summary>

Wrap a command from the package root in a shell that inherited Pi's session environment:

```sh
nohup skills/pi-wake/scripts/pi-wake watch --label build -- make >build.log 2>&1 </dev/null &
```

`watch` waits in the foreground (`&` backgrounds it), preserves output and exit status, and reports one `exit_N` event automatically—do not also call `emit`.

If a `watch` monitor dies, Pi reports the outcome as unknown while the command itself may still be running. Standalone `emit` events appear only after publication.

</details>

<details>
<summary>Behavior and edge cases</summary>

- **Footer & `/wake`:** Footer shows the next timer, running task count, and pending events, hiding when empty. `/wake` inspects labels, elapsed times, and events without calling the model (events wait while open). Running tasks are read-only; timer cancellation defaults to `No`—only explicit `Yes` cancels.
- **Delivery & listener:** Only one listener per session polls for delivery; another can take over if it exits. Automatic delivery waits while Pi reports an extension prompt (including persistent custom dialogs) or a TUI draft; built-in selectors that do not report events are outside this guarantee.
- **Esc interruption:** Interrupting a terminal turn with Esc combines queued events, due reminders, and the interrupted wake into one notice without starting another turn. Background jobs keep running; new events and future reminders (including recurring timers) can still wake the session.
- **Storage & external producers:** Metadata lives under `${XDG_CACHE_HOME:-~/.cache}/pi-wake/`, grouped by session. Full CLI: [bundled skill](skills/pi-wake/SKILL.md). External producers such as `agent-link` can send receipts to the same session; `pi-wake` does not install `agent-link`.

</details>
