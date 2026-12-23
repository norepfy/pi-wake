---
name: pi-wake
description: Manage one-time and recurring reminders, or wake this session when tasks finish.
---

Use the bundled CLI relative to this skill directory, not the project working directory:

- `<skill-dir>/scripts/pi-wake after 300 --label check_build` schedules one reminder in seconds. Use `every` for a recurring reminder.
- `<skill-dir>/scripts/pi-wake list` shows timers for this session. Use `cancel <id>` to remove one.
- For a new background task, run `nohup <skill-dir>/scripts/pi-wake watch --label build -- make >build.log 2>&1 </dev/null &` (replace `make` and the log path). `/wake` shows it while running. It reports `exit_N` automatically; don't also emit.
- For producers that send their own events, use `<skill-dir>/scripts/pi-wake emit --source build --kind finished`. Only reported events are visible.

Use short, non-sensitive labels (letters, digits, underscores or hyphens). Confirm scheduling only on success and keep the job ID for cancellation. If the listener is missing, ask the user to install the full pi-wake package and run `/reload`. Do not poll or keep a turn open while waiting.
