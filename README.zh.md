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
pi install --local npm:pi-buff-wake
```

去掉 `--local` 即为用户级安装。仅选择一种来源（Git 备选，也是 `pibuff` 使用的来源：`pi install --local git:github.com/norepfy/pi-wake`）。切换来源前，请先在原安装范围移除旧来源（`pi remove --local npm:pi-buff-wake` 或 `pi remove --local git:github.com/norepfy/pi-wake`）。本地开发可安装并保留可信工作树：`pi install --local /absolute/path/to/pi-wake`。

## 快速开始

重启 Pi 或运行 `/reload`，即可设置定时提醒：

```text
/skill:pi-wake 10 分钟后提醒我检查构建结果。
/skill:pi-wake 列出当前会话的定时器。
```

**活跃监听与离线补收**：Pi 运行期间（交互或 RPC 模式，每会话仅一个监听实例），会在当前轮次结束后主动轮询并唤醒会话（可能触发新一轮模型调用）。Pi 关闭后不会自动唤醒；恢复同一会话即可补收错过的提醒和事件。

<details>
<summary>监控后台命令</summary>

在继承了 Pi 会话环境的包根目录下，用 `watch` 包裹命令：

```sh
nohup skills/pi-wake/scripts/pi-wake watch --label build -- make >build.log 2>&1 </dev/null &
```

`watch` 在前台等待命令结束（示例用 `&` 放到后台），保留输出和退出码，结束时自动上报一次 `exit_N`，无需再调用 `emit`。

如果 `watch` 监控进程意外退出，Pi 会提示结果未知，但命令本身可能仍在运行。单独使用 `emit` 时，事件仅在上报后可见。

</details>

<details>
<summary>行为说明与边界情况</summary>

- **底栏与 `/wake`：**底栏显示下一个定时器、运行中任务数和待处理事件，队列为空时隐藏。`/wake` 查看任务名称、已运行时间和事件，不调用模型（菜单打开期间暂缓投递）。运行中任务只读；取消定时器默认选 `No`，仅明确选 `Yes` 才会取消。
- **投递与监听：**同一会话只由一个实例轮询投递，退出后其他实例可接手。Pi 报告扩展提示（含持久自定义对话框）或 TUI 草稿时，自动投递会暂停等待；不上报事件的内置选择器不在保证范围内。
- **Esc 中止：**交互终端按 Esc 中止当前轮次时，积压事件、到期提醒与当前唤醒合并为一条通知，不再启动模型。后台任务继续运行，新事件、未来提醒和重复定时器的下一次触发仍可正常唤醒。
- **存储与外部事件源：**元数据按会话保存在 `${XDG_CACHE_HOME:-~/.cache}/pi-wake/`。完整 CLI 见[内置技能](skills/pi-wake/SKILL.md)。`agent-link` 等外部事件源可向同一会话发送回执，`pi-wake` 不会自动安装 `agent-link`。

</details>
