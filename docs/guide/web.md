# Web 管理台

Web 管理台由两部分组成：

- `web/server`：Express 5 + TypeScript 本地 API 服务，**仅绑定 `127.0.0.1:3001`**，提供 Skill 扫描、全文件读取、多渠道导入与 Agent 目录同步能力。
- `web/client`：Vue 3 + Vite 前端，开发时将 `/api` 代理到 `127.0.0.1:3001`。

::: warning 运行模型与本地沙箱约束
- **必须在本地运行**：管理台操作的始终是运行该服务的**本地宿主机文件系统**。
- **纯前端无法直接操作访客本地文件**：现代浏览器具备严格沙箱隔离，任何公网静态页面都无法静默读写访客电脑系统中的 `~/.claude/skills` 或 `~/.codex/skills` 等目录。
- **独立桌面客户端**：若不希望依赖终端和 Node.js 启动，可使用 Tauri 打包生成的 `.exe` 桌面客户端，双击直接运行。
:::

## 启动

```bash
npm install
npm run dev
```

启动后在浏览器打开 `http://127.0.0.1:5173`。

## 导入 Skill 实操指南

点击页面右上角的 **「导入 Skill」** 按钮，会打开导入弹窗，支持以下 3 种方式：

### 方式 1：在线导入

在线导入先选择来源，再填写对应内容：

| 来源 | 填写内容 | 操作方式 |
| :--- | :--- | :--- |
| **Skills 搜索** | Skill 名称或关键词，如 `find-skills` | 搜索后从匹配结果中选择一个 Skill |
| **GitHub 仓库** | `owner/repo` 或完整 GitHub 地址 | 自动分析全部 `SKILL.md`，多选需要导入的 Skill |

- **推荐技能快捷检索**：搜索框下方根据根目录 `recommended-skills.json` 自动推荐常用技能标签，点击即可直接发起 `skills.sh` 搜索；本地已存在的技能会自动过滤隐藏。
- **技能收藏（星标与私有管理）**：搜索结果项支持点击 ⭐ 收藏。收藏数据保存在根目录 `favorites.json` 中并被 Git 忽略，方便后续随时在「技能收藏」标签页中筛选并一键安装到本地。
- **预检测机制（安全防错）**：点击「预检测 Skill 信息」后，系统会先从远端探测并解析该技能的名称、简介说明、附属文件列表以及本地冲突状态。
- **GitHub 仓库分析**：仓库只需填写一次；系统会列出所有 `SKILL.md` 并支持多选批量导入。缺少 `name` / `description` Frontmatter 的项目会标记为“兼容 Skill”，默认只在本地副本中自动补全元数据；也可以选择保持原文件直接导入。只有符号链接、危险路径或超限文件等安全问题才会阻止导入。
- **卡片式信息确认**：查看技能简介无误后，点击「确认下载入库」瞬间完成落盘；若不想导入也可点击「返回修改」重新输入。
- **覆盖控制**：若本地已存在同名技能，预检会给出明确的黄色冲突提示，并自动勾选确认覆盖。

### 方式 2：本地文件夹导入

适用于你本地已经写好一个 Skill 文件夹，或者从其他项目拷过来的目录：

1. 切换到 **「方式 2：本地文件夹」**。
2. 点击 **「选择 Skill 文件夹」** 选取该目录。
   - **必需规范**：文件夹根目录下**必须包含 `SKILL.md`**（带有 `name` 与 `description` 前言信息）。附带的 `resources/`、`scripts/` 会自动一并上传导入。
3. **存入仓库的目录名**：可留空（自动读取 `SKILL.md` 中的 `name`），也可以自定义指定一个英文目录名（如 `my-tool`）。

### 方式 3：压缩包导入（.zip / .tar.gz / .tgz）

适用于别人打包发给你的 Skill 压缩包：

1. 切换到 **「方式 3：压缩包」**。
2. 点击选择本地的 `.zip`、`.tar.gz` 或 `.tgz` 文件（单文件最大 20MB）。
3. 系统在服务端安全解压并做路径防穿越与软链接校验，确认包含合法 `SKILL.md` 后落盘。

---

## 核心功能

- **Skill 列表与检索**：按名称、目录或描述关键字过滤本地 Skill。
- **全文件在线查看**：右侧文件树展示 `SKILL.md` 与 `resources/`、`scripts/`、`references/` 等所有文件，点击任意文件即可在线查看；`.md` 文件支持**预览 / 源码**切换，脚本与配置文件以等宽代码块展示，二进制或超过 `512 KB` 的文件会给出明确提示。
- **编辑文本文件**：在 Markdown 源码视图或其他文本文件中点击「编辑」，修改后保存。切换文件时会提示未保存内容；保存前会检查文件是否被外部修改。仅支持 512 KB 以内的 UTF-8 文本文件。
- **多方式导入 Skill**：
  - **同步官方技能库（无需部署后端）**：顶栏提供「同步官方库」按钮，默认直连 GitHub 官方仓库（`chansanya/skills`），自动分析远端最新技能与本地差异，一键增量或覆盖更新，并具备无 Git 环境下的 GitHub Archive ZIP 自动回退支持；
  - **在线导入**：支持按名称搜索 Skills 市场，或输入 GitHub 仓库地址分析并批量勾选导入；
  - **本地文件夹**：直接选择本地文件夹上传导入（支持自定义目录名与覆盖）；
  - **压缩包**：上传 `.zip`、`.tar.gz` 或 `.tgz` 压缩包（最大 `20 MB`），自动校验 `SKILL.md` Frontmatter 并原子落盘。
