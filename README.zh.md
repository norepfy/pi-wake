# @norepfy/pi-wake

[English](README.md)

将定时提醒和后台事件投递回发起它们的 Pi 会话。本包内置 Pi 扩展、`pi-wake` 技能及对应的 Python 3 命令行工具，无需单独安装技能或编译 TypeScript。

## 安装

需要 `PATH` 上可执行的 Python 3.8+（`python3`，仅使用标准库）。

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

终端底栏会显示当前会话的下一个定时器和待处理事件，队列为空时自动隐藏。运行 `/wake` 可在不调用模型的情况下查看事件，或选中定时器并确认取消（按 `Esc` 保持不变）。菜单打开期间事件会暂存等待。这里只显示已上报的事件，不追踪产生它们的进程。

扩展支持 Pi 的交互模式和 RPC 模式，会等待当前轮次结束且不覆盖草稿输入。若 Pi 已关闭，恢复同一会话即可补收事件。唤醒可能会触发新的一轮模型调用。

定时器与事件元数据按会话保存在 `${XDG_CACHE_HOME:-~/.cache}/pi-wake/`。命令行用法见[内置技能](skills/pi-wake/SKILL.md)。`agent-link` 等外部事件源可以向同一会话发送回执，但 `pi-wake` 不会自动安装 `agent-link`。
