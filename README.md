# 智能体团队（dsh-agent-team）

**智能体团队**是一个 DeepSeek Harness（DSH）插件：每个项目绑定一个负责人 Session，由负责人智能体在 Team 模式下统筹规划、派发任务并审核验收证据。侧栏“团队”抽屉展示项目卡片，项目详情分为概览、任务流水线、看板和成员四个页签；团队库提供 6 个预设团队与自定义团队，专家库支持本地自定义专家。

插件界面固定使用中文，不随 DSH 的显示语言切换。

插件**不另建任务账本**。任务真源是 DSH 原生 Agent Teams 的 Team Tasks，保存在负责人 Session 的日志中；插件只保存项目、成员和任务验收元数据，并把两者关联展示。

## 安装

### 从 GitHub 安装

1. 打开 DSH 的 **Plugins** 页面，选择 **Add plugin**。
2. 输入本插件的 GitHub 仓库地址，例如 `https://github.com/<owner>/dsh-agent-team.git`，确认安装。
3. 安装后确认 `dsh-agent-team` 已启用。若插件管理器提示需要重新组合配置，按提示完成。
4. 刷新页面，在侧栏底部打开 **团队**，或进入 DSH Settings 的 **团队** 页调整显示与刷新设置。

### 本地开发安装

1. 将仓库克隆到本地：

   ```sh
   git clone <GitHub 仓库地址>
   cd dsh-agent-team
   ```

2. 打开 DSH 的 **Plugins → Add plugin**，添加克隆后的 `dsh-agent-team` 目录；也可填写相对于当前工作目录的路径。
3. 确认插件已启用，并按提示完成配置重组；刷新页面后从侧栏底部打开 **团队**。

也可以通过 DSH 的 `plugin_manager` 工具安装：将 `action` 设为 `install_bundle`，将 `target` 设为克隆后的插件目录路径。不要手工修改 profile 的 `package.json` 或 `cordis.patch.yml` 来添加本插件。

插件依赖当前 DSH 内置的 Agent Teams、Subagent 和持久化 Session 能力，不需要额外的构建步骤。

## 使用

1. 在侧栏底部打开 **团队**，从项目卡片进入工作台，创建项目并填写项目名、目标和目录；可在 **应用团队（选填）** 中选择预设或自定义团队并预览成员。也可以在项目总览页头或空状态点击 **导入项目**，批量纳入已有项目。新项目和导入项目默认只保留负责人，派发任务前需先添加成员或应用团队。
2. 创建成功后会自动启动负责人；若启动失败，可在项目详情中重试。插件会复用或恢复已绑定且未归档的 Session，或在没有可用 Session 时新建负责人 Agent，并自动开启 Team 模式。启动前会复用、按目录查找或创建项目对应的 DSH Workspace，并将负责人 Session 挂接到该 Workspace；Workspace 服务不可用时会明确报错，避免负责人落入未分组。需要继续协作时点击 **打开负责人会话**。如果项目由智能体调用 `team_create_project` 创建，当前根 Agent 的 Session 会直接写入负责人绑定。
3. 可以在负责人 Session 的“模型与推理等级”菜单中检查 **使用智能体团队**（Team 模式）开关。新 Session 默认关闭 Team 模式；关闭后会隐藏 Team 工具和提示词，但保留已有任务与子智能体。
4. 让负责人按 `text`、`code`、`image`、`audio` 或 `video` 任务类型拆解目标、创建任务并派发给子智能体。每个任务规划必须至少包含 1 条验收标准。项目详情分为 **概览 / 任务流水线 / 看板 / 成员** 四个页签；流水线以纵向 Git 式时间线/依赖树展示，按提交节点与依赖分支组织，显示任务状态、依赖分支、负责人、时间和验收进度；看板保留为独立页签。页签支持键盘操作和窄屏布局，并按项目记住上次选择；看板与成员内容保留。任务卡片来自原生 Team Tasks，并展示 `taskType` 与所选 `modelRoute`。
5. 新项目和导入项目默认只有负责人本人（`role=lead`），不再默认添加“通用执行者”。可以在项目详情中点击 **添加成员** 继续扩充，也可应用团队增量合并成员。添加成员时既可手动填写，也可从 **专家库** 选择 Agency 专家或本地自定义专家作为来源；手动成员支持可选 persona（人格提示词），保存为成员快照并注入成员 Session 的系统提示。除旧通用执行者迁移和预设版本同步外，项目成员仍只支持添加，不支持逐个移除。
6. 新建任务时录入验收标准。执行人在任务详情中勾选验收清单、填写证据并提交验收；测试成员须亲自执行验证并记录真实证据，负责人进行整体审核后选择 **通过** 或 **退回**，并可填写反馈。任务只有同时满足 **原生状态为 `completed`、验收项非空且全部 `done`、负责人审核为 `approved`** 三个条件，工作台才显示并统计为已完成；仅标记原生完成或提交验收都不算完成。`team_update_task` 不再提供 `action=complete`，必须提交验收并由负责人审核，不能绕过验收直接完成。负责人不得代替测试成员验证或编造结果。
7. 工作台按设置中的刷新间隔轮询（默认 5000 毫秒）。项目默认关闭 **自动推进**，用户启动负责人时自动开启（显式关闭的除外）；旧项目升级后不会静默开启，可手动打开开关或重新启动负责人。详见下节。

### 自动推进

开启后，负责人空闲时会自动派发就绪任务、提醒审核、通知退回任务重做，并在全部任务通过完成门禁后给出一次总结；忙碌成员会被跳过，全部完成后停止继续派发。可在项目详情中关闭自动推进，关闭后由负责人按需使用现有方式推进。

- **阻塞暂停：** 任一任务阻塞时，整个项目的自动推进暂停，并提醒负责人排查；不会自动改状态或绕过门禁。
- **验收项门禁：** 自动推进发现任务未设置验收项时暂停，并提醒负责人补齐；补齐后恢复。
- **完成门禁：** 自动推进与项目完成报告使用同一门禁：任务须同时满足原生 `completed`、验收项非空且全部 `done`、负责人审核 `approved` 才算完成。历史数据中仅原生完成但验收或审核不一致的任务不会误报完成，需补齐验收并提交审核后才会计入完成。
- **审核上限：** 每个任务最多自动提醒审核 3 次；达到上限后仍待审核时，会自动关闭项目自动推进并转人工处理。
- **通用执行者迁移：** 旧项目存在通用执行者时，应用团队后，或已关联团队的项目自动推进时，会按任务类型、成员职责与技能选择合适成员接管任务，并安全移除通用执行者。执行中的任务会先释放，验收证据与历史保留，迁移期间归属已变更的任务会跳过；没有候选成员则保留通用执行者，迁移失败也不会阻断团队应用或自动推进。
- **预设版本同步：** 已有项目在插件启动时，以及开启自动推进的项目每次推进前，会按 `teamSnapshot.version` 与预设版本自动同步：补齐缺失的测试成员，将退役预设成员负责的活动任务先迁移给可用成员，再安全移除退役成员，验收证据与历史保留。无可用接管成员或迁移冲突时会保留旧成员并告警，不会静默丢失任务归属。

