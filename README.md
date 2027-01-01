# DSH 状态条插件

在输入框上方显示一条状态，并在每轮真人消息里给模型注入一行状态：

    【当前状态】YYYY-MM-DD（周X）HH:mm ｜ 工作/闲聊 ｜ 进度：… ｜ 下一步：…

未设置进度和下一步时：

    【当前状态】YYYY-MM-DD（周X）HH:mm ｜ 工作/闲聊 ｜ 今日尚未设置

实测环境：DSH 0.3.0-rc.5 与 0.4.0-rc.1 桌面版（Windows，profile `desktop`）。声明兼容范围 `>=0.3.0-rc.5 <0.4.0-0 || >=0.4.0-rc.1 <0.5.0-0`。

## 它做什么

- **每轮一行**：每当有真人用户消息进入一步时，把当前状态追加进模型上下文；一轮（turn）最多注入一次，同一轮多步不会重复。
- **不刷聊天框**：注入内容以 `source.kind = "status-bar"` 隐藏消息写入会话日志，只给模型看，聊天界面不出气泡。
- **真实时间**：注入时用 `new Date()` 读取本机系统实时时间（本地时区，分钟精度），不拿会话上下文里的时间推算。状态条面板本身不显示时钟。
- **只报状态**：注入内容只有这一行状态；不写工作/闲聊该怎么表现的规则，不存长期记忆，不读写 `USER.md` / `MEMORY.md`。

## 安装

### 方式一：从 GitHub 安装（推荐）

```bash
dsh plugin --profile desktop add github:2q366/dsh-turn-status-bar
```

首次安装若提示构建批准（`allowBuilds`），按提示把对应 key 写入 profile 的 `pnpm-workspace.yaml` 后重试。想锁定版本可加 `#<commit-sha>`。

### 方式二：本地目录安装

解压或克隆到一个固定位置（桌面版以 pnpm `link:` 本地目录方式安装，装好后别移动或删除）。

- **桌面版（已实测）**：插件页 → 添加插件 → 填本目录的绝对路径。装好立即生效（热更新），无需重启；当前安装到 `desktop` profile。
  - 卸载：插件页移除，或用插件管理 `remove_bundle` 移除 `dsh-turn-status-bar`。
  - 移动/删除本目录后插件会失效，需要重新添加或还原。
- **命令行（web profile，本机未单独实测）**：

        dsh --version        # 需要 0.3.0-rc.5 及以上的 0.3.x / 0.4.x
        dsh plugin --profile web add C:\tools\dsh-turn-status-bar
        dsh web              # 已在运行的话先关掉再启动

  - 命令行安装需要 pnpm（`npm i -g pnpm`）。
  - 卸载：`dsh plugin --profile web remove dsh-turn-status-bar`

依赖说明：运行时的 `@deepseek-ai/*`（cordis、dsh-llm、dsh-tools、dsh-home-paths、dsh-client-connection）由 DSH 宿主提供，插件以 `peerDependencies` 声明。本地链接安装时 pnpm 可能提示无法解析 linked package 的 peerDependencies，属正常现象，宿主运行时会解析，不影响加载。若以后发布到 npm registry 安装，请确认 `@deepseek-ai/*` 不被打进插件自己的 `node_modules`，避免模块双实例。

## 使用

- **模式切换**：状态条在输入框上方，点「工作 ⇄ 闲聊」按钮一键切换并立即保存（不需要在聊天里通知谁）；下一次真人消息注入时模型读到新状态。
- **作用域选择**：状态条上的下拉框直接选「工作区 / 会话 / 全局」，选完立即生效并保存在本机（`data/status-bar/scope.json`），不需要改 `cordis.patch.yml` 或重启；`cordis.patch.yml` 里的 `scope` 只是没选过时的默认值。三种作用域：**工作区**＝同一工作区的会话共享，不同工作区分开；**会话**＝每个会话各记各的；**全局**＝全部共享。模式（工作/闲聊）也跟着作用域独立；换到工作区或会话时，原来全局下存的状态不会带过来，重新填一次就好。
- **进度 / 下一步**：直接对助手说一句话即可，例如「进度改成搭建插件骨架，下一步验证注入」。助手会调用 `set_status` 工具保存，不需要手动编辑。刚装好时模型不会主动写入进度/下一步，要先主动说一遍才会调用 `set_status`；之后可继续说或点「编辑」手动改。
  - 工具签名：`set_status(progress?, next_step?)`。未传的字段保持不变；传空字符串表示清空；两项都为空时状态显示「今日尚未设置」。
  - `set_status` 只改 `progress` / `next_step`，不改模式；切模式请点按钮（或经面板接口传 `mode`）。