- **同步到 Agent 总目录（WSL / 主机环境区分）**：支持多选 Skill，一键下发到本地 Agent 全局目录：
  - **Magpie 统一库深度协同（优先推荐）**：系统自动探测电脑中安装的 Magpie（`~/.config/magpie/library/skills/`）；若检测到 Magpie，管理台将 Magpie 统一库置顶作为首选同步目标，写入后自动调用 Magpie CLI 执行 `magpie library sync`，由 Magpie 自动通过 NTFS Junction 或复制方式分发给各个已激活的 Agent（如 Codex、Antigravity、Claude Code 等）；
  - **孤岛技能扫描与一键纳管**：智能扫描各个 Agent 目录（如 `.claude/skills`、`.codex/skills` 等）中未被 Magpie 统一库管理的本地独立技能，支持一键安全迁移入库并自动接入 Magpie 分发管理，有效杜绝循环覆盖；
  - **环境自适应**：在 Windows 与 WSL 环境下自动双向互嗅（Windows 下嗅探 WSL，WSL 下嗅探宿主 Windows），存在时提供「主机」与「WSL」两个独立切换选项；在 macOS 或原生 Linux 环境下不嗅探 WSL，直接作为单主机的「主机」选项；仅展示当前环境下真实安装的 Agent，自动过滤未安装的幽灵选项，防止误选；
  - **下发方式**：同环境（WSL 内或主机自身）默认采用高效的「软链接」（亦可切「复制文件」）；跨环境（WSL 与 Windows 主机之间跨边界）以及 Magpie 统一库则强制采用「复制文件」，确保 Windows 原生应用与符号链接兼容；
  - **自定义目录**：支持在对应视图下额外添加自定义 `~/...` 或 Windows 盘符路径；
  - **快捷打开目录**：每个 Agent 目录行、Magpie 统一库横幅及自定义路径旁均提供「快捷打开目录」按钮，点击后自动通过系统原生文件管理器（Windows 资源管理器 / macOS Finder / Linux 文件管理器）一键打开定位，若目标目录尚未创建则自动创建后打开。

## API 参考

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/api/skills` | 列出所有 Skill（`name`、`dir`、`description`、资源文件） |
| `GET` | `/api/skills/search?q=...` | 按名称或关键词搜索 Skills 目录 |
| `GET` | `/api/skills/recommended` | 获取推荐技能列表（读取根目录 `recommended-skills.json`） |
| `GET` | `/api/skills/favorites` | 获取本地收藏的技能列表 |
| `POST` | `/api/skills/favorites` | 添加 Skill 收藏（写入根目录 `favorites.json`，原子落盘） |
| `DELETE` | `/api/skills/favorites/:name` | 移除指定 Skill 收藏 |
| `GET` | `/api/skills/repository/official` | 获取默认官方技能仓库（`chansanya/skills`） |
| `POST` | `/api/skills/repository/inspect` | 分析 GitHub 仓库中的全部 Skill（支持 Git 与 ZIP 双通道） |
| `POST` | `/api/skills/repository/install` | 批量导入仓库分析结果中的选定 Skill |
| `GET` | `/api/skills/:name` | 返回 `SKILL.md` 完整内容与文件树 |
| `GET` | `/api/skills/:name/file?path=...` | 读取 Skill 目录内指定文件的文本内容 |
| `PUT` | `/api/skills/:name/file?path=...` | 保存文本文件，携带原始内容用于检测外部修改 |
| `POST` | `/api/skills/install` | 从 GitHub 仓库安装指定 Skill（SSE 实时日志流） |
| `POST` | `/api/skills/import-folder` | 上传本地文件夹导入 Skill（`multipart/form-data`） |
| `POST` | `/api/skills/import-archive` | 上传 `.zip` / `.tar.gz` / `.tgz` 导入 Skill |
| `GET` | `/api/agents/targets` | 检测并返回预置 Agent 全局目录及 Magpie 状态 |
| `POST` | `/api/agents/open-target` | 在系统文件资源管理器中快捷打开指定 Agent 目录（支持 WSL 路径与 Windows 宿主路径双向转换） |
| `POST` | `/api/agents/sync` | 将选定 Skill 同步到选定 Agent 或 Magpie 统一库 |
| `GET` | `/api/magpie/status` | 获取本地 Magpie 安装状态、版本号及分发信息 |
| `POST` | `/api/magpie/refresh` | 刷新 Magpie 状态缓存并重新检测 |
| `POST` | `/api/magpie/sync` | 手动触发 Magpie library sync 分发命令 |
| `GET` | `/api/magpie/migratable` | 扫描各 Agent 目录下尚未纳入 Magpie 统一库的孤岛 Skill |
| `POST` | `/api/magpie/migrate` | 将孤立的本地 Skill 迁移入 Magpie 统一库并建立分发链接 |

### `POST /api/skills/install`

```json
{ "source": "vercel-labs/agent-skills", "skill": "web-design-guidelines", "overwrite": false }
```

`source` 支持 `owner/repo`、GitHub 仓库地址或 `skills.sh` 技能链接。服务端通过 Git 获取并分析对应的 GitHub 仓库，按名称定位 Skill。

校验无符号链接且 `SKILL.md` Frontmatter 合法后，通过同文件系统暂存实现原子写入或覆盖。响应为 `text/event-stream`，事件类型：`log`、`done`、`error`。

## 安全约束

- 服务只监听 `127.0.0.1`，并校验 `Host` / `Origin` 请求头，防止 DNS rebinding 与跨站请求。
- 所有外部 CLI 调用均通过 `spawn` 以参数数组执行，`shell: false`，并限制输出大小与进程树超时终止。
- 导入与同步操作严格拦截符号链接与 `..` 路径穿越；自定义 Agent 目标路径必须位于当前用户主目录内且不与本仓库重叠。