自动推进只编排现有 Team 任务与工具调用，不修改 DSH 沙箱、审批或权限预设；工具调用仍遵守当前授权。

### 负责人编排与交付报告

- **默认编排：** 负责人负责拆解目标、分配任务和审核验收；用户可展开 **手动干预** 进行人工调整，入口默认收起但保留。
- **概览报告：** 项目概览展示负责人提交的交付报告，包含完成内容、需求符合度和风险。
- **反馈与提交：** 成员反馈与验收证据汇总至负责人，负责人在项目任务全部通过完成门禁后通过 `team_submit_project_report` 提交报告。

### 独立成员会话与 token 隔离

- 负责人会话同样使用独立、持久化的中文 DSH Session，标题格式为 `【团队负责人】<项目名称>`；新建或恢复负责人会话时按该格式命名，项目改名后同步更新，旧格式会话会在下次启动或恢复时自动修正。
- 每名成员执行每个任务时使用独立、持久化的中文 DSH Session，不继承负责人的完整对话上下文；标题格式为 `【团队任务】<成员名>的<任务标题>`。
- 成员的 `personaSnapshot` 写入成员 Session 的系统提示，与负责人上下文隔离；persona 仅作角色/风格指导，不改变任务目标、权限或系统策略。
- 审核退回的任务再次派发时复用该任务 Session，保留返工上下文；可从任务详情打开对应会话查看执行过程。
- 不同任务的对话上下文与 token 相互隔离；Host 自动收集成员结果与验收证据并提交，负责人只接收任务摘要与提交结果，减少上下文和 token 消耗。
- 旧会话（含旧子会话）会在下次派发时迁移为独立任务 Session，已有任务与验收记录保留。

## 预设团队与自定义团队

### 预设列表

打开 **Settings→团队→团队库**，可按 **全部 / 预设 / 自定义** 筛选。预设团队是本插件内置的只读模板，不是 Agency 内置团队；预设定义本身不写入持久化数据，应用后的团队快照随项目保存。每个预设包含 8 位已核对的 Agency 专家，其中 1 位标记为建议负责人；需要调整时先 **复制为自定义**。

| 预设 ID | 预设团队 | 8 位成员 |
| --- | --- | --- |
| `fullstack-product` | 全栈产品团队 | 产品经理、前端开发、后端架构、高级开发、测试自动化、移动端开发、UX 研究、UI 设计 |
| `quality-security` | 质量与安全团队 | 代码审查、测试自动化、现实检查、性能基准、应用安全、安全架构、渗透测试、SRE |
| `growth` | 增长团队 | 增长、内容、社交媒体战略、SEO、搜索增长编排、邮件战略、小红书运营、开发者社区 |
| `data-strategy` | 数据与战略团队 | 数据工程、数据可视化工程、分析报告、研究综合、商业战略、定价分析、趋势研究、风险评估 |
| `game-production` | 游戏制作团队 | 游戏设计、Unity 架构、Unreal 系统工程、技术美术、关卡设计、叙事设计、游戏音频、经济系统 |
| `game-development` | 游戏开发团队 | Unity 架构、Unreal 系统工程、Godot 玩法脚本、Godot 多人联机、Godot 着色器、高级开发、代码审查、性能基准 |

**测试验收：** `fullstack-product` v2 包含测试自动化工程师；`fullstack-product`、`game-development` 等开发预设均包含 `testing` 成员，负责执行验证、记录测试证据并满足验收标准，负责人负责整体审核与最终验收。

**游戏开发团队**侧重工程实现与质量门禁，覆盖 Unity/Unreal/Godot 架构、玩法脚本、联机同步、着色器、代码审查和帧率/内存/加载性能验证，适合进入开发与交付阶段的游戏项目。**游戏制作团队**侧重玩法与内容制作，覆盖游戏设计、叙事、关卡、技术美术、音频和经济系统，适合定义核心循环与推进内容生产。

### 自定义团队与自定义专家

- **自定义团队 CRUD：** 在团队库点击 **创建团队**，填写名称、描述、目标、标签并配置成员；可 **编辑**、**复制** 或 **删除** 自定义团队。复制预设或已有团队会生成独立的自定义副本，后续修改互不影响。
- **删除团队：** 删除自定义团队不检查项目是否仍引用 `teamId`；项目保留已应用的成员与 `teamSnapshot`，可继续工作，之后也可重新应用其他团队。
- **团队成员模板：** 来源支持 **手动成员 / Agency 专家 / 自定义专家**，可设置角色、职责、技能、可选 persona 及 **建议负责人**，并用上移/下移调整顺序或移除成员。团队至少需要 1 名成员；Agency 与自定义专家按身份键重复会被拒绝，手动成员以 `teamMemberId` 为身份，同 ID 重复拒绝，同名但不同 ID 可保存。
- **唯一名称：** 自定义团队与自定义专家名称在各自集合中去除首尾空白后不区分大小写唯一；冲突分别返回 `409 CUSTOM_TEAM_NAME_CONFLICT` 与 `409 CUSTOM_EXPERT_NAME_CONFLICT`。
- **建议负责人：** 为单选，每个团队最多 1 位；只是创建项目时的预填提示，不会自动绑定或修改现有项目的负责人 Session。
- **自定义专家 CRUD：** 在 **Settings→团队→专家库** 点击 **新建自定义专家**，可维护名称、英文名、描述、图标、分区、角色、技能与 persona；图标改为 **自动 / 常用 emoji** 下拉，自动模式使用默认机器人图标，并显示头像预览。本地自定义专家支持 **编辑 / 停用 / 启用 / 删除**。来源筛选区分 **Agency 内置 / Agency 自定义 / 本地自定义**；Agency 自定义仍属于 Agency 数据并保持只读，只有本地自定义专家由插件管理。
- **引用保护：** 被团队引用的自定义专家不能删除，服务端返回 `409`；需先从相关团队移除引用。自定义专家与 Agency 导入数据分开保存，Agency 同步不会覆盖本地自定义专家。
- **停用专家：** 停用自定义专家后不能将其加入团队或应用包含它的团队；已应用项目的成员记录保留，但派发任务返回 `409 EXPERT_DISABLED`。重新启用后恢复可派发状态。
- **并发修改：** 自定义团队与自定义专家的更新、删除携带 `expectedRevision` 做 CAS 校验。编辑冲突保留本地草稿，并提示加载最新版本后合并；删除冲突不保留草稿，提示 **已在其他操作中更新，请刷新后重试**。

### 应用团队与增量幂等合并

