---
name: pi-wake
description: Manage one-time and recurring reminders, or wake this session when tasks finish.
---

CLI: `<skill-dir>/scripts/pi-wake`

- Timers (session): `after SECONDS [--label NAME]`, `every SECONDS [--label NAME]`, `list`, `cancel ID`.
- Watch: `watch --label NAME [--background [--log PATH]] -- CMD...`. Foreground default; POSIX background creates a new log at `PATH` or discards output; automatic `exit_N` on completion. Background `started` = launch only; `unknown` = may still be running.
- Events: `emit --source NAME --kind NAME` for standalone events.
