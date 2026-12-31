# 轮次彩色标记插件说明

在 DSH 会话页面的历史导轨上，右键点击某一轮的淡色横线即可给它上色，还可以写一句备注或标签；已标记的横线会变成更长、更粗的彩色短线，鼠标悬停时显示备注，方便在长会话里一眼找到关键节点。

## 交互

- 左键点击横线：保持 DSH 原生行为（跳转到该轮；未加载的历史轮次会先加载）。
- 右键点击横线：打开调色板，选择黄、绿、蓝、紫、红、橙之一；再次右键可改色，点「清除」可取消标记（同时删除备注）。
- 备注/标签：调色板里的输入框可写最多 200 字的备注，点颜色或「保存」/回车提交；只写备注不选颜色时默认用黄色标记。提交后关闭调色板。
- 悬停：鼠标停在带备注的彩色横线上，会在横线旁显示「第 N 轮 · 备注」的小浮层。
- 调色板打开时按 `Esc` 或点击别处可关闭；若备注有未保存的改动，关闭时会自动保存。

## 实现要点

- 客户端挂在根级插槽 `shell.overlay`，调色板通过 `createPortal` 渲染到 `document.body`，不受会话滚动容器裁剪。
- 导轨定位：扫描页面所有 `<nav>`，按结构 `nav > scroller > marks > button`（或 `aria-label` 含「轮次导航」）识别；当前 DSH 桌面版中 `<nav>` 在聊天列上方独立的 slot 容器里，不在 `[data-chat-flow]` 的父容器内。
- 指针定位：捕获阶段监听 `contextmenu`，优先用 `event.target.closest('button')`；事件落在导轨背景上时，按到各按钮垂直中心的距离取最近的一个。按钮文字（`aria-label`）里最后一个数字即轮次号。
- 上色：给宿主导轨按钮加 `data-dtm-mark="<颜色>"`，由注入的样式把 `::before` 横线改成 24×3px 彩色。
- 备注浮层：`pointerover` / `pointerout` 委托监听带 `data-dtm-mark` 的按钮，从内存中的标记读取备注，用 `createPortal` 渲染 `role="tooltip"` 的固定定位浮层（不写入 DSH 的 DOM）。
- 接口：`POST /api/turn-colors/list` 与 `POST /api/turn-colors/set`，注册在连接层的共享 Fetch 路由上，由宿主完成鉴权（Web 会话或桌面壳 IPC 桥）。

## 存储

- 文件：`$DSH_HOME/storages/dsh-turn-colors/marks.json`（默认 `~/.dsh/storages/dsh-turn-colors/marks.json`）。
- 内容：按会话 id 保存「第几轮 -> { color, note?, updatedAt }」；`note` 是你自己写的备注文本，不读取对话内容。
- 删除该文件即清空全部标记。高级用法：在插件条目配置里传入 `storagePath` 可改存储位置。

## 注意

- 历史轮次以 DSH 自己的轮次编号（`turn`）为准，标记不随消息内容变化。
- 若同时开多个窗口，标记以最后一次保存为准。