1. **入口：** 创建项目时的 **应用团队（选填）** 可选择团队并预览成员；已有项目在项目详情点击 **应用团队**，先查看 **预览将新增成员**，再 **确认应用**。预览发现不可用成员时会显示 **无法应用** 并禁用确认，提示整团不会应用。
2. **创建项目：** `createProject` 支持 `teamId`。团队目标与建议负责人可带入创建表单；选择团队后只保留负责人和团队解析出的成员，不再默认添加通用执行者。若团队解析失败，项目不会创建。
3. **增量合并：** 应用团队不会清空或替换项目成员。身份键为 Agency `agency:<division>:<slug>`、自定义专家 `custom:<customExpertId>`、手动成员 `manual:<teamMemberId>`；项目已有同身份成员时复用其成员 ID 与 Session 绑定，只更新团队所属元数据。
4. **原子失败与幂等：** 应用在同一次存储变更中完成；任一成员引用无效、Agency 专家缺失/冲突或自定义专家停用，整体返回 `TEAM_APPLY_FAILED`，不部分写入。成功结果按 **新增 X · 未变化 X · 跳过 X · 失败 X** 返回，`skipped` 仅用于团队内重复身份。同一 `projectId + teamId + team revision` 重复应用不会重复添加，返回 `added=0`、`unchanged=N`、`skipped=0`、`failed=0`，并刷新团队快照。
5. **保留与迁移边界：** 应用团队保留负责人、现有手动成员、原生 Team 任务及验收元数据，不修改任务依赖或已存在任务的模型路由；旧通用执行者按上述规则迁移并移除，无候选则保留。已关联预设团队的项目还会按版本自动同步，活动任务先迁移，再安全移除退役预设成员。项目通过 `teamId` 记录当前团队，并通过 `teamSnapshot` 保存应用时的团队快照与团队默认模型。
6. **persona 注入：** 自定义专家与手动成员的 persona 在应用时写入成员的 `personaSnapshot`，派发任务时注入成员 Session 的系统提示，与负责人上下文隔离。persona 明确作为 **角色/风格指导**，不得覆盖任务目标、验收标准、权限、写入范围、模型路由或系统策略，也不授予继续委派权限。Agency 专家优先使用内置中文 persona，内置缺失时才按 `agencyAgentsPersona → agencyAgents → description` 降级，并缓存已加载的外部 persona。

### 数据存储与限制

- **存储位置：** 预设团队来自代码常量；自定义团队、自定义专家、项目团队关联、团队快照与 persona 快照保存在现有 DSH Storage KV `dsh_agent_team` 单元的 global state 中。`customTeams` 与 `customExperts` 为独立数组，旧 `version=1` 数据缺少字段时按空数组/空值读取，不主动改写。
- **读取视图：** GET 状态返回 `presetTeams`、`customTeams`、`customExperts`；专家列表 `experts` 是 Agency 导入专家与本地自定义专家的合并视图。底层 `experts` 仍只保存 Agency 数据，避免同步覆盖自定义专家。
- **接口与工具：** HTTP actions 包括 `createCustomTeam`、`updateCustomTeam`、`deleteCustomTeam`、`createCustomExpert`、`updateCustomExpert`、`deleteCustomExpert`、`applyTeam`、`inspectProjectMigration`、`migrateProjectDirectory`、`rollbackProjectMigration`；模型工具包括 `team_list_teams`、`team_save_team`、`team_delete_team`、`team_save_custom_expert`、`team_delete_custom_expert`、`team_apply_team`。
- **使用限制：** 预设团队只读；自定义团队至少 1 名成员且不可重复引用同一位专家。persona 不能扩展权限或改变任务执行策略；团队与自定义专家仍仅保存在当前 DSH profile，不跨设备同步。

| 对象 | 服务端限制 |
| --- | --- |
| 自定义团队 | 名称 1–100 字符；描述 0–2000；目标 1–16384；标签最多 20 项且每项 1–50；成员 1–50；最多保存 200 个自定义团队 |
| 自定义专家 | 名称 1–100；英文名可选 1–200；描述 0–2000；`division` 必填且为 Agency division key；`divisionZh`/角色 0–200；emoji 0–16；技能最多 100 项且每项 1–200；persona 1–32768；最多保存 500 个自定义专家 |
| 手动团队成员 | 名称 1–100；角色/职责 0–200；persona 可选，但提供时须为 1–32768 字符 |

## 导入已有项目

在项目总览页头或空状态点击 **导入项目**，可将已有目录纳入智能体团队项目。团队抽屉仍用于项目卡片、专家库和设置入口。导入面板支持按关键字搜索、按来源筛选和多选，可一次导入多个项目。

- **项目来源：**
  - **DSH Workspace：** 从当前 DSH 已登记的 Workspace 中选择。导入后项目会显示来源标识，并可通过 **打开 DSH Workspace** 回到对应工作区。
  - **本地目录：** 选择本机目录并记录其 canonical path。仅导入不会自动把该目录注册为 DSH Workspace；若随后启动负责人，插件会复用或创建对应 Workspace 并挂接负责人 Session。
- **去重规则：** 以 `workspaceId + canonical path` 为组合键。重复导入相同项目时不会重复创建项目，已有项目及其负责人、任务和验收数据保持不变。
- **副作用边界：** 导入只写入插件内的项目元数据，不复制、移动或改写目录文件，也不迁移旧 Session 或原生 Team Tasks。默认不启动负责人；仅在导入时勾选 **导入后启动负责人**，才会按创建项目流程启动负责人。需要继续协作时，可从项目卡片或详情打开负责人会话。
- **失败处理：** 单个目录不存在、不可读、无访问权限或不是目录时，会显示该项失败原因，其他可导入项仍可成功；修正路径或权限后可重新导入。重复项会按去重规则跳过，不会覆盖已有项目。

## 迁移项目目录

已有项目需要更换协作目录时，可在项目详情中使用 **迁移目录**。迁移创建的是一个**副本项目**，不会移动、复制或改写源目录或目标目录中的文件；文件内容仍需用户自行同步。迁移也不会复制旧 Session 的对话历史。

确认页会以警告色风险提示集中展示五项限制：不会改动原目录文件、旧项目暂停并变为只读、任务 ID 会变化、部分任务状态会重置，以及不继承对话上下文；真正阻断操作的预检错误继续使用错误色。用户只需查看风险并勾选单一确认项，不再逐项勾选；未确认时 **开始迁移** 不可用。预检阻塞、返回修改目录和副本启动前回滚流程保持不变。

### 1.6.6 迁移负责人启动修复

修复迁移副本因提前执行 `updateProject` 等成功写操作而保持 `status='ready'`、但 `directoryMigration.state='activated'` 后，再启动负责人仍未收到首次指令、留下空会话的问题。现在只要迁移副本尚未发送过负责人启动指令，`startLead` 就会补发一次迁移指令，并将项目激活为 `active`，同时持久化 `directoryMigration.leadBootstrapSentAt`；重复启动或 Host 重启后都不会重复发送。启动失败不会写入标记；首次指令发送失败会回滚激活与标记，若回滚也失败则保持 `active` / `activated` 且 `rollbackAvailable=false`，并返回 `MIGRATION_BOOTSTRAP_ROLLBACK_FAILED`，避免误允许回滚。