- **跨天重置**：今日进度和下一步不跨天保存，过了 0 点自动清零——新的一天显示「今日尚未设置」、模式回到默认「工作」；旧日期的文件保留不删。
- **手动编辑**：点「编辑」可手动改进度和下一步；Enter 保存，Esc 取消（中文输入法选词时的回车不会误提交）。
- **长度与格式**：进度、下一步**各自**最多 200 字（按字符数计，超出部分静默截断）；连续空白和换行会折叠成单个空格，保证注入仍是单行。注意 200 字是每个字段各自的上限，不是整行上限——整行还包含日期、时间、模式等前缀和两项标签，两个字段都写满时整行理论最长 443 字。
- **刷新**：点按钮/编辑保存是立即的；后台 `set_status` 写入后，面板在页面可见时每 3 秒轮询一次，并在窗口获得焦点时刷新，最多约 3 秒反映到界面。
- **失败提示**：不弹窗；仅当面板读写请求本身失败时在状态条右侧显示「状态读取失败」或「保存失败」。

## 数据与作用域

- 数据位置：`%USERPROFILE%\.dsh\data\status-bar\<范围子目录>\YYYY-MM-DD.json`（设置了 `DSH_HOME` 则在其下）。路径示例：`C:\Users\<用户名>\.dsh\data\status-bar\ws-9fbff098c8857d40\2026-12-26.json`。
- 文件内容示例：

      {
        "date": "2026-12-26",
        "mode": "工作",
        "progress": "搭建插件骨架",
        "next_step": "验证注入"
      }

- **作用域**（在状态条上直接选：工作区 / 会话 / 全局；选择存本机 `data/status-bar/scope.json`，优先于 `cordis.patch.yml` 里的默认 `scope`；没选过时用配置里的 `scope`，都没有则默认 `workspace`）：
  - `workspace`（默认，界面显示「工作区」）：同一工作区的会话共享，不同工作区分开；子目录 `ws-<sha256(工作目录) 前 16 位>`；会话没有工作目录时退回按会话 `s-<sha256(会话 id) 前 16 位>`。
  - `session`（界面显示「会话」）：每个会话独立，子目录 `s-<sha256(会话 id) 前 16 位>`。
  - `global`（界面显示「全局」）：全部共享，无子目录。
  - 模式也随作用域独立保存；从 `global` 换到 `workspace` 或 `session` 时，之前在全局下存的状态不会带过来，重新填一次即可。
- **按天分文件**：模式、进度、下一步都写在当天文件里。今日进度和下一步不跨天保存，过了 0 点自动清零：跨天后自动读新一天的文件，不把昨天的内容当今天的；当天没设过时注入显示「今日尚未设置」、模式回默认「工作」。旧日期文件保留不删。因此「重启后记得上次选了什么」在同一天内成立；跨天（含跨零点重启）模式会回到「工作」。若希望模式跨天保持，需要把 mode 从按日文件里拆出来单独持久化。
- **容错**：数据目录/文件不存在、JSON 损坏、字段类型或取值非法，一律按空状态处理（模式回「工作」，进度/下一步为空），不报错、不弹提示。插件启动阶段不读数据，首次用到时才惰性创建/读取。

## 注入、工具与接口（给开发者）

