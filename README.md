# 轮次彩色标记（dsh-turn-colors）

给 DeepSeek Harness（DSH）会话页面左侧的历史导轨加一层「重点标记」：在长会话里右键点一下某条淡色横线，就能把它变成醒目的彩色短线，还能写一句备注或标签，悬停即可看到，快速找回关键节点。

![DSH](https://img.shields.io/badge/DSH-%E2%89%A50.4.0--rc.2-4f46e5) ![License](https://img.shields.io/badge/license-MIT-green)

## 功能

- **右键上色**：右键历史导轨上的任意一轮，弹出六色调色板（黄 / 绿 / 蓝 / 紫 / 红 / 橙）。
- **备注 / 标签**：调色板里可以给这一轮写一句备注或标签（最多 200 字），悬停带备注的彩色横线时会在旁边显示；只写备注不选颜色时默认标成黄色。
- **醒目显示**：标记后的横线变为 24×3px 的彩色短线，比普通节点更长、更粗。
- **可改可清**：再次右键可改色、改备注；调色板里点「清除」取消标记（连同备注）；按 `Esc` 或点击别处关闭调色板，未保存的备注会自动保存。
- **不破坏原生操作**：左键点击横线仍是 DSH 原生行为（跳转到该轮；未加载的历史轮次会先加载）。
- **持久保存**：标记按「会话 + 轮次」保存在主进程侧的 JSON 文件里，刷新页面、重启 DSH 后仍然存在。
- **克制**：不修改 DSH 源码，不读取对话内容（只保存你自己写的备注）；中英文界面。

## 安装

要求 DSH **≥ 0.4.0-rc.2**（在 DSH 0.4.0-rc.2 桌面版上开发并验证）。

任选一种方式：

1. **从 GitHub 安装（DSH CLI）**

   ```sh
   dsh plugin add github:hctymlbrsy1/dsh-turn-colors#v1.1.0
   ```

2. **从 Release 压缩包安装**

   下载 [最新 Release](https://github.com/hctymlbrsy1/dsh-turn-colors/releases/latest) 里的 `dsh-turn-colors.tgz`，然后在 DSH 插件管理页选择安装本地包，或执行：

   ```sh
   dsh plugin add ./dsh-turn-colors.tgz
   ```

3. **从源码安装**

   ```sh
   git clone https://github.com/hctymlbrsy1/dsh-turn-colors.git
   dsh plugin add ./dsh-turn-colors
   ```

安装后刷新页面或重启 DSH 生效，无需额外配置。插件收录进 DSH 插件市场后，也可以直接在插件页搜索「轮次彩色标记 / Turn colors」安装。

## 怎么用

1. 打开任意一个已有至少 2 轮对话的会话，左侧会出现由淡色横线组成的历史导轨。
2. 把鼠标移到横线上，**右键点击**其中一条，弹出一个小调色板。
3. 选一种颜色（黄 / 绿 / 蓝 / 紫 / 红 / 橙），这条横线立刻变成 24×3px 的彩色短线。
4. 想加备注/标签就在调色板的输入框里写一句，点「保存」或按回车（只写备注不选颜色时默认黄色）。
5. 鼠标停在带备注的彩色横线上，旁边会显示「第 N 轮 · 备注」。
6. 想换颜色或改备注就再右键一次；想取消就右键后点「清除」。

## 数据存在哪

标记保存在主进程侧的 JSON 文件里，默认路径：

```
$DSH_HOME/storages/dsh-turn-colors/marks.json
```

Windows 默认是 `%USERPROFILE%\.dsh\storages\dsh-turn-colors\marks.json`。

结构为 `{ version, sessions: { <sessionId>: { "<turn>": { color, note?, updatedAt } } } }`。只存「哪个会话的哪一轮是什么颜色、写了什么备注」，不碰会话日志和聊天内容；删除这个文件即清空所有标记。高级用法：在插件条目配置里传入 `storagePath` 可以覆盖存储位置。

## 组成

| 文件 | 作用 |
| --- | --- |
| `index.js` | 主进程插件：通过 `ctx.connection.fetch.register` 注册 `POST /api/turn-colors/list` 和 `POST /api/turn-colors/set` 两个路由（走 DSH 连接层自带的鉴权桥），负责读写 JSON 文件。 |
| `client.js` | 浏览器插件：挂在根级 `shell.overlay` 插槽里，用 `createPortal` 把调色板和备注浮层渲染到 `document.body`；监听宿主历史导轨上的右键事件，通过 `data-dtm-mark` 属性和注入的 CSS 给横线上色，悬停时显示备注。 |
| `cordis.patch.yml` | 组合补丁：插入 `dsh-turn-colors` 这一行。 |
| `locale/*.json`、`icon.svg`、`docs/DETAIL.md`、`docs/DETAIL.en.md` | 插件管理页的展示信息（中 / 英）。 |

## 兼容性说明

- 本版本针对 DSH 0.4.0-rc.2 桌面版验证。客户端依赖宿主的这些扩展点与结构：`shell.overlay` 根级插槽、`useSessions` 根级 Hook、`ctx.connection.fetch` 共享 Fetch 路由，以及历史导轨的 DOM 形态（`<nav>` 下按 10px 间距排列的 `button`，`aria-label` 里带轮次数字，如「跳转到第 5 轮」）。
- 当前 DSH 客户端（桌面版内置 `@deepseek-ai/dsh-client-ui-chat`）的导轨 `<nav>` 并不在 `[data-chat-flow]` 的父容器里，而是渲染在聊天列上方独立的 slot 元素中（类名是构建 hash，如 `SNx2jG_frame` / `V4vHZW_scroll`），所以 `findRails` 扫描页面上所有 `<nav>`，按结构 `nav > div.scroller > div.marks > button`（以及 `aria-label` 中的「轮次导航」）识别导轨，不依赖类名。
- 右键事件用捕获阶段的 `contextmenu` 监听；命中导轨时 `preventDefault + stopPropagation`，优先取 `event.target.closest('button')`，落在导轨背景上则按几何距离取最近的按钮。轮次号从按钮 `aria-label` 里最后一个数字解析。
- 标记（颜色 + 备注）按 `sessionId + turn` 存储，与对话内容无关；同一会话在共享同一份 `$DSH_HOME` 的不同窗口里看到的是同一份标记。1.0 的旧数据（纯颜色字符串）加载时会自动兼容。
- 如果未来 DSH 大改了导轨的 DOM 结构（例如不再是 `<nav>` 下的 10px 间距按钮，或 `aria-label` 里不再带轮次数字），需要跟着调整 `client.js` 里的 `isRailNav` / `parseTurn`。

## 开发

- 源码无构建步骤：`index.js` 是 Node 侧 ESM 插件，`client.js` 是浏览器侧 bundle（使用宿主提供的 `react` / `react-dom`）。
- 语法检查：`node --check index.js`、`node --check client.js`。
- 本地开发时可把仓库 `link:` 进 profile：`dsh plugin add ./dsh-turn-colors`（或 `pnpm add link:<path>`）。客户端改动后宿主通过 `dsh-client-hmr` 的 500ms 轮询自动重建客户端 bundle，刷新页面即可；宿主 `index.js` 改动需要重启 DSH 或重新加载插件。

## English

**Turn colors** adds colour bookmarks to the turn rail on the left of DSH chat sessions. Right-click a rail tick to pick yellow, green, blue, purple, red or orange and optionally write a short note or tag; hovering a coloured tick shows its note. Right-click again to recolour, edit the note, or clear. Left-click keeps DSH's native jump behaviour. Marks are stored per session and turn under `$DSH_HOME/storages/dsh-turn-colors/marks.json`; no conversation content is read or modified.

Requirements: DSH ≥ 0.4.0-rc.2. Install with `dsh plugin add github:hctymlbrsy1/dsh-turn-colors#v1.1.0` or the release tarball. See [docs/DETAIL.en.md](docs/DETAIL.en.md) for implementation notes. License: MIT.

## 许可

[MIT](LICENSE) © 2026 hctymlbrsy1
