# @norepfy/pi-wake

[简体中文](README.zh.md)

Deliver timers and background events to the Pi session that requested them. The package includes a Pi extension, the `pi-wake` skill, and its Python 3 CLI—no separate skill install or TypeScript build required.

## Install

Requires `python3` on `PATH` (Python 3.8+, standard library only) and a Pi runtime with `node:sqlite`. Only one listener per session polls for delivery; another can take over if it exits.

```sh
pi install --local git:github.com/norepfy/pi-wake
```

Omit `--local` to install for the current user. To uninstall, run `pi remove --local git:github.com/norepfy/pi-wake` with the same scope.

For local development, install a trusted checkout instead: `pi install --local /absolute/path/to/pi-wake`. Keep the checkout available.

## Use

Restart Pi or run `/reload`, then try:

```text
/skill:pi-wake Remind me in 10 minutes to check the build.
/skill:pi-wake List this session's timers.
```

The terminal footer shows this session's next timer, running task count and pending events. It disappears when the queue is empty. Run `/wake` to inspect task labels, elapsed times and events without calling the model. Events wait while the menu is open. Timer cancellation defaults to `No`: Enter or Esc keeps the timer. Only an explicit `Yes` cancels it.

To see a task from the moment it starts, wrap the command with `watch`. From the package root in a shell that inherited Pi's session environment:

```sh
nohup skills/pi-wake/scripts/pi-wake watch --label build -- make >build.log 2>&1 </dev/null &
```

`watch` waits in the foreground (the example uses `&` to background it), preserves command output and exit status, and reports one `exit_N` event automatically. Don't also call `emit`. Running tasks are read-only in the menu. If the monitor dies, Pi reports the outcome as unknown. The command itself may still be running. Standalone `emit` events appear only after publication.

The extension runs in Pi's interactive and RPC modes. It waits for the current turn to finish. Automatic delivery waits while Pi reports an extension prompt (including persistent custom dialogs) or a TUI draft; built-in selectors that do not report events are outside this guarantee. If Pi is closed, resume the same session to catch up. A wake can start a new model turn.

When you interrupt a terminal turn with Esc, queued events, due reminders and the interrupted wake appear together in one notice without starting another turn. Background jobs keep running. New events and future reminders, including the next tick of a recurring timer, can still wake the session.

Timers, task and event metadata are stored under `${XDG_CACHE_HOME:-~/.cache}/pi-wake/`, grouped by session. The [bundled skill](skills/pi-wake/SKILL.md) documents the CLI. External producers such as `agent-link` can send receipts to the same session; `pi-wake` does not install `agent-link`.