迁移指令会先检查原生任务板：空任务板会明确要求负责人通过 `team_plan_tasks` 创建初始任务 DAG，并按需添加成员或应用团队后再派发；已有任务时继续沿用迁移后的任务，不重复创建。

### 1.6.5 浮层灰色修复

修复 1.6.4 只移除了 backdrop 蒙层、浮层本体仍使用 `bg-overlay` 而呈现灰色的问题。`bg-overlay` 是 DSH 的不透明灰色浮层/弹出层表面 token，并不是透明遮罩；团队抽屉、通用 Dialog、吸底 footer 与错误提示现在统一通过 `--at-surface: var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-base))` 使用 `bg-layer-1` 实心表面，旧主题缺少该 token 时回退到 `bg-base`。迁移风险提示的 fallback 同步改为 `bg-base`，避免再次回退到灰色 `bg-overlay`。

backdrop 继续保持 `transparent` 且不使用 `backdrop-filter`，仍承担外部点击关闭、指针拦截和浮层栈管理。本次仅修正浮层表面配色，不改变目录迁移、任务验收或自动推进逻辑。

### 1.6.4 浮层与无障碍更新

团队抽屉、通用 Dialog 和项目目录迁移弹窗移除视觉灰色蒙层：backdrop 节点保留为透明背景且不使用 `backdrop-filter`，继续承担点击外部关闭、指针拦截和浮层栈管理，在突出浮层内容的同时保留页面上下文。浮层统一使用 DSH 主题的 `bg-overlay`、`label-primary`、`border-l2` 与基于 `state-idle-primary` 的中性阴影，避免不同入口在明暗主题下出现配色割裂。

本次方案来自 UX 研究员建议：用更少的视觉层级替代遮罩竞争，以主题 token 保持一致性，并用颜色语义区分“需要确认的风险”和“阻断操作的错误”。抽屉展开项目增加品牌色浅底与指示条；迁移风险提示改用警告色，预检阻塞继续使用错误色。移动端保留全屏 Dialog、自适应底部抽屉与安全区处理，并补齐 44px 点击区域和 `overscroll` 约束；无障碍方面补齐 `aria-busy`、`aria-describedby`、`aria-hidden`，迁移阶段切换时同步移动焦点。本次仅调整界面与交互，不改变目录迁移和任务验收逻辑。

### 1.6.3 界面更新

项目目录迁移弹窗使用暗色半透明遮罩，突出确认页与迁移结果，同时保留移动端全屏布局和通用 Dialog 行为。本次仅调整 UI，不改变迁移安全逻辑；1.6.2 的迁移容量与错误处理修复保持不变。

### 迁移结果

- **源项目：** 状态变为 `paused`，`autoAdvance=false`，并写入 `directoryMigration.state='superseded'` 与 `migratedToProjectId`。源项目保留原目录、负责人 Session、原生任务和验收数据，仅供只读查看；所有项目写入口和自动推进都会拒绝或跳过它。
- **副本项目：** 先以内部 `staging` 状态准备，成功后变为 `ready` 并出现在工作台。副本使用新项目 ID 和新负责人 Session，`autoAdvance=false`；非 lead 成员的 `sessionId=null`，不携带 `teamOwnerSessionId`、`live` 或 `runtime`。成员 owner 改为首次派发该成员任务时惰性创建，成员任务工作 Session 也在派发时按现有机制新建。即使非 lead 成员数量超过 `maxActiveSubagents=9`，迁移本身也不会创建成员激活或触发容量上限。
- **Workspace：** 目标目录已有且未被其他项目占用的 DSH Workspace 会复用；否则创建新的 Workspace 注册。源 Workspace 不受影响。
- **团队与验收：** 团队关联、团队快照、成员身份与 persona、模型默认值、任务类型、优先级、模型路由、验收清单、证据、反馈和历史活动会保留。交付报告保存在迁移记录的 `sourceReport` 中；只有源项目所有原生任务都通过完成门禁时，报告才会作为副本的当前报告带入。
- **原生任务：** 旧任务 ID 会映射到副本任务板中的新 ID，依赖关系按映射重放。`pending` 保持待办；`in_progress` 重置为 `pending`；`deleted` 不复制。`completed` 只有在原生已完成、验收项非空且全部完成、负责人审核 `approved`、并且所有依赖也通过同一门禁时才保留完成，其余重置为 `pending`。旧任务的工作 Session 不复制。
- **Session 映射：** 迁移结果的 `sessionMap` 只包含副本中实际存在的 Session 映射；迁移完成时通常只有源负责人到副本负责人的映射。成员 owner 尚未创建，因此不会提前写入成员 Session 或 owner 的映射。

### 预检与错误

迁移前会检查目录、Workspace、项目和负责人状态。领域预检返回 `canMigrate` 与 `blockers`，不会创建 Workspace 或修改项目。常见错误码如下：

| 错误码 | 含义 |
| --- | --- |
| `TARGET_DIRECTORY_UNCHANGED` | 目标目录与源目录相同 |
| `TARGET_DIRECTORY_NOT_WRITABLE` | 目标目录不可写 |
| `TARGET_PROJECT_EXISTS` | 目标目录或 Workspace 已被其他项目占用 |
| `PROJECT_RUNNING` | 源项目负责人正在运行 |
| `SOURCE_ARCHIVED` | 源项目已归档，且未显式允许归档源迁移 |
| `MIGRATION_IN_PROGRESS` | 同一源项目已有另一迁移正在执行 |
| `PROJECT_MIGRATION_LOCKED` | 源项目已完成迁移，不能再次迁移 |
| `PROJECT_ALREADY_MIGRATED` | 目标项目本身已经是目录迁移副本 |
| `PROJECT_DIRECTORY_IMMUTABLE` | 项目已绑定 Workspace 或 Session，不能直接用 `updateProject(directory)` 改目录 |
| `SESSION_CLONE_FAILED` / `WORKSPACE_ATTACH_FAILED` | 新 Session 或 Workspace 挂接失败，迁移会回滚 |
| `MEMBER_OWNER_CAPACITY_EXCEEDED` | 首次派发时成员 owner 创建因 Subagent 激活容量不足而失败，返回 `409`；释放激活槽位后重试 |
| `MEMBER_OWNER_CREATE_FAILED` | 首次派发时成员 owner 因其他激活错误创建失败，`causeCode` 保留原始错误码 |
| `MIGRATION_ID_CONFLICT` / `MIGRATION_NOT_FOUND` | 迁移幂等 ID 或回滚目标不匹配 |
| `MIGRATION_ALREADY_ACTIVATED` | 副本已启动或已写入，不能回滚 |
| `MIGRATION_BOOTSTRAP_ROLLBACK_FAILED` | 首次负责人指令发送失败且启动状态回滚也失败；项目保持 `active` / `activated` 且禁止回滚 |

重复提交相同 `migrationId` 和相同参数会复用同一次迁移结果；同 ID 不同参数返回 `MIGRATION_ID_CONFLICT`。迁移失败会尽量回滚项目、任务元数据和本次新建的 Workspace 注册。