- **注入**：监听 `agent/pre-step` waterfall（`prepend: true`），仅在 `decision.messages` 含 `source.kind === 'user'` 的步骤注入；后台通知、子代理消息不触发；`WeakMap<Agent.session, turn>` 按轮去重。注入消息为 `source: { kind: 'status-bar', form: 'snapshot', sections: [{ name: 'status-bar', text }] }`。上一轮保存的状态在本轮注入前读取，所以本轮 `set_status` 写入的内容会出现在下一条真人消息的注入行里。
- **工具**：`set_status(progress?, next_step?)`，仅会话内可用，至少传一项；返回 `已更新 YYYY-MM-DD\n进度：…\n下一步：…`。
- **面板接口**（由 DSH `/api` 通道鉴权，未鉴权的直接请求返回 401；依赖 `connection`、`sessions`、`sessionPersistence` 服务，无 Web/桌面连接层时不挂载）：
  - `GET /api/status-bar?sessionId=<id>` → 当日状态 JSON，附带当前作用域 `scope`（永远返回可用的默认值，不因数据缺失报错）。会话不在内存时回退用 `sessionPersistence.stat(id)` 读取会话头。
  - `POST /api/status-bar?sessionId=<id>`：要求 `content-type: application/json`，body 可带 `mode`（`工作` / `闲聊`）、`progress`、`next_step`、`scope`（`workspace` / `session` / `global`），未传字段不变；`scope` 会立即切换并保存到本机 `scope.json`，之后读写与注入都按新作用域。非 JSON → 415；解析失败/非对象/`mode`/`scope` 非法 → 400；找不到会话 → 404；写盘失败 → 500。
- **界面插槽**：注册到 `conversation.input.dock`，id `status-bar`，order `-10`（排在 todo/goal/queue 之前），`platform: web`；`inject` 依赖 `@deepseek-ai/dsh-client-ui-conversation`、`@deepseek-ai/dsh-client-ui-renderer`。
- **文件**：`lib/index.js`（宿主入口：注入、工具、接口注册）、`lib/api.js`（面板接口 handle：GET/POST、scope 切换）、`lib/store.js`（读写、清理、渲染、作用域目录与 scope 设置）、`lib/client.js`（状态条组件：模式切换、作用域下拉、编辑）、`cordis.patch.yml`（插入配置与默认 scope）、`test/`（单元测试）。

## 测试与验收

- 单元测试：`node --test test/*.test.js`（12 项全部通过：store 读写/清理/渲染/作用域目录、scope 设置读写与非法值回退、面板接口 GET/POST/scope 切换/非法参数）。
- 实机已验证（1.1.0 阶段）：安装与热装载、状态条渲染、`GET`/`POST` 接口、模式按钮切换（磁盘与界面同步）、`set_status` 工具、状态落盘、轮询刷新、清空状态、跨天/损坏数据的默认值行为（用假日期驱动 `lib/store.js`）、每轮隐藏注入（连续两轮真人消息恰好各注入一条，第二轮带上了上一轮 `set_status` 写入的进度与下一步）。
- 仅源码核对、未单独实机验证：1.2.0 新增的状态条内作用域下拉与 `scope.json` 持久化（已过单元测试，未在真实 Host 里点过）、历史会话 `sessionPersistence.stat` 回退、真正重启进程后的持久化、LAN/隧道/移动端访问下的鉴权。

## 已知边界

- 一轮（turn）只注入一次：同一轮内的中途追加消息不会重复注入，沿用该轮已注入的状态行。
- 自然语言更新进度依赖助手（模型）听到后调用 `set_status`；刚装好时模型不会主动写入，需要先主动说一遍（如「进度改成…，下一步…」）；插件本身没有独立的 `/进度` 聊天命令，也不解析自然语言。
- 默认「工作区」作用域下，同一工作目录的其他会话共享同一份状态（设计如此）；要各记各的就在状态条上切到「会话」。
- 当前在根路径部署（如 `http://127.0.0.1:52971/`）正常；若部署在子路径且 `document.baseURI` 不以 `/` 结尾，客户端相对 URL 解析需补 `/`。
- 注入行时间精确到分钟；`set_status` 写入后到面板可见有最多约 3 秒轮询延迟。

## 展示图（界面示意）

以下为 AI 生成的界面示意，并非实际运行截图；实际界面以安装后的效果为准。

![对话输入框上方的状态条示意](assets/screenshots/01-status-bar-in-chat.png)

![状态条特写示意](assets/screenshots/02-status-bar-closeup.png)
