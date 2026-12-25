# @norepfy/pi-wake

[English](README.md)

将定时提醒和后台事件投递回发起它们的 Pi 会话。本包内置 Pi 扩展、`pi-wake` 技能及对应的 Python 3 命令行工具，无需单独安装技能或编译 TypeScript。

## 安装

需要 `PATH` 上可执行的 Python 3.8+（`python3`，仅使用标准库）和支持 `node:sqlite` 的 Pi 运行环境。同一会话只由一个实例负责投递，该实例退出后其他实例可接手。

```sh
pi install --local git:github.com/norepfy/pi-wake
```

去掉 `--local` 即为用户级安装。卸载时使用相同范围执行 `pi remove --local git:github.com/norepfy/pi-wake`。

本地开发时可改为安装可信的本地工作树：`pi install --local /absolute/path/to/pi-wake`（需保留该目录）。

## 使用

重启 Pi 或运行 `/reload`，然后尝试：

```text
/skill:pi-wake 10 分钟后提醒我检查构建结果。
/skill:pi-wake 列出当前会话的定时器。
```

终端底栏显示当前会话的下一个定时器、运行中的任务数和待处理事件，队列为空时自动隐藏。运行 `/wake` 可查看任务名称、已运行时间和待处理事件，不会调用模型。菜单打开期间事件暂缓投递。选中定时器后，默认选项为 `No`，按回车或 `Esc` 都会保留定时器，只有明确选择 `Yes` 才会取消。

要从启动时就显示任务，用 `watch` 包裹命令。例如在继承了 Pi 会话环境的包根目录下运行：

```sh
nohup skills/pi-wake/scripts/pi-wake watch --label build -- make >build.log 2>&1 </dev/null &
```

`watch` 在前台等待命令结束（示例中的 `&` 将它放到后台），保留命令的输出和退出码，结束时自动上报一次 `exit_N`，无需再调用 `emit`。任务在菜单中只读。如果监控进程意外退出，Pi 会提示任务结果未知，命令本身可能仍在运行。单独使用 `emit` 时，事件仍只在上报后可见。

扩展支持 Pi 的交互模式和 RPC 模式，会等待当前轮次结束。当 Pi 报告扩展提示（包括持久自定义对话框）或 TUI 草稿时，自动投递会暂停等待；不上报事件的内置选择器不在该保证范围内。若 Pi 已关闭，恢复同一会话即可补收事件。唤醒可能会触发新的一轮模型调用。

在交互终端中按 Esc 中止当前轮次时，已积压的后台事件、已到期的提醒与当前唤醒合并显示为一条通知，不会因此再启动模型。后台任务继续运行，新事件、未来的提醒和重复定时器的下一次触发仍可正常唤醒。

定时器、任务与事件元数据按会话保存在 `${XDG_CACHE_HOME:-~/.cache}/pi-wake/`。命令行用法见[内置技能](skills/pi-wake/SKILL.md)。`agent-link` 等外部事件源可以向同一会话发送回执，但 `pi-wake` 不会自动安装 `agent-link`。