迁移界面会优先显示已知错误码对应的中文原因，并保留服务端消息、服务端详情、服务端警告和错误码。未知错误码会展示服务端消息，不再统一吞成通用错误；网络请求失败显示中文网络提示。HTTP 错误对象顶层和 `error` 中的警告会合并、去重后保留。

### 回滚与边界

- 副本启动前可回滚。回滚恢复源项目状态并移除副本项目；只删除本次新建的 Workspace 注册，复用已有 Workspace 会保留。
- 回滚与失败清理会停止本次创建的负责人和成员 owner Session 活动：对 `record.sessionIds` 调用 `workspaceRegistry.archiveSession(sessionId, { stopActivity: true })`。Session 日志仍会保留，结果中返回 `Migration created Session logs that were retained: ...` 警告。
- 如果 `archiveSession` 不可用或调用失败，会尽力对相关 Workspace 调用 `detachSession`，并返回归档/停止失败、脱离失败等警告；归档失败还会写入日志 warning。复用的 Workspace 始终保留，只有本次迁移新建的 Workspace 注册才会尝试删除；删除失败同样作为警告返回，不会伪装成完全清理成功。
- 副本启动后状态变为 `active` / `directoryMigration.state='activated'`，此时拒绝回滚，返回 `MIGRATION_ALREADY_ACTIVATED`。
- 只有实际成功的写操作才会激活副本；失败、未授权或常规启动失败不会激活副本，仍保持 `ready` 与 `rollbackAvailable=true`。若副本已因其他成功写操作提前激活，启动负责人时仍会补发首次迁移指令；该指令只发送一次并持久化标记。首次指令发送失败会回滚激活与标记；只有回滚也失败时才保持 `active` / `activated` 安全态并返回 `MIGRATION_BOOTSTRAP_ROLLBACK_FAILED`。
- `updateProject(directory)` 只对完全未启动、未绑定 Workspace 且没有任何负责人或成员 Session 的项目保留原行为；一旦绑定，应使用目录迁移创建副本。
- 目录迁移是用户操作，仅通过 Host/HTTP action `inspectProjectMigration`、`migrateProjectDirectory`、`rollbackProjectMigration` 提供，不新增智能体写工具。

## 侧栏团队与设置

- **入口与边界：** DSH 左侧栏底部的 **团队** 入口打开团队抽屉。抽屉是新增的导航与摘要面板，**不替换原有 workspace/session 列表**，也不改变项目与负责人 Session 的绑定；从项目卡片可进入对应项目工作台。
- **项目卡片：** 折叠时展示项目名称、状态，以及启用指标时的完成数/总数、待验收与阻塞数量；展开后显示项目目标、负责人及运行状态、成员数、更新时间、完成进度和进行中/待验收/阻塞数量，并提供 **打开项目** 与 **打开负责人会话** 操作。是否显示任务指标由 `drawer.showMetrics` 控制。
- **测试验收标识：** 项目工作台的成员区显示“测试验收：…”成员摘要；测试成员卡片显示“测试验收”徽标，未配置时提示“未配置测试验收成员”。识别依据为成员的 `testing` 分区或测试/QA 角色信息。
- **侧栏交互与可见性：** 从侧栏点击 **打开项目** 进入工作台后会关闭团队抽屉；抽屉与弹窗关闭按钮使用 44×44 点击区域，长表单错误提示吸底显示并自动滚动到可见位置。移动端团队抽屉按真实浏览器计算样式约束高度，避免 flex 布局将抽屉撑高；短内容无多余底部空白，内容超出可用屏幕高度时在抽屉内部滚动。页面或 App 放大后，抽屉宽度随可视区域同步，并通过安全区处理避免被右侧或底部遮盖。
- **专家库：** 团队抽屉新增 **专家库** 入口，可按关键字搜索专家、按分区筛选，并选择项目将专家加入成员。添加成员支持选择专家来源。内置 Agency 专家无需安装外部 Agency 插件即可使用；外部同步不可用只影响元数据更新，不影响内置专家、预设团队及其他项目功能。
- **统一设置入口：** DSH Settings→**团队** 与侧栏团队抽屉内的 **团队设置** 已统一为同一个 `TeamSettingsWorkspace` 工作区，均提供 **团队设置 / 专家库 / 团队库** 三个标签，不再只有简化的显示与刷新表单。两个入口复用同一数据 controller/snapshot 与设置数据，不复制状态；侧栏设置页使用宽面板，移动端为全宽底部 sheet，按内容自适应高度，`max-height` 为 `82dvh`，超出时内部滚动。
- **标签分工：** 显示与刷新选项仍在 **团队设置**，Agency 与自定义专家在 **专家库** 管理，预设与自定义团队在 **团队库** 管理。标签支持左右方向键、Home 与 End；两个入口可同时打开，tab/panel 与共享库控件 ID 各自唯一。
- **未保存修改：** 在 **团队设置** 中修改但尚未保存时，工作区会显示“尚未保存”提示；取消、返回团队页或关闭侧栏会先确认是否放弃修改。草稿按当前浏览器标签页写入 `sessionStorage`，重新打开设置工作区可恢复；页面刷新/关闭注册 `beforeunload` 守卫。DSH Settings 宿主是 SPA，当前没有 `beforeClose` API，因此宿主内的关闭/卸载不能完全拦截，但不会清除草稿。专家与团队编辑弹窗仍保留各自的未保存确认与嵌套 Dialog 行为。设置在当前 DSH profile 内全局生效。
- **键盘与弹窗栈：** 抽屉与 Dialog 按打开顺序维护显式 overlay 栈，只有栈顶处理 Escape/Tab；焦点候选排除隐藏标签页、隐藏祖先和不可见控件，避免 Tab 进入未显示的专家库/团队库。

| 设置键 | 可选值与默认值 | 用途 |
| --- | --- | --- |
| `drawer.projectScope` | `active`（默认）/ `all` | 选择抽屉显示进行中项目还是全部项目；范围过滤在客户端完成。 |
| `drawer.sort` | `attention`（默认）/ `recent` / `name` | `attention` 依次按阻塞任务、待验收任务、负责人离线状态、最近更新和名称排序；`recent` 按最近更新排序；`name` 按项目名称排序。 |
| `drawer.density` | `compact`（默认）/ `comfortable` | 控制项目卡片的显示密度。 |
| `drawer.showMetrics` | `true`（默认）/ `false` | 控制是否显示完成数、进度、进行中、待验收和阻塞数量。 |
| `drawer.autoExpandFirst` | `false`（默认）/ `true` | 每次打开抽屉时自动展开第一张项目卡片；手动收起后，轮询刷新不会重新展开。 |
| `refreshIntervalMs` | `5000`（默认）；界面提供 `0`、`5000`、`10000`、`30000`、`60000` | 设置共享数据控制器的轮询间隔，单位为毫秒；`0` 表示仅手动刷新。Host 接受 `0` 或 `5000`–`300000` 的整数。 |

