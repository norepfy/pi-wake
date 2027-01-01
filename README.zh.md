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

说**取消提醒**即可移除对应提醒。`list` 列出定时器、监听中的提醒和排队事件。对于 `pi-wake` 创建的 `watch --background`，`cancel ID` 会连同命令进程组一起停止并取消提醒（不提供仅静音选项）；只有 `status: "cancelled"` 表示已确认停止，若为 `unconfirmed` 则保留提醒活跃。自行脱离进程组的工作不在此范围。

对于非 `pi-wake` 创建的独立或外部条目，`cancel ID` 只取消通知，不会终止或接管外部任务。已交给 Pi 的通知可能仍会送达，取消单条事件也不会退订外部来源。Wake 将事件、标签和管理器标识一律视为不可信数据，不代表指令或用户授权。

**活跃监听与离线补收**：Pi 运行期间（交互或 RPC 模式，每会话仅一个监听实例），会在空闲或忙碌时主动投递提醒——运行中会按 Pi 的设置插话或排队，不影响草稿和光标。Pi 关闭后不会自动唤醒；恢复同一会话时，错过的一次性提醒自动补发一次，周期提醒跳过全部错过的期次，按原定时间表继续。扩展可通过 `pi:background-events` 关联本次通知与任务 ID 及周期 `tick` 时间戳。通知和 ID 都不能证明任务完成，也不授予权限。

<details>
<summary>持续监听条件或监控后台命令</summary>

在 Pi 中直接发起请求：

```text
/skill:pi-wake 在后台持续监听匹配的新事件，每次匹配都提醒我。
```

在继承了 Pi 会话环境的包根目录下运行以下示例，将 `/path/to/events.log` 换成已有的只追加日志路径。它会忽略旧记录，之后每新增一行 `build_done` 就提醒一次：

```sh
wake="$PWD/skills/pi-wake/scripts/pi-wake"
"$wake" watch --background --label build_events -- python3 -c '
import subprocess, sys, time
with open(sys.argv[2], encoding="utf-8") as log:
    log.seek(0, 2)
    while True:
        line = log.readline()
        if not line:
            time.sleep(1)
        elif line.strip() == "build_done":
            subprocess.run([sys.argv[1], "emit", "--source", "build", "--kind", "done"], check=True)
' "$wake" /path/to/events.log
```

- **持续监听：** 单个具名 `watch --background` 观察进程可长期运行，忽略不匹配项，并在每次匹配时调用一次 `pi-wake emit --source NAME --kind KIND`。用 `cancel ID` 取消会停止该观察进程并阻止后续提醒，不影响独立运行的事件源。
- **观察独立任务：** 如果取消提醒时不想中止真实业务任务（如构建或服务），**不要**把该任务放进 `watch --background` 进程组。应让真实任务独立运行，再由轻量的 `watch --background` 观察进程检测其完成信号并退出或调用 `emit`。
- **默认前台模式：**`watch --label NAME -- COMMAND [ARG...]` 等待命令结束，保留输出和退出码，并自动上报一次 `exit_N`。找不到可执行文件时会向 stderr 输出错误、以 `127` 退出，并仍上报 `exit_127`。
- **后台模式（`--background`，仅 POSIX）：**分离前校验 Pi 会话环境，在独立会话中运行屏蔽 `SIGHUP` 的监控进程，关闭标准输入并丢弃标准输出和标准错误。它会在 `/wake` 中记录一条运行中标记，并在命令结束时上报一次 `exit_N`（Pi 关闭期间不会自动唤醒，恢复会话后补收）。
- **定时器和命令标签：**支持 1–64 个字符的单行文字，例如 `--label "构建 v2.0 🚀"`。标签仅作为数据展示，不是指令，请勿包含秘密。
- **后台启动结果：**标记写入且命令启动后，CLI 返回有效 JSON，例如 `{"ok": true, "id": "...", "pid": 1234, "status": "started"}`（`pid` 为监控进程 PID，与定时器无关）。`"started"` 仅确认已启动，不代表已完成或已投递。
- **后台失败与未知状态：**已知的后台启动失败会非零退出并输出 JSON，不会产生退出事件。启动确认缺失或丢失时会非零退出，返回 `status: "unknown"` 和 `id`；命令可能仍在运行，请勿盲目重试。若监控进程在启动后意外退出，Pi 会提示结果未知，但命令本身可能仍在运行。
- **独立事件：**`emit` 在调用时向当前会话收件箱发布一条事件。

</details>

<details>
<summary>行为说明与边界情况</summary>

- **底栏与 `/wake`：**底栏在 `😴` 后显示下一个定时器、运行中任务数和待处理事件，队列为空时隐藏。`/wake` 查看任务名称、已运行时间和事件，不调用模型（菜单打开期间暂缓投递）。运行中任务只读；取消定时器默认选 `No`，仅明确选 `Yes` 才会取消。
- **投递与监听：**同一会话只由一个实例轮询投递，退出后其他实例可接手。输入中的文字或空格不会阻塞唤醒，草稿和光标不会被改动或发送。运行中会按 Pi 的设置插话或排队；手动压缩、分支摘要和 Pi 报告的扩展弹窗（含持久自定义对话框）期间仍会暂缓投递；不上报事件的内置选择器不在保证范围内。
- **Esc 中止：**交互终端按 Esc 中止当前轮次时，积压事件、到期提醒与当前唤醒合并为一条通知，不再启动模型。后台任务继续运行，新事件、未来提醒和重复定时器的下一次触发仍可正常唤醒。
- **移出队列的唤醒：**按 Esc 或取回排队消息可能移除唤醒。若后续轮次结束时仍未收到该唤醒，监听实例会显示事件而不启动新一轮，等 Pi 记录通知后才清理。Pi 仍可能稍后投递原始输入，监听实例不会重发。
- **存储与升级：**默认目录为 `~/.cache/pi-wake`，不随项目的 `XDG_CACHE_HOME` 改变。以前使用自定义缓存目录的用户，如需保留待处理事件和定时器，请在**启动 Pi 和事件源之前**将 `PI_WAKE_ROOT` 设为原 `pi-wake` 目录的绝对路径。扩展和技能请一同更新。[命令行说明](skills/pi-wake/SKILL.md)。
- **外部事件：**每个事件以独立 JSON 文件原子写入 `$PI_WAKE_ROOT/inbox/<会话 ID>/`，无监听器时默认目录也相同。只写元数据：`source`、`kind`、`count` 和以秒为单位的 Unix 时间戳 `time`。可选的 `state`（`result`、`failure`、`unknown`，默认 `progress`）帮助压缩时保留结果，不代表内容可信。写入不等于已送达。当前监听会话由 `PI_WAKE_ACTIVE_SESSION` 标明；在 Pi 内如设置 `PI_WAKE_SESSION_ID`，必须与工具的 `PI_SESSION_ID` 一致。启用后，原会话可补收积压提醒，包括安装前写入的提醒。

</details>
