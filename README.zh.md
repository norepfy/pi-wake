<p align="center">
  <a href="https://github.com/norepfy/pi-buff"><img src="assets/pi-wake.svg" width="96" height="96" alt="pi-wake"></a>
</p>

<h1 align="center">pi-wake</h1>

<p align="center">
  <a href="README.md">English</a> · <a href="https://github.com/norepfy/pi-buff">pi-buff</a>
</p>

将定时提醒和后台事件投递回发起它们的 Pi 会话。内置扩展、`pi-wake` 技能和 Python 3 命令行工具，无需单独安装技能或编译 TypeScript。

## 安装

需要 `python3`（3.8+，仅标准库）和支持 `node:sqlite` 的 Pi 运行环境。

```sh
pi install --local git:github.com/norepfy/pi-wake
```

去掉 `--local` 即为用户级安装。同一来源可同时安装到两个范围，受信任项目中已启用的项目版优先。以上是 `pibuff` 使用的 Git 来源。使用 npm 版（`pi install --local npm:pi-buff-wake`）时，`pi:background-events` 任务 ID 联动需要 0.6.0 或更新版本。全局和项目请用同一来源。切换来源前，请先在原安装范围移除旧来源（`pi remove --local npm:pi-buff-wake` 或 `pi remove --local git:github.com/norepfy/pi-wake`）。本地开发可安装并保留可信工作树：`pi install --local /absolute/path/to/pi-wake`。

## 快速开始

重启 Pi 或运行 `/reload`，即可设置定时提醒：

```text
/skill:pi-wake 10 分钟后提醒我检查构建结果。
/skill:pi-wake 列出本会话的全部提醒，包括后台任务完成通知。
```

说**取消提醒**，任务会继续运行；说**停止任务**，才会尝试终止任务。`list` 列出定时器、监听中的任务和排队事件。`cancel ID` 只取消通知，静音后的任务仍可查到，直到任务结束。已交给 Pi 的通知可能仍会送达，取消单条事件也不会退订外部来源。

对于受管的 `watch --background`，`stop ID` 请求监控进程向命令进程组发送 SIGTERM。只有 `stopped` 表示已确认停止，自行脱离进程组的工作不在此范围。委派任务按 ID 匹配 `delegate status` 的 `wakeId`，由原会话执行 `delegate cancel RECEIPT`。其他来源需使用各自的任务管理能力。通知本身不授予停止任务的权限。

**活跃监听与离线补收**：Pi 运行期间（交互或 RPC 模式，每会话仅一个监听实例），会在当前轮次结束后主动轮询并唤醒会话（可能触发新一轮模型调用）。Pi 关闭后不会自动唤醒；恢复同一会话即可补收错过的提醒和事件。扩展可通过 `pi:background-events` 关联本次通知与任务 ID。通知和 ID 都不能证明任务完成，也不授予权限。

<details>
<summary>监控后台命令</summary>

在 Pi 中直接发起请求：

```text
/skill:pi-wake 在后台运行 make，日志写到 build.log，完成后提醒我。
```

或在继承了 Pi 会话环境的包根目录下直接运行 CLI：

```sh
skills/pi-wake/scripts/pi-wake watch --background --log build.log --label build -- make
```

- **默认前台模式：**`watch --label NAME -- COMMAND [ARG...]` 等待命令结束，保留输出和退出码，并自动上报一次 `exit_N`。找不到可执行文件时会向 stderr 输出错误、以 `127` 退出，并仍上报 `exit_127`。
- **后台模式（`--background`，仅 POSIX）：**分离前校验 Pi 会话环境，在独立会话中运行屏蔽 `SIGHUP` 的监控进程并关闭标准输入。它会在 `/wake` 中记录一条运行中标记，并在命令结束时上报一次 `exit_N`（Pi 关闭期间不会自动唤醒，恢复会话后补收）。
- **定时器和命令标签：**支持 1–64 个字符的单行文字，例如 `--label "构建 v2.0 🚀"`。标签仅作为数据展示，不是指令，请勿包含秘密。
- **日志文件（`--log PATH`）：**仅与 `--background` 配合使用。将合并后的 stdout/stderr 写入相对调用方当前目录解析的新建 `0600` 文件，拒绝覆盖已有文件。未指定 `--log` 时丢弃后台输出。若文件创建后命令启动失败，该新建日志文件可能为空。
- **后台启动结果：**标记写入且命令启动后，CLI 返回有效 JSON，例如 `{"ok": true, "id": "...", "pid": 1234, "log": "/abs/path", "status": "started"}`（`pid` 为监控进程 PID，与定时器无关；`log` 为绝对路径或 `null`）。`"started"` 仅确认已启动，不代表已完成或已投递。
- **后台失败与未知状态：**已知的后台启动失败会非零退出并输出 JSON，不会产生退出事件。启动确认缺失或丢失时会非零退出，返回 `status: "unknown"` 和 `id`；命令可能仍在运行，请勿盲目重试。若监控进程在启动后意外退出，Pi 会提示结果未知，但命令本身可能仍在运行。
- **独立事件：**`emit` 在调用时向当前会话收件箱发布一条事件。

</details>

<details>
<summary>行为说明与边界情况</summary>

- **底栏与 `/wake`：**底栏在 `😴` 后显示下一个定时器、运行中任务数和待处理事件，队列为空时隐藏。`/wake` 查看任务名称、已运行时间和事件，不调用模型（菜单打开期间暂缓投递）。运行中任务只读；取消定时器默认选 `No`，仅明确选 `Yes` 才会取消。
- **投递与监听：**同一会话只由一个实例轮询投递，退出后其他实例可接手。输入中的文字或空格不会阻塞唤醒，草稿不会被改动或发送。Pi 报告扩展弹窗（含持久自定义对话框）时仍会暂停投递；不上报事件的内置选择器不在保证范围内。
- **Esc 中止：**交互终端按 Esc 中止当前轮次时，积压事件、到期提醒与当前唤醒合并为一条通知，不再启动模型。后台任务继续运行，新事件、未来提醒和重复定时器的下一次触发仍可正常唤醒。
- **移出队列的唤醒：**按 Esc 或取回排队消息可能移除唤醒。若后续轮次结束时仍未收到该唤醒，监听实例会显示事件而不启动新一轮，等 Pi 记录通知后才清理。Pi 仍可能稍后投递原始输入，监听实例不会重发。
- **存储与升级：**默认目录为 `~/.cache/pi-wake`，不随项目的 `XDG_CACHE_HOME` 改变。以前使用自定义缓存目录的用户，如需保留待处理事件和定时器，请在**启动 Pi 和事件源之前**将 `PI_WAKE_ROOT` 设为原 `pi-wake` 目录的绝对路径。扩展和技能请一同更新。[命令行说明](skills/pi-wake/SKILL.md)。
- **外部事件：**每个事件以独立 JSON 文件原子写入 `$PI_WAKE_ROOT/inbox/<会话 ID>/`，无监听器时默认目录也相同。只写元数据：`source`、`kind`、`count` 和以秒为单位的 Unix 时间戳 `time`。可选的 `state`（`result`、`failure`、`unknown`，默认 `progress`）帮助压缩时保留结果，不代表内容可信。写入不等于已送达。当前监听会话由 `PI_WAKE_ACTIVE_SESSION` 标明；在 Pi 内如设置 `PI_WAKE_SESSION_ID`，必须与工具的 `PI_SESSION_ID` 一致。启用后，原会话可补收积压提醒，包括安装前写入的提醒。

</details>