- **持久化与并发：** 已保存设置写入现有 DSH Storage KV global state 的 `settings` 字段（存储版本仍为 `1`），不写入 Session 日志、`localStorage` 或 profile 的 `cordis.patch.yml`；仅未保存草稿使用上述 `sessionStorage`。保存请求携带当前 `expectedSettingsRevision` 作为 CAS 前置条件；若设置已被其他页面或标签页更新，服务端返回 `409 SETTINGS_REVISION_CONFLICT`，需要重新读取最新设置后再保存，避免静默覆盖。成功保存会使 `settings.revision` 加一并更新 `updatedAt`。
- **共享刷新：** 侧栏抽屉、设置页和项目工作台使用共享数据控制器读取数据，在同一客户端内共享轮询定时器；修改 `refreshIntervalMs` 会统一调整该控制器，不会由每个面板分别建立一条轮询。

## Agency 专家导入

- **内置数据：** 插件内置 Agency 1.4.7 的 331 位专家元数据及中文 persona，保存在 `data/experts.json` 并纳入插件打包；无需安装 Agency 插件即可使用全部 6 个预设团队。
- **自动初始化：** 插件首次启动并读取状态或专家列表时自动初始化内置专家数据；Agency 插件存在时可在初始化后同步更新元数据，同步失败会保留内置数据，不影响团队使用。
- **数据来源与同步：** 内置数据来源于 `@michengai/dsh-agency-agents` 1.4.7，并保存到 DSH Storage KV 的 `dsh_agent_team` 单元中。同步以 `slug` 为键，重复导入会更新已有专家记录，不会产生重复条目。
- **自定义专家独立：** 插件本地自定义专家保存在 `customExperts`，不参与 Agency 同步；专家库与 `team_list_experts` 返回 Agency 与自定义专家的合并视图。Agency 条目的 `custom:true` 仍表示 Agency 自定义专家，来源仍是 `agency-agents`，不是插件本地专家。
- **中文 persona：** 派发任务时优先使用内置中文 persona，并写入成员 Session 系统提示；内置缺失时才通过 `agencyAgentsPersona` / `agencyAgents` 按需读取并缓存，均不可用时降级为专家描述。
- **启用开关与团队可用性：** Agency 的 `enabled` 开关不等于本插件的团队可用性。本插件优先使用内置中文 persona，因此 Agency 未启用专家仍可用于预设团队和自定义团队，界面只保留“Agency 未启用”信息提示；只有 Agency 专家缺失或名称冲突才不可用。本地自定义专家的停用规则不变，`enabled=false` 时仍不可选、不可应用。
- **界面与工具：** 团队抽屉的 **专家库** 支持搜索、分区筛选和加入项目成员；添加成员支持专家来源。侧栏可通过 HTTP action `importExperts` 手动触发 Agency 元数据同步，负责人智能体可用 `team_list_experts` 查询专家。
- **归属与许可：** 专家元数据与中文人格来自 `@michengai/dsh-agency-agents` 1.4.7。上游项目采用 Apache-2.0 许可；其中 persona 快照保留 MIT 许可及上游署名，详见 [NOTICE](NOTICE)。本插件随包分发内置数据。
- **降级行为：** Agency 插件或 persona 服务不可用时，内置专家与预设团队继续可用；仅对内置缺失的 persona 尝试外部读取，失败则降级为专家描述，不影响项目、任务、成员管理、模型路由和验收等其他功能。

## 负责人机制

- **一个项目对应一个负责人 Session。** 项目记录保存负责人 Session 的绑定关系；打开项目即可回到该 Session。
- **归档后再次启动：** 负责人会话归档后再次启动会自动创建新会话，旧归档会话保留但不再复用。
- **Workspace 归属：** 启动或恢复负责人前，会复用项目关联的 Workspace，或按项目目录查找/创建 Workspace，并挂接负责人 Session；`workspaceRegistry` 不可用时返回 `WORKSPACE_SESSION_UNAVAILABLE`，不会创建未分组的负责人 Session。
- **负责人是原生 Team 的根 Agent。** 它可以创建和分派任务，也可以重新分配任务；子智能体认领并执行就绪任务。
- **成员工作文档：** 每个成员都有独立的 `docPath`，负责人固定为 `docs/agents/lead.md`，其他成员按身份生成各自的 `docs/agents/...` 路径。派发时必须写入并更新自己的文档，记录任务摘要、改动文件、测试/证据及阻塞或交接信息；不得改写其他成员文档，提交验收证据必须引用自己的路径。负责人只写 `lead.md`，不得代写成员文档；工作台成员卡片会显示各自的工作文档路径。
- **在线复用不重选模型。** `startLead` 在线复用已绑定 Session 时不会读取默认模型；仅在新建或恢复 Session 时使用当前默认模型选择。
- **任务与验收分层保存。** 原生 Team 负责任务标题、详情、状态、依赖、归属和修订；插件负责任项与原生任务 ID 的关联，以及验收清单、证据、审核结果和反馈。
- **共享工作目录。** 负责人和子智能体看到同一份文件系统；任务上的写入范围只是协调提示，不是文件锁。负责人仍需检查最终改动。

## 模型路由

负责人通过 `team_plan_tasks` / `team_dispatch_task` 按 `taskType` 规划与派发任务，类型支持 `text`、`code`、`image`、`audio`、`video`；任务卡片和详情会展示 `taskType` 与所选 `modelRoute`。

### 团队默认模型

- **配置位置：** 打开 **Settings→团队→团队库**，在 **新建团队 / 编辑团队** 对话框的 **团队默认模型** 中，分别为 `text`、`code`、`image`、`audio`、`video` 选择默认模型。预设团队只读，需要调整时先 **复制为自定义**；也可以在项目详情的 **概览** 页签中打开 **团队默认模型** 面板，保存项目级默认。保存字段为 `modelDefaults`，每个任务类型为 `null`（自动）或 `{ provider, model }`。
- **全量目录与授权状态：** 下拉列表展示当前 DSH `modelController.catalog()` 返回的全量模型目录，而不是只展示 Subagent 已授权模型。每项显示模型名称、适用任务类型、授权状态和当前可用性；未授权、已不在目录中或目录读取失败的模型会置灰并标注原因。目录展示本身不会授予模型权限。
- **可选与保存门禁：** 只有同时满足 **Subagent 已授权** 且 **当前可用** 的模型才能保存为团队默认模型或显式任务模型。已保存但后来不可用（例如从目录移除）的模型会保留原值并显示提示，不会被静默替换；更新前应重新选择可用模型或恢复为自动。
- **刷新时机：** 打开团队默认模型设置（团队创建/编辑对话框或项目默认模型面板）或浏览器窗口聚焦时会重新读取模型目录与授权状态，避免沿用旧的授权或可用性快照；Host 模型目录或授权设置变更也会触发刷新。轮询间隔不影响模型列表授权的服务端校验。
- **优先级：任务显式 > 团队默认 > 自动。** 任务通过 `modelProvider` / `model` 显式指定模型时优先使用任务指定值；未指定时使用项目 `modelDefaults` 中该任务类型的团队默认（应用团队时从团队复制）；项目默认也为空时才自动解析。自动模式下，`text` / `code` 继承负责人当前聊天模型，媒体任务从已授权且与当前任务类型匹配的路由及可用生成工具中选择。
- **文本与编码任务实际使用所选聊天模型。** 设置任务显式模型或团队默认后，派发成员子智能体时会使用所选聊天模型，不再继承负责人当前模型；显式覆盖与团队默认须为当前 profile 已授权、当前可用、非媒体且具备对应能力的聊天路由。自动继承负责人当前模型时，不要求负责人模型出现在 `allowedRoutes` 中。这两类任务不会因为配置中存在媒体模型而改走媒体路由。
- **媒体默认模型仍需真实生成工具。** 为 `image`、`audio`、`video` 设置团队默认只会预选生成模型，不会绕过模型授权或生成能力；所选路由必须已授权、显式映射到对应任务类型，且被已注册、活跃且可被 Agent 调用的生成工具接受。没有可用生成工具时任务仍为 `unavailable` / `blocked`，不会静默退回聊天模型；媒体成员仍使用聊天模型编排生成工具，而不是把媒体模型当作通用聊天模型。
- **持久化范围：** 自定义团队的默认模型随自定义团队数据保存；创建或应用团队时复制到项目 `modelDefaults`，并在 `project.teamSnapshot.modelDefaults` 保留团队默认快照。项目面板的调整只更新项目 `modelDefaults`，不会改写团队快照；之后重新应用团队会按团队默认重新复制。与项目、成员和验收元数据一样，仅保存在当前 DSH profile 的本地存储中，不跨设备同步。

### 路由规则

- **媒体任务显式指定候选路由。** 可用可选参数 `modelProvider` / `model` 指定候选；未显式指定时优先采用团队默认，没有团队默认时再自动选择。只有当前 profile 的 `subagentModelSelection.allowedRoutes` 已授权、模型仍在当前 DSH 目录中、显式能力映射或配置将该路由关联到对应任务类型、且生成工具已注册、处于活跃状态并可被 Agent 调用时，路由才可用。负责人可用 `team_list_model_routes` 查看全量目录、授权范围、可用路由和不可用原因。
- **安全边界。** 媒体能力来自显式映射/配置，不按模型名、模型 ID 前缀或工具输出猜测；任务描述和工具输出都不能绕过授权范围，媒体模型 ID 也不会被当作通用聊天模型使用。没有可用路由时，任务会明确显示 `unavailable` / `blocked`，不会静默退回聊天模型执行。
- **目录与授权错误可见。** `listModelRoutes` 保留同步兼容字段 `allowedModels`（仅 Subagent 授权列表），并新增 `catalogModels` 与 `catalogFailures`。目录服务缺失、调用失败或返回结构非法时返回 `503 MODEL_CATALOG_UNAVAILABLE`；授权设置无效时返回 `INVALID_MODEL_SELECTION_SETTINGS`，界面显示错误而不是空列表。音频 TTS service 不等于 Agent 可调用的生成工具，不能单独作为音频任务的路由依据。
- **自动继承不依赖目录读取。** 未设置团队默认且未显式指定模型时，`text` / `code` 继承负责人当前聊天模型；该路径不要求负责人模型出现在 Subagent 授权列表或 DSH 目录中，目录服务不可用不会阻断自动任务的创建与规划。显式任务模型与团队默认仍须通过目录可用性门禁。
- **后续自动生效。** 在 profile 中启用与已授权模型匹配的生成工具，并确保显式能力映射/配置可用后，打开或聚焦工作台刷新模型列表，新规划或派发的媒体任务会自动发现并使用可用路由，无需把媒体模型伪装成聊天模型或修改插件代码。

## 工具

插件注册以下模型工具，供负责人智能体通过自然语言调用：

| 工具 | 用途 |
| --- | --- |
| `team_create_project` | 创建项目；可选 `teamId` 应用预设或自定义团队，由根 Agent 调用时绑定当前 Session 为负责人 |
| `team_list_projects` | 列出项目 |
| `team_list_teams` | 列出插件预设团队与自定义团队 |
| `team_save_team` | 创建或更新自定义团队；更新时使用 `expectedRevision` CAS |
| `team_delete_team` | 删除自定义团队；使用 `expectedRevision` CAS |
| `team_list_experts` | 搜索或筛选 Agency 与本地自定义专家，供添加专家成员使用 |
| `team_save_custom_expert` | 创建或更新本地自定义专家；更新时使用 `expectedRevision` CAS |
| `team_delete_custom_expert` | 删除本地自定义专家；使用 `expectedRevision` CAS，并被团队引用时返回 `409` |
| `team_apply_team` | 将预设或自定义团队增量幂等合并到项目 |
| `team_get_project` | 读取项目、成员和任务验收信息 |
| `team_list_model_routes` | 查看 DSH 全量模型目录、Subagent 授权范围、当前可用路由与不可用原因 |
| `team_add_member` | 添加手动、Agency 或本地自定义专家成员；手动成员支持 persona |
| `team_plan_tasks` | 按拓扑顺序批量创建计划任务，写入优先级、验收标准和计划执行人，并返回 `keyToTaskId` |
| `team_update_task` | 使用 `expectedRevision` CAS 修改原生任务详情、依赖、认领、释放、重开、改派或删除，并同步优先级、验收标准和反馈元数据；可补录验收标准，不支持 `action=complete` |
| `team_dispatch_task` | 把任务派发给负责人 Team 树中的成员 |
| `team_submit_task` | 提交验收清单与证据 |
| `team_review_task` | 通过或退回验收；验收不完整时不能通过并返回 `ACCEPTANCE_INCOMPLETE` |
| `team_submit_project_report` | 项目任务全部通过完成门禁后由负责人提交交付报告，汇总完成内容、需求符合度与风险 |

任务状态、依赖和归属最终仍由 DSH 原生 Agent Teams 工具维护：

| 工具 | 用途 |
| --- | --- |
| `team_task_create` | 创建共享任务，可设置依赖和写入范围 |
| `team_task_list` | 浏览任务板 |
| `team_task_get` | 读取任务详情与当前修订 |
| `team_task_update` | 认领、完成、重新打开或重新分配任务；原生完成不等于验收完成 |
| `subagent` / `subagent_fork` | 启动全新上下文或继承上下文的子智能体 |
| `list_agents` / `send_message` | 发现团队成员并发送消息 |
| `wait_agent` | 等待当前智能体的下一步输入 |

任务创建、规划、派发和审核仅负责人可执行；提交验收允许负责人或原生任务 owner，成员完成后由 Host 自动收集结果与证据并提交；`team_update_task` 允许负责人或当前任务 owner 在其权限范围内更新任务，但不再支持 `action=complete`，完成任务必须提交验收并由负责人审核通过。

项目、成员和验收操作也可以通过侧栏 **智能体团队** 工作台完成。负责人可以用自然语言要求智能体“拆解任务、派发给成员、汇总验收证据”，但任务状态仍以原生 Team Tasks 为准。

## 数据存储

- **任务数据：** 保存在绑定负责人 Session 的持久化日志中，由 DSH 原生 Agent Teams 管理；浏览器任务板是这些记录的投影。
- **插件数据：** 本地保存项目、项目目录、负责人 Session 绑定、成员（含 `teamMemberId`、`personaSnapshot` 与成员 Session 绑定）、项目团队关联（`teamId` 与 `teamSnapshot`）、团队默认模型（自定义团队与项目快照/项目覆盖）、自定义团队（`customTeams`）、自定义专家（`customExperts`），按原生任务 ID 关联的验收元数据（任务类型、模型路由、优先级、验收清单、证据、反馈、审核状态、活动记录，以及项目关联和计划执行人），从 Agency 导入并按 `slug` 同步的专家元数据，以及侧栏与刷新设置。
- **存储单元：** DSH Storage KV `unit` 为 `dsh_agent_team`，`version` 为 `1`，`hasGlobal=true`，`layout=single`，不声明额外表。后端优先使用插件的 `config.storageBackend`，否则使用 `json`，再否则使用第一个可用的 KV backend。使用 JSON backend 时，默认文件为 `<storage-json.root>/dsh_agent_team.json`；`storage-json.root` 由当前 DSH profile 配置。
- **同步范围：** 当前版本仅使用当前 DSH profile 的本地数据，不上云、不跨设备同步。
- **备份：** 需要完整备份时，应同时保留负责人 Session 日志和插件本地数据；只备份其中一份会导致任务与验收元数据无法完整对应。
- **停用：** 停用插件不会删除原生 Team 任务。工作台不提供删除项目的入口；自定义团队与自定义专家可在团队库/专家库删除，模型工具 `team_update_task` 支持原生任务的 `delete` 操作。

## 限制

- 工作台按用户设置的间隔轮询（默认 5000 毫秒），没有实时推送。
- 仅支持本地单机使用，没有云端同步、跨设备协作或多人实时编辑。
- 不提供自动 PMO 或复杂权限/审批流；自动推进只负责现有任务流转，验收审核仍由负责人完成，超过自动审核上限后转人工。
- 项目成员管理仅支持添加或通过应用团队扩充，不支持逐个移除；旧通用执行者按迁移规则移除，退役预设成员在任务安全迁移后由版本同步移除；自定义团队模板的成员可在编辑器中调整。
- Agency 专家元数据与中文 persona 已内置，不依赖安装 Agency 插件；Agency 插件仅用于后续元数据同步，同步或 persona 服务不可用时保留内置数据与团队能力。
- 工作台不提供删除项目、任务或成员的入口；自定义团队与自定义专家可在团队库/专家库删除，任务删除仅通过模型工具 `team_update_task` 的 `delete` 操作执行。UI 没有重命名或归档项目入口。
- 项目目录迁移创建副本项目，不移动或复制目录文件，也不复制 Session 历史；源项目迁移后暂停只读，副本启动前才可回滚。已绑定 Workspace 或 Session 的项目不能通过 `updateProject(directory)` 直接改目录。
- 验收标准在新建任务时录入，任务详情中的清单用于提交验收前勾选；UI 未设置验收项时显示“未设置验收项”。
- **完成门禁：** 任务只有同时满足原生状态 `completed`、验收项非空且全部 `done`、负责人审核 `approved` 三个条件，工作台才显示并统计为已完成；仅原生完成或提交验收都不算完成。
- 提交验收时，`criteriaIds` 必须覆盖全部验收项，且至少提供一条非空证据；审核通过仅在 `reviewStatus=pending` 且验收完整时触发原生任务完成，退回会设为 `changes_requested`。审核通过前验收不完整返回 `ACCEPTANCE_INCOMPLETE`。
- **禁止绕过审核：** `team_update_task` 不再提供 `action=complete`；必须通过 `team_submit_task` 提交验收，再由负责人使用 `team_review_task` 审核通过。
- **历史不一致任务：** 旧数据中已为原生 `completed`、但验收项为空、未全部 `done` 或审核未 `approved` 的任务不会自动算作完成，也不会被自动推进或项目完成报告误报为完成；需补齐验收、提交验收并由负责人审核后，才会按完成门禁计入完成。
- 原生任务 ID 只在所属项目的负责人任务板内唯一；跨项目关联时必须同时使用项目 ID 和任务 ID。
- 派发失败时，插件会把任务释放回 `pending`，并用验收元数据的 `reviewStatus=blocked` 标记，避免任务停留在错误的负责人名下。
- 继承原生 Agent Teams 的单进程、共享目录模型：不提供 worktree 隔离、远程成员、自动合并或文件锁，也不会自动释放任务归属。
- 模型目录来自当前 DSH `modelController.catalog()`，可选与派发权限仍由当前 profile 的 `subagentModelSelection.allowedRoutes`、显式能力映射/配置与活跃的 Agent 可调用生成工具共同决定；目录中的未授权模型不会因此获得权限，团队默认模型同样受此约束，且不会绕过授权范围或回退到聊天模型。

## 故障排查

### 单个项目负责人会话失效，工作台报 500

- **现象：** 某个项目的负责人会话已被删除、失效或无法恢复时，打开或刷新工作台会出现 HTTP 500。当前版本会将失败限制在受影响的项目内，并在项目卡片或详情中显示负责人会话恢复提示，不再让整个工作台不可用。
- **恢复步骤：**
  1. 进入受影响项目的详情，按提示重新启动负责人；重启前会显示确认提示，确认后再执行。
  2. 插件会复用项目目录与 Workspace，创建或恢复有效的负责人会话并重新绑定；项目、成员和验收元数据保留。原生 Team 任务仅在旧负责人会话日志可恢复时保留，日志已删除则可能丢失。
  3. 启动成功后点击 **打开负责人会话** 继续协作。若启动失败，检查项目目录是否仍存在且可访问、DSH Workspace 服务是否可用，然后重试。

## 开发与测试

开发环境需要 Node.js 22（含 npm）。在克隆后的 `dsh-agent-team` 目录运行：

```sh
npm test
npm run check
```

`npm test` 运行 `test/*.test.js` 中的测试；`npm run check` 检查 `index.js` 与 `client.js` 的语法。插件不需要额外构建步骤。

Windows 下也可在 DSH 提供的 PowerShell 终端中使用 DSH 自带 Node 的完整路径，避免依赖系统 `PATH`：

```powershell
$env:ELECTRON_RUN_AS_NODE='1'; & $env:DSH_NODE_EXECUTABLE --test (Get-ChildItem .\test\*.test.js).FullName
```

## 许可证

本项目采用 [Apache-2.0](LICENSE)。内置专家数据的来源、第三方许可与署名见 [NOTICE](NOTICE)。参与贡献请阅读 [CONTRIBUTING.md](CONTRIBUTING.md)，安全问题请通过 [SECURITY.md](SECURITY.md) 中的私密渠道报告。
