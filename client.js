/**
 * DSH Agent Team workbench.
 *
 * This is a dynamic Client half: React is supplied by the host module loader.
 * All application surfaces live in host slots; no app root or body DOM is owned
 * by this plugin. The only global DOM resource is a scoped stylesheet installed
 * and removed by the owning Cordis effect.
 */
window.__ModuleLoader__.load({
  id: 'dsh-agent-team',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const PANEL_ID = 'dsh-agent-team';
    const NAMESPACE = 'dsh-agent-team';
    const API_URL = '/api/dsh-agent-team';
    const REFRESH_MS = 5000;
    const NAVIGATION_STORAGE_KEY = 'dsh-agent-team:navigation-intent';
    const PROJECT_TAB_STORAGE_PREFIX = 'dsh-agent-team:project-tab:';
    const REFRESH_INTERVALS = [0, 5000, 10000, 30000, 60000];
    const SETTINGS_DRAFT_STORAGE_KEY = 'dsh-agent-team:settings-draft:v1';
    const MODEL_CATALOG_REFRESH_MESSAGE = 'dsh-agent-team:model-catalog-refresh';
    const MODEL_CATALOG_REFRESH_DEBOUNCE_MS = 200;
    const MODEL_CATALOG_REFRESH_MIN_INTERVAL_MS = 800;
    const overlayStack = [];
    const IMPORT_SELECTION_LIMIT = 50;
    const DEFAULT_SETTINGS = Object.freeze({
      revision: 0,
      updatedAt: null,
      refreshIntervalMs: REFRESH_MS,
      drawer: Object.freeze({
        projectScope: 'active',
        sort: 'attention',
        density: 'compact',
        showMetrics: true,
        autoExpandFirst: false,
      }),
    });
    const TASK_STATUSES = ['backlog', 'ready', 'in_progress', 'review', 'done', 'blocked'];
    const PROJECT_DETAIL_TABS = Object.freeze([
      { id: 'overview', labelKey: 'projectTabOverview' },
      { id: 'usage', labelKey: 'projectTabUsage' },
      { id: 'pipeline', labelKey: 'projectTabPipeline' },
      { id: 'board', labelKey: 'projectTabBoard' },
      { id: 'members', labelKey: 'projectTabMembers' },
    ]);
    const USAGE_RANGES = Object.freeze([
      { id: 'today', labelKey: 'usageRangeToday' },
      { id: '7d', labelKey: 'usageRange7d' },
      { id: '30d', labelKey: 'usageRange30d' },
      { id: 'all', labelKey: 'usageRangeAll' },
    ]);
    const USAGE_BASES = Object.freeze([
      { id: 'api', labelKey: 'usageBasisApi' },
      { id: 'plan', labelKey: 'usageBasisPlan' },
      { id: 'total', labelKey: 'usageBasisTotal' },
    ]);
    const REPORT_OUTCOMES = Object.freeze({
      completed: { labelKey: 'reportOutcomeCompleted', tone: 'success' },
      needs_changes: { labelKey: 'reportOutcomeNeedsChanges', tone: 'warn' },
      blocked: { labelKey: 'reportOutcomeBlocked', tone: 'error' },
    });
    const PRIORITIES = ['low', 'medium', 'high', 'urgent'];
    const TASK_TYPES = ['text', 'code', 'image', 'audio', 'video'];
    const MEMBER_RUNTIME_STATUSES = ['running', 'idle', 'offline'];
    const EXPERT_DIVISIONS = Object.freeze([
      { value: 'academic', label: '学术' },
      { value: 'company', label: '公司经营' },
      { value: 'design', label: '设计' },
      { value: 'engineering', label: '工程' },
      { value: 'finance', label: '金融' },
      { value: 'game-development', label: '游戏开发' },
      { value: 'gis', label: '地理信息' },
      { value: 'healthcare', label: '医疗健康' },
      { value: 'hr', label: '人力资源' },
      { value: 'legal', label: '法务' },
      { value: 'marketing', label: '市场营销' },
      { value: 'paid-media', label: '付费媒体' },
      { value: 'product', label: '产品' },
      { value: 'project-management', label: '项目管理' },
      { value: 'research', label: '研究' },
      { value: 'sales', label: '销售' },
      { value: 'security', label: '安全' },
      { value: 'spatial-computing', label: '空间计算' },
      { value: 'specialized', label: '专业' },
      { value: 'support', label: '支持' },
      { value: 'supply-chain', label: '供应链' },
      { value: 'testing', label: '测试' },
    ]);
    const CUSTOM_EXPERT_ICON_OPTIONS = Object.freeze([
      { value: '', labelKey: 'customExpertIconAuto' },
      { value: '🤖', labelKey: '' },
      { value: '🧠', labelKey: '' },
      { value: '💻', labelKey: '' },
      { value: '🛠️', labelKey: '' },
      { value: '🎨', labelKey: '' },
      { value: '🔬', labelKey: '' },
      { value: '📊', labelKey: '' },
      { value: '🧩', labelKey: '' },
      { value: '🚀', labelKey: '' },
      { value: '🛡️', labelKey: '' },
      { value: '📚', labelKey: '' },
      { value: '💡', labelKey: '' },
    ]);
    const ERROR_CODE_KEYS = Object.freeze({
      AGENCY_UNAVAILABLE: 'expertLoadFailed',
      AGENCY_CATALOG_INVALID: 'error_agency_catalog_invalid',
      EXPERT_NOT_FOUND: 'error_expert_not_found',
      EXPERT_CONFLICT: 'error_expert_conflict',
      SETTINGS_REVISION_CONFLICT: 'settingsConflict',
      INVALID_ARGUMENT: 'error_invalid_argument',
      TEAM_INVALID_ARGUMENT: 'error_invalid_argument',
      TEAM_INVALID_WRITE_SCOPE: 'error_invalid_argument',
      TEAM_TASK_DEPENDENCY_CYCLE: 'error_invalid_argument',
      NOT_FOUND: 'error_not_found',
      TEAM_TASK_NOT_FOUND: 'error_not_found',
      TEAM_MEMBER_NOT_FOUND: 'error_not_found',
      TEAM_NOT_FOUND: 'error_team_not_found',
      CUSTOM_TEAM_NOT_FOUND: 'error_team_not_found',
      PROJECT_NOT_FOUND: 'error_not_found',
      PROJECT_DELETE_CONFIRM_REQUIRED: 'projectDeleteConfirmRequired',
      PROJECT_DELETE_BLOCKED: 'projectDeleteBlockedNotMigrated',
      TEAM_CONFLICT: 'error_conflict',
      CUSTOM_TEAM_CONFLICT: 'error_conflict',
      TEAM_REVISION_CONFLICT: 'teamConflictTitle',
      CUSTOM_TEAM_REVISION_CONFLICT: 'teamConflictTitle',
      CUSTOM_EXPERT_NOT_FOUND: 'error_custom_expert_not_found',
      CUSTOM_EXPERT_CONFLICT: 'error_expert_conflict',
      CUSTOM_EXPERT_REVISION_CONFLICT: 'customExpertConflictTitle',
      CUSTOM_EXPERT_IN_USE: 'customExpertDeleteReferenced',
      TEAM_EXPERT_IN_USE: 'customExpertDeleteReferenced',
      TEAM_INVALID_MEMBER: 'error_team_member_invalid',
      CUSTOM_TEAM_NAME_CONFLICT: 'error_custom_team_name_conflict',
      CUSTOM_EXPERT_NAME_CONFLICT: 'error_custom_expert_name_conflict',
      EXPERT_DISABLED: 'error_expert_disabled',
      CUSTOM_TEAM_LIMIT: 'error_custom_team_limit',
      CUSTOM_EXPERT_LIMIT: 'error_custom_expert_limit',
      TEAM_APPLY_FAILED: 'error_team_apply_failed',
      PRESET_TEAM_IMMUTABLE: 'error_preset_team_immutable',
      FORBIDDEN: 'error_forbidden',
      UNAUTHORIZED: 'error_forbidden',
      TEAM_TASK_UNAUTHORIZED: 'error_forbidden',
      TEAM_LEAD_REQUIRED: 'error_forbidden',
      CONFLICT: 'error_conflict',
      TEAM_TASK_ALREADY_CLAIMED: 'error_conflict',
      TEAM_TASK_BLOCKED: 'error_conflict',
      TEAM_TASK_INVALID_TRANSITION: 'error_conflict',
      TEAM_TASK_HAS_DEPENDENTS: 'error_conflict',
      TEAM_TASK_DELETED: 'error_conflict',
      TEAM_TASK_LIMIT: 'error_conflict',
      TASK_NOT_READY: 'error_conflict',
      TASK_NOT_IN_PROGRESS: 'error_conflict',
      TASK_ALREADY_SUBMITTED: 'error_conflict',
      TASK_NOT_PENDING_REVIEW: 'error_conflict',
      TEAM_TASK_STALE_REVISION: 'revisionConflict',
      PLUGIN_UNLOADING: 'error_plugin_unloading',
      LEAD_ALREADY_ASSIGNED: 'error_lead_already_assigned',
      MODEL_NOT_SELECTED: 'error_model_route_unavailable',
      MODEL_ROUTE_UNAVAILABLE: 'error_model_route_unavailable',
      NO_PROVIDER: 'error_model_route_unavailable',
      MODEL_CATALOG_UNAVAILABLE: 'error_model_catalog_unavailable',
      INVALID_MODEL_SELECTION_SETTINGS: 'error_invalid_model_selection_settings',
      TEAM_DISABLED: 'error_team_disabled',
      NETWORK_ERROR: 'error_network',
      INVALID_RESPONSE: 'error_invalid',
      REFRESH_FAILED: 'error_refresh_failed',
      WORKSPACE_REGISTRY_UNAVAILABLE: 'error_workspace_registry_unavailable',
      TARGET_DIRECTORY_UNCHANGED: 'migrationErrorTargetUnchanged',
      TARGET_PROJECT_EXISTS: 'migrationErrorTargetDuplicate',
      TARGET_DIRECTORY_NOT_WRITABLE: 'migrationErrorTargetNotWritable',
      PROJECT_RUNNING: 'migrationErrorRunning',
      SOURCE_ARCHIVED: 'migrationErrorArchived',
      MIGRATION_IN_PROGRESS: 'migrationErrorInProgress',
      PROJECT_MIGRATION_LOCKED: 'migrationErrorLocked',
      PROJECT_ALREADY_MIGRATED: 'migrationErrorAlreadyMigrated',
      PROJECT_DIRECTORY_IMMUTABLE: 'migrationReadOnlyAction',
      SESSION_CLONE_FAILED: 'migrationErrorSessionClone',
      WORKSPACE_ATTACH_FAILED: 'migrationErrorWorkspaceAttach',
      MIGRATION_ALREADY_ACTIVATED: 'migrationErrorRollbackUnavailable',
      MIGRATION_ID_CONFLICT: 'migrationErrorIdConflict',
      MIGRATION_NOT_FOUND: 'migrationErrorNotFound',
      MIGRATION_STATE_LOST: 'migrationErrorStateLost',
      MIGRATION_DEPENDENCY_CYCLE: 'migrationErrorDependencyCycle',
      STORAGE_STATE_INVALID: 'error_storage_state_invalid',
      STORE_CLOSED: 'error_store_closed',
      INTERNAL: 'error_general',
    });
    const PROJECT_DELETE_BLOCKER_KEYS = Object.freeze({
      not_migrated: 'projectDeleteBlockedNotMigrated',
      running: 'projectDeleteBlockedRunning',
      has_tasks: 'projectDeleteBlockedTasks',
      native_state_unknown: 'projectDeleteBlockedNativeState',
    });
    const modelCatalogStore = {
      snapshot: { routes: [], failures: [], loading: true, error: '', errorDetail: '', loaded: false },
      listeners: new Set(),
      inFlight: null,
      controller: null,
      refreshTimer: null,
      lastStartedAt: 0,
    };

    const zhCN = {
      panelTitle: '智能体团队',
      eyebrow: '智能体团队工作台',
      appTitle: '智能体团队',
      appSubtitle: '创建项目、组织成员，并跟踪从派发到验收的每一项任务。',
      refresh: '刷新',
      refreshing: '正在刷新…',
      retry: '重试',
      close: '关闭',
      cancel: '取消',
      save: '保存',
      saving: '正在保存…',
      create: '创建',
      creating: '正在创建…',
      adding: '正在添加…',
      openProject: '打开项目',
      backOverview: '返回总览',
      backProject: '返回项目',
      openLeadSession: '打开负责人会话',
      openMemberSession: '打开最近任务会话',
      openingMemberSession: '正在打开最近任务会话…',
      memberSessionIndependent: '最近任务会话',
      openTaskSession: '打开任务会话',
      openingTaskSession: '正在打开任务会话…',
      taskSessionOpened: '任务会话已打开。',
      startLead: '启动负责人',
      starting: '正在启动…',
      noLead: '尚未启动负责人',
      leadLive: '负责人运行中',
      leadOffline: '负责人未运行',
      nativeStateUnavailable: '负责人会话不可用，任务数据暂时无法读取。请重新启动负责人。',
      restartLead: '重新启动负责人',
      restartLeadConfirmMessage: '项目/成员/验收元数据会保留；原生Team任务仅在旧会话日志可恢复时保留，旧日志删除可能丢失任务。',
      projectGoal: '项目目标',
      projectDirectory: '项目目录',
      projectStatus: '项目状态',
      members: '成员',
      testingAcceptance: '测试验收',
      testingAcceptanceMembers: '测试验收：{names}',
      testingAcceptanceEmpty: '未配置测试验收成员',
      addMember: '添加成员',
      noMembers: '还没有成员，请先添加一位。',
      memberDocPath: '工作文档',
      memberRuntime_running: '运行中',
      memberRuntime_idle: '空闲',
      memberRuntime_offline: '未运行',
      memberRuntimeSummary: '运行中 {running} / 成员 {total}',
      currentTask: '当前任务：{title}',
      currentNoTask: '当前无任务',
      tasks: '任务',
      newTask: '新建任务',
      reportTitle: '交付报告',
      reportOutcomeCompleted: '已完成',
      reportOutcomeNeedsChanges: '需返工',
      reportOutcomeBlocked: '受阻',
      reportSummary: '交付总结',
      reportDeliverables: '交付物',
      reportRisks: '风险 / 阻塞',
      reportEmptyLead: '负责人正在整理交付报告',
      reportEmptyCompleted: '任务完成后将在这里展示',
      manualIntervention: '手动干预',
      manualProjectHint: '任务创建与执行人分配默认由负责人决定；仅在需要时手动创建任务。',
      manualTaskHint: '任务分配与成员反馈默认流向负责人；仅在需要时手动编辑、提交或审核。',
      assigneeLeadManaged: '由负责人分配',
      criterionDone: '已完成',
      criterionPending: '未完成',
      taskAttributes: '任务属性',
      noTasks: '此列暂无任务。',
      taskCount: '任务',
      doneOf: '验收完成',
      acceptanceNotSet: '未设置验收项',
      acceptanceEmpty: '尚未设置验收标准，请负责人补齐后再验收。',
      dependencies: '依赖',
      acceptance: '验收清单',
      evidence: '证据',
      feedback: '反馈',
      activity: '活动记录',
      noEvidence: '暂无证据。',
      noFeedback: '暂无反馈。',
      noActivity: '暂无活动记录。',
      updated: '更新于',
      created: '创建于',
      unassigned: '未分配',
      assignee: '执行人',
      priority: '优先级',
      status: '状态',
      description: '描述',
      title: '标题',
      name: '名称',
      role: '角色',
      skills: '技能',
      skillsHint: '多个技能请用逗号分隔。',
      leadName: '负责人名称',
      leadNameHint: '留空则由服务端选择默认负责人。',
      optional: '选填',
      createProjectTitle: '创建项目',
      createProjectHint: '创建后将自动启动负责人；若启动失败，可在项目详情中重试。',
      importProjects: '导入项目',
      importProjectTitle: '导入已有项目',
      importProjectSubtitle: '从 DSH Workspace 或本地目录导入已有项目。',
      importExistingProject: '导入已有项目',
      importSourceWorkspace: 'DSH Workspace',
      importSourceWorkspaceRecommended: 'DSH Workspace（推荐）',
      importSourceLocal: '本地目录',
      importSearchWorkspaces: '搜索 Workspace 名称、路径或 ID',
      importFilterAll: '全部',
      importFilterAvailable: '可导入',
      importFilterImported: '已导入',
      importFilterUnavailable: '不可用',
      importSelectAllAvailable: '全选当前可选项',
      importSelectedCount: '已选 {count} 项',
      importSelectionSummary: 'Workspace {workspace} · 本地目录 {local}',
      importSelectionSummaryHint: '提交包含所有已选项目，包括当前 Tab 中隐藏的选择。',
      importSelectionLimitReached: '已达到 50 项上限，请取消部分选择后再添加。',
      importWorkspacePath: '路径',
      importWorkspaceSessions: '{count} 个会话',
      importUpdatedAt: '更新时间',
      importStatusAvailable: '可导入',
      importStatusImported: '已导入',
      importStatusUnavailable: '不可用',
      importStatusMissingDir: '目录不存在',
      importNoWorkspacesTitle: '没有找到 Workspace',
      importNoWorkspacesBody: '当前没有可扫描的 DSH Workspace，请改选本地目录。',
      importWorkspaceServiceUnavailable: 'Workspace 服务不可用',
      importWorkspaceServiceUnavailableHint: '无法连接到 DSH Workspace 服务，请稍后重试。',
      importNoResultsTitle: '没有匹配的项目',
      importNoResultsBody: '请调整搜索词或筛选条件。',
      importCandidatesLoadFailed: '无法扫描 DSH Workspace，请重试。',
      importLoadingCandidates: '正在扫描 DSH Workspace…',
      importRescan: '重新扫描',
      importLocalDirectory: '本地目录',
      importPickDirectory: '选择目录',
      importPickingDirectory: '正在选择目录…',
      importManualPathHint: '当前环境不支持目录选择器，请输入绝对路径。',
      importAbsolutePathPlaceholder: '请输入本地项目的绝对路径',
      importInspectDirectory: '校验目录',
      importInspectingDirectory: '正在校验目录…',
      importAddDirectory: '添加目录',
      importDirectoryInspection: '目录校验',
      importCanonicalPath: '规范化路径',
      importBasename: '目录名称',
      importDirectoryState: '目录状态',
      importDirectoryDuplicate: '该目录已添加，请勿重复导入。',
      importDirectoryAdded: '目录已添加。',
      importDirectoryInvalid: '目录不存在或无法访问，请检查路径。',
      importDirectoryRequired: '请输入或选择本地目录。',
      importNoLocalDirectoriesTitle: '尚未添加本地目录',
      importNoLocalDirectoriesBody: '选择或输入一个已有项目目录，校验后即可导入。',
      importStartLeadAfterImport: '导入后启动负责人',
      importStartLeadAfterImportHint: '按顺序启动新创建项目的负责人；失败不会影响已导入项目。',
      importStartImport: '开始导入',
      importImporting: '正在导入…',
      importNoSelection: '请至少选择一个可导入的项目或目录。',
      importResultsTitle: '导入结果',
      importResultCreated: '已创建',
      importResultExisting: '已存在',
      importResultFailed: '失败',
      importOpenImportedProject: '打开项目',
      importDone: '完成',
      importLeadStartFailed: '部分项目已导入，但负责人启动失败。',
      importLeadStartFailedHint: '项目已保留，可在项目详情中重试启动负责人。',
      importOpenDshProject: '打开 DSH 项目',
      importOpeningDshProject: '正在打开…',
      importErrorOpenDshProject: '无法打开 DSH 项目，请从 DSH Workspace 侧栏重试。',
      importDshProjectOpened: '已打开 DSH 项目。',
      importSourceLabel: '项目来源',
      importSourceDshProject: 'DSH 项目',
      importSourceLocalProject: '本地导入',
      importSourceManualProject: '手动',
      importRemoveDirectory: '移除目录',
      importInspectReason: '原因',
      importWorkspaceId: 'Workspace ID',
      importWorkspaceNotFound: 'Workspace 不存在或已被移除，请刷新后重试。',
      projectMigrateDirectory: '迁移目录',
      projectDirectoryMigrationHint: '目录创建后不直接修改；已启动项目请使用迁移创建副本。',
      migrationTitle: '迁移项目目录',
      migrationSubtitle: '创建新目录副本项目，并暂停旧项目为只读。不会移动或修改原目录文件。',
      migrationSourceDirectory: '当前目录',
      migrationTargetDirectory: '目标目录',
      migrationPreflightTitle: '迁移预检',
      migrationExistingProject: '已关联项目',
      migrationRunningState: '负责人运行状态',
      migrationRunning: '运行中',
      migrationNotRunning: '未运行',
      migrationArchivedState: '归档状态',
      migrationYes: '是',
      migrationNo: '否',
      migrationTaskCount: '任务数量',
      migrationWarnings: '警告',
      migrationBlockers: '阻塞项',
      migrationNoWarnings: '无警告',
      migrationNoBlockers: '无阻塞项',
      migrationTargetDuplicate: '目标目录已关联其他项目，请选择新目录。',
      migrationProjectRunning: '项目正在运行，请先停止负责人后再迁移。',
      migrationProjectArchived: '已归档项目不能迁移。',
      migrationPreflightRequired: '请先校验目标目录。',
      migrationPreflightBlocked: '预检发现阻塞项，请处理后重试。',
      migrationContinue: '下一步：确认迁移',
      migrationBackEdit: '返回修改目录',
      migrationConfirmTitle: '确认迁移影响',
      migrationConfirmHint: '请查看以下风险与限制，确认影响后再继续。',
      migrationConfirmRiskTitle: '迁移风险与限制',
      migrationConfirmNoFiles: '不会移动、删除或修改原目录中的文件；迁移只创建新的副本项目。',
      migrationConfirmProjects: '将创建新项目；旧项目会暂停并变为只读，不能启动、派发、审核或继续写入。',
      migrationConfirmTaskIds: '新项目的任务 ID 会变化；已删除任务不会复制。',
      migrationConfirmTaskStates: '进行中的任务和尚未验收完成的已完成任务，会重置为待处理。',
      migrationConfirmContext: '不继承对话上下文；保留项目、成员和任务元数据。',
      migrationConfirmAcknowledge: '我已了解上述影响，继续迁移',
      migrationStart: '开始迁移',
      migrationMigrating: '正在迁移…',
      migrationProgress: '正在创建副本项目并重映射任务，请勿关闭此窗口。',
      migrationSuccessTitle: '迁移完成',
      migrationSourceProjectId: '源项目 ID',
      migrationTargetProjectId: '副本项目 ID',
      migrationMigrationId: '迁移 ID',
      migrationTaskMapCount: '任务映射数量',
      migrationSessionMapCount: '会话映射数量',
      migrationNormalizedTaskIds: '已重置任务 ID',
      migrationRollbackAvailable: '可撤销',
      migrationOpenCopy: '打开副本项目',
      migrationOpenSource: '打开原项目',
      migrationRollback: '撤销迁移',
      migrationRollbackConfirmTitle: '撤销目录迁移？',
      migrationRollbackConfirmMessage: '将删除副本项目并恢复源项目；已删除任务无法恢复。此操作只影响本次迁移。',
      migrationRollbackConfirm: '确认撤销',
      migrationRollingBack: '正在撤销…',
      migrationRolledBackTitle: '迁移已撤销',
      migrationRolledBackMessage: '副本项目已删除，源项目已恢复。',
      migrationDone: '完成',
      migrationReadOnlyNotice: '已迁移至 {target}。原项目已暂停，仅供只读查看。',
      migrationCopyNotice: '迁移副本。项目、成员和任务元数据已复制；对话上下文未继承。',
      migrationBadgeSource: '已迁移',
      migrationBadgeCopy: '迁移副本',
      migrationBadgePreparing: '迁移准备中',
      migrationBadgeStaging: '迁移副本（准备中）',
      migrationReadOnlyAction: '该项目已迁移或正在准备，写操作已禁用。请打开副本项目继续。',
      migrationReadOnlyTaskHint: '原项目已暂停，任务仅供只读查看；请打开迁移副本继续操作。',
      migrationErrorInProgress: '该项目已有目录迁移正在进行，请等待完成或撤销后重试。',
      migrationErrorRunning: '项目仍在运行，请先停止负责人后再迁移。',
      migrationErrorTargetDuplicate: '目标目录已关联其他项目，请选择新的目录。',
      migrationErrorAlreadyMigrated: '项目已迁移，请打开副本项目继续。',
      migrationErrorArchived: '已归档项目不能迁移。',
      migrationErrorRollbackUnavailable: '本次迁移当前不可撤销。',
      migrationErrorConfirmRequired: '需要明确确认任务状态变化后才能迁移。',
      migrationErrorInvalidTarget: '目标目录无效或不可访问，请重新选择。',
      migrationErrorTargetUnchanged: '目标目录不能与当前项目目录相同，请选择新目录。',
      migrationErrorTargetNotWritable: '目标目录不可写，请选择有写入权限的新目录。',
      migrationErrorLocked: '项目迁移正在由其他操作处理，请稍后重试。',
      migrationErrorSessionClone: '复制项目会话失败，请稍后重试。',
      migrationErrorWorkspaceAttach: '副本项目接入 Workspace 失败，请稍后重试。',
      migrationErrorIdConflict: '迁移标识冲突，请返回修改目录后重新开始迁移。',
      migrationErrorNotFound: '未找到本次迁移记录，请刷新项目列表后重试。',
      migrationErrorStateLost: '迁移准备状态已丢失，请刷新后重试；若问题持续，请检查项目存储状态。',
      migrationErrorDependencyCycle: '已完成任务之间存在循环依赖，无法完成迁移。请先修复任务依赖后重试。',
      migrationErrorRollbackFailed: '撤销迁移失败，请刷新后重试。',
      migrationErrorServerDetail: '服务端详情：{message}',
      migrationErrorServerWarning: '服务端警告：{message}',
      migrationErrorCode: '错误码：{code}',
      migrationResultNone: '无',
      createTaskTitle: '新建任务',
      addMemberTitle: '添加成员',
      projectNamePlaceholder: '例如：客户端性能优化',
      projectGoalPlaceholder: '说明项目要达成的结果',
      directoryPlaceholder: '例如：F:\\Projects\\my-app',
      leadNamePlaceholder: '负责人名称（选填）',
      memberNamePlaceholder: '成员名称',
      rolePlaceholder: '例如：开发、测试、设计',
      skillsPlaceholder: '例如：React, 测试, 性能分析',
      taskTitlePlaceholder: '简要说明要完成的工作',
      taskDescriptionPlaceholder: '补充背景、约束或实现说明',
      acceptanceHint: '每行一条验收标准；留空表示不预设验收清单。',
      acceptancePlaceholder: '页面在窄屏下可用\n核心流程测试通过',
      dependenciesHint: '选择必须在此任务之前完成的任务。',
      projectCreated: '项目已创建。',
      projectCreatedLeadStarted: '项目已创建，负责人已启动。',
      memberAdded: '成员已添加。',
      taskCreated: '任务已创建。',
      taskUpdated: '任务已保存。',
      leadStarted: '负责人已启动。',
      taskDispatched: '任务已派发。',
      taskSubmitted: '任务已提交验收。',
      taskApproved: '任务已通过验收。',
      taskReturned: '任务已退回。',
      sessionOpened: '已打开负责人会话。',
      memberSessionOpened: '已打开成员会话。',
      emptyTitle: '还没有项目',
      emptyBody: '创建第一个项目，邀请成员并开始派发任务。',
      createFirstProject: '创建第一个项目',
      notFoundTitle: '内容不存在',
      notFoundBody: '它可能已被移除，或当前项目不再包含此任务。',
      statsProjects: '项目',
      statsTotal: '总任务',
      statsActive: '进行中',
      statsReview: '待负责人审核',
      statsBlocked: '已阻塞',
      statsDone: '已完成',
      statsCompletion: '完成率',
      status_backlog: '待规划',
      status_ready: '可派发',
      status_in_progress: '进行中',
      status_review: '待负责人审核',
      status_done: '已完成',
      status_blocked: '已阻塞',
      status_unknown: '未知状态',
      status_other: '其他',
      priority_low: '低',
      priority_medium: '中',
      priority_high: '高',
      priority_urgent: '紧急',
      priority_unknown: '未指定',
      taskType: '任务类型',
      taskType_text: '文本',
      taskType_code: '编码',
      taskType_image: '图片',
      taskType_audio: '音频',
      taskType_video: '视频',
      taskTypeMediaHint: '将自动选择已注册生成工具与允许模型，无工具时任务阻塞。',
      modelRoute: '模型路由',
      modelRouteStatus: '路由状态',
      modelRouteStatusReady: '已就绪',
      modelRouteStatusUnavailable: '不可用',
      modelRouteStatusUnknown: '未提供',
      modelRouteExecutor: '执行方式',
      modelRouteExecutorChat: '继承负责人',
      modelRouteExecutorTool: '生成工具',
      modelRouteExecutorUnknown: '未知',
      modelRouteProvider: '提供方',
      modelRouteModel: '模型',
      modelRouteToolName: '工具名称',
      modelRouteReason: '原因',
      modelRouteClassificationSource: '分类来源',
      modelRouteUnavailable: '模型/工具不可用',
      modelRouteUnavailableHint: '需要启用对应生成工具后才能派发此任务。',
      modelRouteNone: '暂无路由信息，等待服务端计算。',
      modelRouteReady: '模型路由已就绪',
      projectStatus_active: '进行中',
      projectStatus_completed: '已完成',
      projectStatus_archived: '已归档',
      projectStatus_paused: '已暂停',
      projectStatus_unknown: '未知状态',
      autoAdvanceOn: '自动推进',
      autoAdvanceOff: '手动推进',
      autoAdvanceLabel: '自动推进',
      autoAdvanceHint: '启动负责人后自动开启（已明确关闭的项目除外）；旧项目可手动打开开关或重新启动负责人。开启后自动派发就绪任务、提醒审核、退回重做，直到任务完成；阻塞时暂停。',
      autoAdvanceSaving: '正在保存推进方式…',
      autoAdvanceEnabled: '已开启自动推进。',
      autoAdvanceDisabled: '已切换为手动推进。',
      autoAdvanceUpdateFailed: '推进方式更新失败，已恢复原设置。',
      loading: '正在加载工作台…',
      loadFailed: '暂时无法加载工作台数据。',
      lastUpdated: '最近更新：{time}',
      criteriaSelection: '选择本次提交的验收项',
      submitEvidence: '验收说明',
      evidencePlaceholder: '说明完成情况，或填写测试结果、文件路径等证据',
      dispatch: '派发任务',
      dispatching: '正在派发…',
      submit: '提交验收',
      submitting: '正在提交…',
      approve: '通过',
      approving: '正在通过…',
      return: '退回',
      returning: '正在退回…',
      feedbackPlaceholder: '说明验收意见或需要修改的地方',
      writeScopes: '写入范围',
      writeScopesHint: '每行一个允许修改的路径；留空使用当前或默认范围。',
      writeScopesPlaceholder: 'src/\ntests/',
      projectCreatedLeadFailed: '项目已创建，但负责人启动失败。请在项目详情中重试启动负责人。',
      submitEvidenceRequired: '请至少填写一条验收说明或证据。',
      submitCriteriaRequired: '请勾选全部验收标准后再提交。',
      revisionConflict: '任务已被其他操作更新，请刷新后重试。',
      saveBeforeDispatch: '请先保存任务修改，再执行任务操作。',
      reviewPending: '待负责人审核',
      reviewChanges: '需修改',
      reviewApproved: '已审核',
      reviewNone: '无需审核',
      reviewBlocked: '审核阻塞',
      reviewStatus: '审核状态',
      reviewUnknown: '其他审核状态',
      projects: '项目',
      noTasksGuideTitle: '让负责人拆解目标',
      noTasksGuideBody: '启动或打开负责人会话，让它根据项目目标创建并派发任务。',
      draftConflictTitle: '任务已在其他操作中更新',
      draftConflictBody: '本地修改基于旧版本，不能自动保存。请加载最新任务并丢弃本地修改，或先复制需要保留的内容。',
      loadLatest: '加载最新并丢弃本地修改',
      taskDetails: '任务详情',
      taskSessionLabel: '任务会话：{title}',
      projectDetails: '项目详情',
      projectDelete: '删除项目',
      projectDeleteConfirmTitle: '删除项目“{name}”？',
      projectDeleteConfirmMessage: '此操作仅将项目从团队列表移除，并归档关联会话。\n不会删除磁盘目录或 Session 日志。\n此操作不可恢复。',
      projectDeleteConfirm: '确认删除',
      projectDeleting: '正在删除…',
      projectDeleted: '项目已删除。',
      projectDeleteWarnings: '警告：{warnings}',
      projectDeleteConfirmRequired: '删除项目需要明确确认。',
      projectDeleteBlockedNotMigrated: '仅已迁移源项目或完全未启动的空项目可以删除。',
      projectDeleteBlockedRunning: '项目或关联会话仍在运行，请先停止后再删除。',
      projectDeleteBlockedTasks: '项目仍有任务；仅已迁移源项目可以删除。',
      projectDeleteBlockedNativeState: '暂时无法确认项目任务状态，请刷新后重试。',
      projectStats: '项目统计',
      projectTabsLabel: '项目视图',
      projectTabOverview: '概览',
      projectTabUsage: '用量',
      projectTabPipeline: '任务时间线',
      projectTabBoard: '看板',
      projectTabMembers: '成员',
      usageSectionTitle: '用量统计',
      usageSectionHint: '按费用口径查看模型调用与缓存使用情况。',
      usageRangeLabel: '时间范围',
      usageBasisLabel: '费用口径',
      usageRangeToday: '今天',
      usageRange7d: '近 7 天',
      usageRange30d: '近 30 天',
      usageRangeAll: '全部',
      usageBasisApi: 'API 费用',
      usageBasisPlan: '套餐费用',
      usageBasisTotal: '总费用',
      usageTotalTokens: '总 Token',
      usageCost: '费用（CNY）',
      usageCostUnknown: 'CNY 费用未知',
      usageCostUnknownHint: '部分调用缺少 CNY 价格，未折算其他币种。',
      usageRequests: '请求数',
      usageCacheHitRate: '缓存命中率',
      usageProjectRanking: '项目用量排行',
      usageProjectRankingHint: '按总 Token 从高到低排列。',
      usageRank: '排名',
      usageProject: '项目',
      usageModelCount: '模型数',
      usageLoading: '正在加载用量统计…',
      usageLoadFailed: '用量统计加载失败，项目数据不受影响。',
      usageEmptyTitle: '暂无用量数据',
      usageEmptyBody: '当前时间范围与费用口径下没有模型调用记录。',
      usageUnavailableTitle: '用量统计不可用',
      usageUnavailable: '未安装或未启用 dsh-cost-meter',
      usagePartialTitle: '用量数据不完整',
      usagePartial: '部分会话缺少用量数据，统计结果可能偏低。',
      usageCoverage: '全局覆盖率 {percent}%',
      usageCoverageDetail: '全局已覆盖 {covered} / {total} 个原始会话',
      usageUnassigned: '全局未归属用量：{tokens} Token · {cost} · {calls} 次请求',
      usageUnmappedSessions: '未映射 {count} 个会话',
      usageMissingLogs: '缺少日志 {count} 个会话',
      usageUnpricedCalls: '缺少价格 {count} 次请求',
      usageMissingCny: '缺少 CNY 价格 {count} 个会话',
      usageAmbiguousSessions: '多任务共享 {count} 个会话',
      usageGeneratedAt: '生成于 {time}',
      usageTrendTitle: '用量趋势',
      usageTrendHint: '柱状为 Token，折线为所选口径费用；二者分别缩放。',
      usageTrendTokens: 'Token',
      usageTrendCost: '费用',
      usageTrendEmpty: '当前范围暂无趋势数据。',
      usageModelsTitle: '模型占比',
      usageModelsHint: '按总 Token 计算占比。',
      usageModelsEmpty: '当前范围暂无模型数据。',
      usageMembersTitle: '成员用量',
      usageMembersHint: '展开成员可查看模型与任务明细。',
      usageMembersEmpty: '当前范围暂无成员用量。',
      usageMemberFilter: '筛选成员',
      usageMemberFilterPlaceholder: '搜索成员名称或角色',
      usageMember: '成员',
      usageRole: '角色',
      usageModel: '模型',
      usageInput: '输入',
      usageOutput: '输出',
      usageCacheRead: '缓存读取',
      usageCacheWrite: '缓存写入',
      usageTotal: '总 Token',
      usageRelatedTasks: '关联任务',
      usageLastActivity: '最近活动',
      usageExpandMember: '展开成员明细：{name}',
      usageCollapseMember: '收起成员明细：{name}',
      usageMemberDetails: '成员明细',
      usageMemberDetailsEmpty: '该成员当前范围暂无模型或任务明细。',
      usageTasksTitle: '任务消耗排行',
      usageTasksHint: '按总 Token 从高到低排列。',
      usageTask: '任务',
      usageStatus: '状态',
      usageOwner: '负责人',
      usageSessionCount: 'Session 数',
      usageTasksEmpty: '当前范围暂无任务用量。',
      usageSessionsTitle: 'Session 明细',
      usageSessionsHint: '展示当前范围已归属的模型会话。',
      usageSession: 'Session',
      usageSessionsEmpty: '当前范围暂无 Session 明细。',
      usageActivitiesTitle: '活动明细',
      usageActivitiesEmpty: '当前范围暂无活动记录。',
      usageActivityTime: '时间',
      usageActivityType: '类型',
      usageActivityActor: '成员',
      usageActivityDetail: '详情',
      usageNoDescription: '暂无描述',
      usageUnknownModel: '未知模型',
      usageMoreModels: '等 {count} 个模型',
      usageDetails: '详情',
      timelineSummary: '时间线摘要',
      timelineAriaLabel: '任务时间线',
      timelineLegend: '任务状态',
      timelineOrderHint: '按创建时间与依赖关系稳定排序；阻塞任务保留在时间线中。',
      timelineBlockedMarker: '阻断',
      timelineOpenTask: '打开任务详情：{title}',
      timelineAcceptanceProgress: '验收 {done} / {total}',
      timelineBottleneckBlocked: '瓶颈提示：{count} 项任务被阻塞，请优先处理依赖或验收。',
      timelineBottleneckStage: '瓶颈提示：{stage}当前积压 {count} 项任务。',
      timelineHealthy: '时间线运行正常，暂无阻塞任务。',
      pipelineSummary: '流水线摘要',
      pipelineStagesLabel: '任务阶段流水线',
      pipelineBottleneckBlocked: '瓶颈提示：{count} 项任务被阻塞，请优先处理依赖或验收。',
      pipelineBottleneckStage: '瓶颈提示：{stage}当前积压 {count} 项任务。',
      pipelineHealthy: '流水线运行正常，暂无阻塞任务。',
      blockedTasks: '阻塞任务',
      progress: '完成进度',
      error_network: '网络请求失败，请检查连接后重试。',
      error_http: '服务请求失败（HTTP {status}）。',
      error_invalid: '服务返回了无法识别的响应。',
      error_business: '操作失败：{message}',
      error_openSession: '无法打开负责人会话，请从侧栏重新选择该会话。',
      error_openMemberSession: '无法打开最近任务会话，请从侧栏重新选择该会话。',
      error_openTaskSession: '无法打开任务会话，请从侧栏重新选择该会话。',
      error_required: '请填写所有必填项。',
      error_noProject: '找不到对应项目，请返回总览重试。',
      error_general: '操作未能完成，请稍后重试。',
      error_invalid_argument: '提交的数据无效，请检查后重试。',
      error_not_found: '请求的项目、成员或任务不存在，请刷新后重试。',
      error_forbidden: '当前会话无权执行此操作。',
      error_conflict: '数据已被其他操作更新，请刷新后重试。',
      error_plugin_unloading: '团队插件正在卸载，请稍后重试。',
      error_lead_already_assigned: '该负责人会话已绑定其他项目，请使用新的负责人会话。',
      error_model_route_unavailable: '模型或生成工具不可用，请检查配置后重试。',
      error_model_catalog_unavailable: '模型目录暂时不可用，请检查 Plugins → Subagent 中的模型授权与配置后重试。',
      error_invalid_model_selection_settings: '模型授权设置无效，请在 Plugins → Subagent 中检查并重新保存后重试。',
      error_team_disabled: '团队任务功能当前不可用，请检查配置后重试。',
      error_agency_catalog_invalid: 'Agency 返回的专家目录无效，请稍后重试。',
      error_expert_not_found: '找不到该专家，请先同步专家库后重试。',
      error_expert_conflict: '该专家存在名称冲突，无法加入项目。',
      error_team_not_found: '找不到该团队，请刷新团队库后重试。',
      error_custom_expert_not_found: '找不到该自定义专家，请刷新专家库后重试。',
      error_team_member_invalid: '团队成员数据无效，请检查专家是否可用。',
      error_custom_team_name_conflict: '已存在同名团队，请使用其他名称。',
      error_custom_expert_name_conflict: '已存在同名自定义专家，请使用其他名称。',
      error_expert_disabled: '该自定义专家已停用，请先启用后再应用。',
      error_custom_team_limit: '自定义团队数量已达上限，请先删除不再使用的团队。',
      error_custom_expert_limit: '自定义专家数量已达上限，请先删除不再使用的专家。',
      error_team_apply_failed: '团队包含不可用成员，请检查专家状态或引用；本次未写入任何成员。',
      error_preset_team_immutable: '预设团队为只读，请复制为自定义团队后再修改。',
      error_refresh_failed: '列表刷新失败，请重试。',
      error_workspace_registry_unavailable: 'Workspace 服务当前不可用，请稍后重试。',
      error_storage_state_invalid: '项目存储状态无效，请刷新后重试。',
      error_store_closed: '项目存储已关闭，请稍后重试。',
      teams: '团队',
      openTeams: '打开团队',
      teamsDrawerTitle: '团队',
      projectCount: '{count} 个项目',
      drawerSettings: '团队设置',
      settingsTitle: '团队设置',
      settingsSubtitle: '配置侧栏团队抽屉与数据刷新。',
      projectScope: '项目范围',
      projectScopeActive: '仅进行中',
      projectScopeAll: '全部项目',
      sort: '排序方式',
      sortAttention: '需关注优先',
      sortRecent: '最近更新',
      sortName: '项目名称',
      density: '显示密度',
      densityCompact: '紧凑',
      densityComfortable: '舒适',
      showMetrics: '显示任务指标',
      showMetricsHint: '显示完成数、进度、进行中、待负责人审核和阻塞数量。',
      autoExpandFirst: '打开时展开首个项目',
      autoExpandFirstHint: '每次打开抽屉时应用；手动收起后不会被轮询重新展开。',
      refreshInterval: '刷新间隔',
      refreshManual: '手动刷新',
      refreshEvery: '每 {seconds} 秒',
      restoreDefaults: '恢复默认',
      settingsSaved: '设置已保存。',
      settingsUnsaved: '有尚未保存的设置修改。',
      settingsConflict: '设置已被其他页面更新，请刷新后重试。',
      loadLatestSettings: '加载最新设置（丢弃本地修改）',
      noProjectsDrawer: '暂无项目',
      noProjectsDrawerBody: '打开工作台创建第一个项目。',
      openWorkbench: '打开工作台',
      membersCount: '{count} 名成员',
      expandProject: '展开项目',
      collapseProject: '收起项目',
      loadingTeams: '正在加载团队…',
      loadFailedTeams: '暂时无法加载团队数据。',
      dismiss: '关闭提示',
      expertsTitle: '专家库',
      openExperts: '打开专家库',
      expertsSubtitle: '浏览 Agency 专家目录，并将专家加入项目。',
      loadingExperts: '正在加载专家库…',
      syncExperts: '同步专家',
      syncingExperts: '正在同步专家…',
      expertsSynced: '专家目录已同步。',
      actionSubmittedRefreshFailed: '操作已提交，但列表刷新失败。请重试。',
      refreshRetried: '列表已刷新。',
      expertsCount: '{count} 位专家',
      expertLastSynced: '最近同步：{time}',
      expertImportVersion: 'Agency 版本：{version}',
      expertSearchPlaceholder: '搜索中文名、英文名、Slug 或描述',
      expertDivisionFilter: '专家分区',
      allExpertDivisions: '全部分区',
      expertSourceFilter: '专家来源',
      expertSourceAll: '全部来源',
      expertSourceBuiltin: 'Agency 内置',
      expertSourceCustom: 'Agency 自定义',
      expertSourceLocalCustom: '本地自定义',
      expertStatusFilter: '启用状态',
      expertStatusAll: '全部状态',
      expertStatusEnabled: '已启用',
      expertStatusDisabled: '已停用',
      expertStatusConflict: '名称冲突',
      clearExpertFilters: '清空筛选',
      expertResultCount: '显示 {shown} / {total} 位专家',
      noExpertsTitle: '专家库还是空的',
      noExpertsBody: '点击“同步专家”从 Agency 导入专家目录。',
      noExpertResultsTitle: '没有匹配的专家',
      noExpertResultsBody: '请调整搜索词或筛选条件。',
      expertLoadFailed: '专家库暂时不可用，请确认 Agency Agents 已启用后重试。',
      expertEnabled: 'Agency 已启用',
      expertDisabled: 'Agency 未启用',
      expertDisabledHint: '本团队仍可使用中文人格。',
      customExpertDisabledHint: '已停用，不能加入新团队或应用；现有成员保留但无法派发。',
      expertCustom: '自定义',
      expertConflict: '名称冲突',
      expertAddToProject: '加入项目',
      expertAdded: '已加入项目',
      expertSelectProject: '选择目标项目',
      expertSelectProjectPlaceholder: '请选择项目',
      expertNoProjects: '暂无项目，请先在工作台创建项目。',
      expertConfirmAdd: '确认加入',
      expertAlreadyInProject: '已加入',
      expertAddedSuccess: '专家已加入项目。',
      memberSource: '成员来源',
      memberSourceManual: '手动成员',
      memberSourceExpert: 'Agency 专家',
      expertSearchLabel: '搜索专家',
      expertPickerPlaceholder: '输入中文名、英文名或 Slug',
      expertSelectLabel: '选择专家',
      selectExpert: '请选择一位专家',
      noExpertsAvailable: '暂无专家，请先在专家库同步。',
      noCustomExpertsAvailable: '暂无自定义专家，请先在专家库新建。',
      selectedExpert: '已选专家',
      expertDivision: '专家分区',
      settingsExpertsTab: '专家库',
      settingsTeamLibraryTab: '团队库',
      openTeamLibrary: '打开团队库',
      teamLibraryTitle: '团队库',
      teamLibrarySubtitle: '浏览预设团队，或创建可复用的自定义团队。',
      teamFilterAll: '全部',
      teamFilterPreset: '预设',
      teamFilterCustom: '自定义',
      teamSearchPlaceholder: '搜索团队名称或描述',
      teamSortLabel: '排序方式',
      teamSortName: '名称',
      teamSortRecent: '最近更新',
      teamSortMembers: '成员数',
      createTeam: '创建团队',
      createTeamTitle: '创建团队',
      editTeamTitle: '编辑团队',
      presetTeam: '预设团队',
      customTeam: '自定义团队',
      teamGoal: '团队目标',
      teamTags: '标签',
      teamTagsHint: '多个标签请用逗号分隔。',
      teamModelDefaults: '团队默认模型',
      teamModelDefaultsHint: '显示 DSH 全量模型目录；未授权模型不可选择。留空时继承负责人或生成工具默认。',
      modelDefaultsAuto: '自动（继承负责人/工具默认）',
      modelDefaultsLoading: '正在加载模型目录…',
      modelDefaultsLoadFailed: '模型目录加载失败，已保存模型暂无法验证；其他表单仍可继续编辑。',
      modelDefaultsRetry: '重试加载模型',
      modelDefaultsEmpty: '模型目录为空，仅可保留自动设置。',
      modelDefaultsAuthorized: '已授权',
      modelDefaultsUnauthorized: '未授权，请在 Plugins → Subagent 中启用',
      modelDefaultsUnavailable: '不可用',
      modelDefaultsNotInCatalog: '不可用（已不在模型目录中）',
      modelDefaultsCatalogUnavailable: '不可用（模型目录加载失败）',
      modelDefaultsSavedUnavailable: '已保存但不可用',
      modelDefaultsSavedPending: '已保存（正在验证）',
      modelDefaultsSavedUnverified: '已保存（目录加载失败，暂无法验证）',
      modelDefaultsSavedUnverifiedHint: '模型目录加载失败，已保存模型暂无法验证；请重试或改为自动。',
      modelDefaultsCurrentUnavailable: '当前保存的模型未授权或不可用，请选择已授权且可用的模型，或改为自动。',
      modelDefaultsSelectionUnavailable: '存在未授权或不可用的默认模型，请重新选择后再保存。',
      modelDefaultsProviderFailures: '部分模型提供方目录加载失败：',
      modelDefaultsProviderUnavailable: '模型目录暂时不可用',
      modelDefaultsTaskOverrideHint: '任务显式指定模型时优先于团队默认。',
      modelDefaultsSaved: '团队默认模型已保存。',
      modelDefaultsSaveFailed: '团队默认模型保存失败。',
      teamMembers: '团队成员',
      teamMemberCount: '{count} 名成员',
      teamRoleSummary: '角色摘要',
      teamSkills: '技能',
      teamUpdatedAt: '更新于 {time}',
      teamComplete: '完整',
      teamIncomplete: '待完善',
      applyTeam: '应用团队',
      copyAsCustom: '复制为自定义',
      edit: '编辑',
      copy: '复制',
      delete: '删除',
      confirmDelete: '确认删除',
      teamNamePlaceholder: '例如：产品研发团队',
      teamDescriptionPlaceholder: '说明团队的适用场景',
      teamGoalPlaceholder: '说明团队要完成的目标',
      teamTagsPlaceholder: '例如：产品, 研发, 交付',
      teamMemberSource: '成员来源',
      memberSourceCustomExpert: '自定义专家',
      memberDuty: '职责',
      suggestedLead: '建议负责人',
      suggestedLeadHint: '创建项目时可预填为负责人名称，不会自动修改现有项目。',
      moveMemberUp: '上移',
      moveMemberDown: '下移',
      removeMember: '移除',
      addTeamMember: '添加成员',
      teamAtLeastOneMember: '团队至少需要一名成员。',
      teamDuplicateExpert: '同一位专家不能重复加入团队。',
      teamNameRequired: '请填写团队名称。',
      teamGoalRequired: '请填写团队目标。',
      teamMemberNameRequired: '手动成员必须填写名称。',
      teamMemberExpertRequired: '请选择有效的专家。',
      teamConflictTitle: '团队已在其他操作中更新',
      teamConflictBody: '本地草稿已保留。请加载最新版本后合并修改，或先复制需要保留的内容。',
      loadLatestTeam: '加载最新并丢弃本地修改',
      teamCreated: '团队已创建。',
      teamUpdated: '团队已更新。',
      teamDeleted: '团队已删除。',
      teamCopied: '已复制为自定义团队草稿。',
      teamDeleteConfirm: '确定删除团队“{name}”吗？此操作不可撤销。',
      dataUpdatedRetry: '已在其他操作中更新，请刷新后重试。',
      teamEmptyTitle: '团队库还是空的',
      teamEmptyBody: '从预设团队开始，或创建你的自定义团队。',
      noTeamsTitle: '没有匹配的团队',
      noTeamsBody: '请调整筛选条件。',
      teamLoadFailed: '团队库暂时无法加载，请稍后重试。',
      teamLibraryCount: '预设 {preset} · 自定义 {custom}',
      teamMemberManual: '手动成员',
      teamMemberAgency: 'Agency 专家',
      teamMemberCustom: '自定义专家',
      teamMemberMissing: '专家不可用',
      teamMemberUnnamed: '未命名成员',
      viewMembers: '查看成员',
      viewAllMembers: '查看全部',
      teamPreviewTitle: '团队成员',
      teamPreviewEmpty: '暂无可预览成员。',
      teamMemberDivision: '分区',
      teamMemberAvailable: '可用',
      teamMemberUnavailable: '不可用',
      applyTeamTitle: '应用团队',
      applyTeamHint: '仅增量添加缺失成员，不删除现有成员，也不修改负责人或任务；成员不可用时整次应用不会写入。',
      applyTeamInvalidWarning: '团队中存在不可用成员，整团不会应用。请先在团队库中修复成员后重试。',
      selectTeam: '选择团队',
      selectTeamPlaceholder: '请选择团队',
      noTeamsAvailable: '暂无可用团队，请先在团队库创建。',
      teamPreview: '成员预览',
      previewAdded: '将新增',
      previewUnchanged: '已存在',
      previewSkipped: '将跳过',
      previewFailed: '无法应用',
      applyTeamConfirm: '确认应用',
      applyingTeam: '正在应用团队…',
      teamApplied: '团队已应用。',
      applyResultAdded: '新增 {count}',
      applyResultUnchanged: '未变化 {count}',
      applyResultSkipped: '跳过 {count}',
      applyResultFailed: '失败 {count}',
      applyResultTitle: '应用结果',
      applyResultItemAdded: '新增',
      applyResultItemUnchanged: '未变化',
      applyResultItemSkipped: '跳过',
      applyResultItemFailed: '失败',
      applyResultReason: '原因',
      applyReasonDuplicate: '团队内重复成员',
      applyReasonReused: '复用已有成员',
      applyReasonUnknown: '服务端未返回详细原因，请刷新后重试。',
      applyResultNoChanges: '没有需要新增的成员。',
      createProjectTeam: '应用团队（选填）',
      createProjectTeamHint: '选择后会自动创建团队成员；目标与负责人为空时可预填。',
      createProjectTeamNone: '不使用团队',
      createProjectMembersPreview: '团队成员预览',
      createProjectTeamMemberCount: '将创建 {count} 名成员',
      projectTeam: '团队',
      noTeam: '未设置团队',
      customExpertCreate: '新建自定义专家',
      customExpertEditTitle: '编辑自定义专家',
      customExpertCreateTitle: '新建自定义专家',
      customExpertPersona: '人格提示词',
      customExpertPersonaHint: '描述专家的思考方式、行为边界和输出风格。',
      customExpertEmoji: '图标',
      customExpertIconAuto: '自动（默认机器人图标）',
      customExpertIconPreview: '头像预览',
      customExpertIconHint: '自动模式使用默认机器人图标，也可以选择常用 emoji。',
      customExpertIdentitySection: '基本信息',
      customExpertClassificationSection: '角色与分区',
      customExpertBehaviorSection: '能力与人格',
      customExpertStatusSection: '状态',
      customExpertNameEn: '英文名',
      customExpertDivisionZh: '分区名称',
      customExpertEnabled: '启用专家',
      customExpertEnabledHint: '停用后仍保留在专家库中，但不会出现在新团队选择中。',
      customExpertCreated: '自定义专家已创建。',
      customExpertUpdated: '自定义专家已更新。',
      customExpertDeleted: '自定义专家已删除。',
      customExpertStatusUpdated: '专家状态已更新。',
      customExpertDeleteConfirm: '确定删除自定义专家“{name}”吗？',
      customExpertDeleteReferenced: '该自定义专家仍被团队引用，请先从相关团队移除后再删除。',
      customExpertRequired: '请填写名称和人格提示词。',
      customExpertConflictTitle: '自定义专家已在其他操作中更新',
      customExpertConflictBody: '本地草稿已保留。请加载最新版本后合并修改。',
      loadLatestCustomExpert: '加载最新并丢弃本地修改',
      discardChangesTitle: '放弃未保存的修改？',
      discardChangesBody: '当前修改尚未保存，关闭后将丢失。',
      continueEditing: '继续编辑',
      discardChanges: '放弃修改',
      enableExpert: '启用',
      disableExpert: '停用',
    };

    const en = {
      panelTitle: 'Agent team',
      eyebrow: 'AGENT TEAM WORKBENCH',
      appTitle: 'Agent team',
      appSubtitle: 'Create projects, organize members, and follow every task from dispatch to acceptance.',
      refresh: 'Refresh',
      refreshing: 'Refreshing…',
      retry: 'Retry',
      close: 'Close',
      cancel: 'Cancel',
      save: 'Save',
      saving: 'Saving…',
      create: 'Create',
      creating: 'Creating…',
      adding: 'Adding…',
      openProject: 'Open project',
      backOverview: 'Back to overview',
      backProject: 'Back to project',
      openLeadSession: 'Open lead session',
      openMemberSession: 'Open latest task session',
      openingMemberSession: 'Opening latest task session…',
      memberSessionIndependent: 'Latest task session',
      openTaskSession: 'Open task session',
      openingTaskSession: 'Opening task session…',
      taskSessionOpened: 'Task session opened.',
      startLead: 'Start lead',
      starting: 'Starting…',
      noLead: 'The lead has not been started',
      leadLive: 'Lead is running',
      leadOffline: 'Lead is not running',
      nativeStateUnavailable: 'The lead session is unavailable, so task data cannot be read temporarily. Please restart the lead.',
      restartLead: 'Restart lead',
      restartLeadConfirmMessage: 'Project, member, and acceptance metadata will be preserved. Native Team tasks are preserved only when recoverable from the old session logs; deleting those logs may lose tasks.',
      projectGoal: 'Goal',
      projectDirectory: 'Directory',
      projectStatus: 'Project status',
      members: 'Members',
      testingAcceptance: 'Testing acceptance',
      testingAcceptanceMembers: 'Testing acceptance: {names}',
      testingAcceptanceEmpty: 'No testing acceptance members configured',
      addMember: 'Add member',
      noMembers: 'No members yet. Add your first member.',
      memberDocPath: 'Working document',
      memberRuntime_running: 'Running',
      memberRuntime_idle: 'Idle',
      memberRuntime_offline: 'Offline',
      memberRuntimeSummary: '{running} running / {total} members',
      currentTask: 'Current task: {title}',
      currentNoTask: 'No current task',
      tasks: 'Tasks',
      newTask: 'New task',
      reportTitle: 'Delivery report',
      reportOutcomeCompleted: 'Completed',
      reportOutcomeNeedsChanges: 'Needs changes',
      reportOutcomeBlocked: 'Blocked',
      reportSummary: 'Summary',
      reportDeliverables: 'Deliverables',
      reportRisks: 'Risks / blockers',
      reportEmptyLead: 'The lead is preparing the delivery report',
      reportEmptyCompleted: 'The report will appear here after the tasks are complete',
      manualIntervention: 'Manual intervention',
      manualProjectHint: 'The lead creates tasks and assigns executors by default. Create a task manually only when needed.',
      manualTaskHint: 'Task assignments and member feedback go to the lead by default. Edit, submit, or review manually only when needed.',
      assigneeLeadManaged: 'Assigned by the lead',
      criterionDone: 'Done',
      criterionPending: 'Not done',
      taskAttributes: 'Task attributes',
      noTasks: 'No tasks in this column.',
      taskCount: 'tasks',
      doneOf: 'Acceptance complete',
      acceptanceNotSet: 'No acceptance criteria set',
      acceptanceEmpty: 'No acceptance criteria have been set yet. The lead must add them before acceptance.',
      dependencies: 'Dependencies',
      acceptance: 'Acceptance criteria',
      evidence: 'Evidence',
      feedback: 'Feedback',
      activity: 'Activity',
      noEvidence: 'No evidence yet.',
      noFeedback: 'No feedback yet.',
      noActivity: 'No activity yet.',
      updated: 'Updated',
      created: 'Created',
      unassigned: 'Unassigned',
      assignee: 'Assignee',
      priority: 'Priority',
      status: 'Status',
      description: 'Description',
      title: 'Title',
      name: 'Name',
      role: 'Role',
      skills: 'Skills',
      skillsHint: 'Separate multiple skills with commas.',
      leadName: 'Lead name',
      leadNameHint: 'Leave blank to let the server choose a default lead.',
      optional: 'optional',
      createProjectTitle: 'Create project',
      createProjectHint: 'The lead starts automatically after creation. If it fails, retry from the project page.',
      importProjects: 'Import projects',
      importProjectTitle: 'Import existing projects',
      importProjectSubtitle: 'Import existing projects from DSH Workspace or a local directory.',
      importExistingProject: 'Import existing project',
      importSourceWorkspace: 'DSH Workspace',
      importSourceWorkspaceRecommended: 'DSH Workspace (recommended)',
      importSourceLocal: 'Local directory',
      importSearchWorkspaces: 'Search Workspace name, path, or ID',
      importFilterAll: 'All',
      importFilterAvailable: 'Importable',
      importFilterImported: 'Imported',
      importFilterUnavailable: 'Unavailable',
      importSelectAllAvailable: 'Select all importable items',
      importSelectedCount: '{count} selected',
      importSelectionSummary: 'Workspace {workspace} · Local directories {local}',
      importSelectionSummaryHint: 'Submission includes every selected project, including selections hidden in another tab.',
      importSelectionLimitReached: 'The 50-item limit has been reached. Deselect some items before adding more.',
      importWorkspacePath: 'Path',
      importWorkspaceSessions: '{count} sessions',
      importUpdatedAt: 'Updated',
      importStatusAvailable: 'Importable',
      importStatusImported: 'Imported',
      importStatusUnavailable: 'Unavailable',
      importStatusMissingDir: 'Directory missing',
      importNoWorkspacesTitle: 'No Workspaces found',
      importNoWorkspacesBody: 'No DSH Workspaces are available to scan. Switch to a local directory.',
      importWorkspaceServiceUnavailable: 'Workspace service unavailable',
      importWorkspaceServiceUnavailableHint: 'The DSH Workspace service could not be reached. Please try again later.',
      importNoResultsTitle: 'No matching projects',
      importNoResultsBody: 'Adjust the search or filters and try again.',
      importCandidatesLoadFailed: 'DSH Workspaces could not be scanned. Please retry.',
      importLoadingCandidates: 'Scanning DSH Workspaces…',
      importRescan: 'Rescan',
      importLocalDirectory: 'Local directory',
      importPickDirectory: 'Choose directory',
      importPickingDirectory: 'Choosing directory…',
      importManualPathHint: 'Directory picking is unavailable here. Enter an absolute path.',
      importAbsolutePathPlaceholder: 'Enter the absolute path of a local project',
      importInspectDirectory: 'Inspect directory',
      importInspectingDirectory: 'Inspecting directory…',
      importAddDirectory: 'Add directory',
      importDirectoryInspection: 'Directory inspection',
      importCanonicalPath: 'Canonical path',
      importBasename: 'Directory name',
      importDirectoryState: 'Directory state',
      importDirectoryDuplicate: 'This directory has already been added.',
      importDirectoryAdded: 'Directory added.',
      importDirectoryInvalid: 'The directory does not exist or cannot be accessed. Check the path.',
      importDirectoryRequired: 'Enter or choose a local directory.',
      importNoLocalDirectoriesTitle: 'No local directories added',
      importNoLocalDirectoriesBody: 'Choose or enter an existing project directory, then inspect it before importing.',
      importStartLeadAfterImport: 'Start leads after import',
      importStartLeadAfterImportHint: 'Start leads for newly created projects in order. Failures do not remove imported projects.',
      importStartImport: 'Start import',
      importImporting: 'Importing…',
      importNoSelection: 'Select at least one importable project or directory.',
      importResultsTitle: 'Import results',
      importResultCreated: 'Created',
      importResultExisting: 'Existing',
      importResultFailed: 'Failed',
      importOpenImportedProject: 'Open project',
      importDone: 'Done',
      importLeadStartFailed: 'Some projects were imported, but their leads could not be started.',
      importLeadStartFailedHint: 'The projects were kept. Retry starting their leads from the project page.',
      importOpenDshProject: 'Open DSH project',
      importOpeningDshProject: 'Opening…',
      importErrorOpenDshProject: 'The DSH project could not be opened. Retry from the DSH Workspace sidebar.',
      importDshProjectOpened: 'DSH project opened.',
      importSourceLabel: 'Project source',
      importSourceDshProject: 'DSH project',
      importSourceLocalProject: 'Local import',
      importSourceManualProject: 'Manual',
      importRemoveDirectory: 'Remove directory',
      importInspectReason: 'Reason',
      importWorkspaceId: 'Workspace ID',
      importWorkspaceNotFound: 'The Workspace no longer exists. Refresh and try again.',
      projectMigrateDirectory: 'Migrate directory',
      projectDirectoryMigrationHint: 'Directories cannot be edited after creation. Started projects must be migrated to a copy.',
      migrationTitle: 'Migrate project directory',
      migrationSubtitle: 'Create a project copy in a new directory and pause the original as read-only. No files are moved or modified.',
      migrationSourceDirectory: 'Current directory',
      migrationTargetDirectory: 'Target directory',
      migrationPreflightTitle: 'Migration preflight',
      migrationExistingProject: 'Linked project',
      migrationRunningState: 'Lead status',
      migrationRunning: 'Running',
      migrationNotRunning: 'Not running',
      migrationArchivedState: 'Archived',
      migrationYes: 'Yes',
      migrationNo: 'No',
      migrationTaskCount: 'Tasks',
      migrationWarnings: 'Warnings',
      migrationBlockers: 'Blockers',
      migrationNoWarnings: 'No warnings',
      migrationNoBlockers: 'No blockers',
      migrationTargetDuplicate: 'The target directory is linked to another project. Choose a new directory.',
      migrationProjectRunning: 'The project is running. Stop its lead before migrating.',
      migrationProjectArchived: 'Archived projects cannot be migrated.',
      migrationPreflightRequired: 'Inspect the target directory first.',
      migrationPreflightBlocked: 'Preflight found blockers. Resolve them and retry.',
      migrationContinue: 'Next: confirm migration',
      migrationBackEdit: 'Back to directory',
      migrationConfirmTitle: 'Review migration impact',
      migrationConfirmHint: 'Review the risks and limitations below before continuing.',
      migrationConfirmRiskTitle: 'Migration risks and limitations',
      migrationConfirmNoFiles: 'No files in the original directory will be moved, deleted, or modified. Migration only creates a new project copy.',
      migrationConfirmProjects: 'A new project will be created. The original will be paused and read-only: no start, dispatch, review, or further writes.',
      migrationConfirmTaskIds: 'Task IDs will change in the new project. Deleted tasks will not be copied.',
      migrationConfirmTaskStates: '进行中的任务和尚未验收完成的已完成任务，会重置为待处理。',
      migrationConfirmContext: 'Conversation context is not inherited. Project, member, and task metadata is preserved.',
      migrationConfirmAcknowledge: 'I understand the impact above and want to continue migration',
      migrationStart: 'Start migration',
      migrationMigrating: 'Migrating…',
      migrationProgress: 'Creating the project copy and remapping tasks. Keep this window open.',
      migrationSuccessTitle: 'Migration complete',
      migrationSourceProjectId: 'Source project ID',
      migrationTargetProjectId: 'Copy project ID',
      migrationMigrationId: 'Migration ID',
      migrationTaskMapCount: 'Task mappings',
      migrationSessionMapCount: 'Session mappings',
      migrationNormalizedTaskIds: 'Reset task IDs',
      migrationRollbackAvailable: 'Rollback available',
      migrationOpenCopy: 'Open project copy',
      migrationOpenSource: 'Open original project',
      migrationRollback: 'Roll back migration',
      migrationRollbackConfirmTitle: 'Roll back directory migration?',
      migrationRollbackConfirmMessage: 'This deletes the copy and restores the source project. Deleted tasks cannot be recovered. This only affects this migration.',
      migrationRollbackConfirm: 'Confirm rollback',
      migrationRollingBack: 'Rolling back…',
      migrationRolledBackTitle: 'Migration rolled back',
      migrationRolledBackMessage: 'The copy was deleted and the source project was restored.',
      migrationDone: 'Done',
      migrationReadOnlyNotice: 'Migrated to {target}. The original project is paused and read-only.',
      migrationCopyNotice: 'Migration copy. Project, member, and task metadata was copied; conversation context was not inherited.',
      migrationBadgeSource: 'Migrated',
      migrationBadgeCopy: 'Migration copy',
      migrationBadgePreparing: 'Preparing migration',
      migrationBadgeStaging: 'Preparing migration copy',
      migrationReadOnlyAction: 'This project has been migrated or is being prepared. Write actions are disabled. Open the project copy to continue.',
      migrationReadOnlyTaskHint: 'The original project is paused and read-only. Open the migration copy to continue.',
      migrationErrorInProgress: 'A directory migration is already in progress for this project. Wait for it to finish or roll it back before retrying.',
      migrationErrorRunning: 'The project is still running. Stop its lead before migrating.',
      migrationErrorTargetDuplicate: 'The target directory is linked to another project. Choose a new directory.',
      migrationErrorAlreadyMigrated: 'The project has already been migrated. Open the project copy to continue.',
      migrationErrorArchived: 'Archived projects cannot be migrated.',
      migrationErrorRollbackUnavailable: 'This migration cannot currently be rolled back.',
      migrationErrorConfirmRequired: 'Confirm the task-state changes before migrating.',
      migrationErrorInvalidTarget: 'The target directory is invalid or inaccessible. Choose it again.',
      migrationErrorTargetUnchanged: 'The target directory must differ from the current project directory. Choose a new directory.',
      migrationErrorTargetNotWritable: 'The target directory is not writable. Choose a new directory with write access.',
      migrationErrorLocked: 'Another operation is handling this project migration. Please retry shortly.',
      migrationErrorSessionClone: 'The project session could not be cloned. Please retry shortly.',
      migrationErrorWorkspaceAttach: 'The project copy could not be attached to a Workspace. Please retry shortly.',
      migrationErrorIdConflict: 'The migration identifier conflicts with an existing request. Return to the directory step and start again.',
      migrationErrorNotFound: 'The migration record could not be found. Refresh the project list and retry.',
      migrationErrorStateLost: 'The migration preparation state was lost. Refresh and retry; if the problem persists, check the project storage state.',
      migrationErrorDependencyCycle: 'Completed tasks contain a dependency cycle. Fix the task dependencies before retrying the migration.',
      migrationErrorRollbackFailed: 'The migration could not be rolled back. Refresh and retry.',
      migrationErrorServerDetail: 'Server detail: {message}',
      migrationErrorServerWarning: 'Server warning: {message}',
      migrationErrorCode: 'Error code: {code}',
      migrationResultNone: 'None',
      createTaskTitle: 'New task',
      addMemberTitle: 'Add member',
      projectNamePlaceholder: 'e.g. Client performance improvements',
      projectGoalPlaceholder: 'Describe the outcome this project should achieve',
      directoryPlaceholder: 'e.g. F:\\Projects\\my-app',
      leadNamePlaceholder: 'Lead name (optional)',
      memberNamePlaceholder: 'Member name',
      rolePlaceholder: 'e.g. Developer, Tester, Designer',
      skillsPlaceholder: 'e.g. React, Testing, Profiling',
      taskTitlePlaceholder: 'Summarize the work to complete',
      taskDescriptionPlaceholder: 'Add context, constraints, or implementation notes',
      acceptanceHint: 'One criterion per line. Leave blank for no preset criteria.',
      acceptancePlaceholder: 'Usable on narrow screens\nCore flow tests pass',
      dependenciesHint: 'Select tasks that must finish before this one.',
      projectCreated: 'Project created.',
      projectCreatedLeadStarted: 'Project created and lead started.',
      memberAdded: 'Member added.',
      taskCreated: 'Task created.',
      taskUpdated: 'Task saved.',
      leadStarted: 'Lead started.',
      taskDispatched: 'Task dispatched.',
      taskSubmitted: 'Task submitted for acceptance.',
      taskApproved: 'Task approved.',
      taskReturned: 'Task returned.',
      sessionOpened: 'Lead session opened.',
      memberSessionOpened: 'Member session opened.',
      emptyTitle: 'No projects yet',
      emptyBody: 'Create your first project, invite members, and start dispatching tasks.',
      createFirstProject: 'Create your first project',
      notFoundTitle: 'Not found',
      notFoundBody: 'It may have been removed, or this task is no longer in the project.',
      statsProjects: 'Projects',
      statsTotal: 'Total tasks',
      statsActive: 'In progress',
      statsReview: 'Lead review pending',
      statsBlocked: 'Blocked',
      statsDone: 'Done',
      statsCompletion: 'Completion',
      status_backlog: 'Backlog',
      status_ready: 'Ready',
      status_in_progress: 'In progress',
      status_review: 'Lead review pending',
      status_done: 'Done',
      status_blocked: 'Blocked',
      status_unknown: 'Unknown status',
      status_other: 'Other',
      priority_low: 'Low',
      priority_medium: 'Medium',
      priority_high: 'High',
      priority_urgent: 'Urgent',
      priority_unknown: 'Unspecified',
      taskType: 'Task type',
      taskType_text: 'Text',
      taskType_code: 'Code',
      taskType_image: 'Image',
      taskType_audio: 'Audio',
      taskType_video: 'Video',
      taskTypeMediaHint: 'A registered generation tool and an allowed model are selected automatically. The task is blocked when no tool is available.',
      modelRoute: 'Model routing',
      modelRouteStatus: 'Route status',
      modelRouteStatusReady: 'Ready',
      modelRouteStatusUnavailable: 'Unavailable',
      modelRouteStatusUnknown: 'Not provided',
      modelRouteExecutor: 'Execution mode',
      modelRouteExecutorChat: 'Inherit lead model',
      modelRouteExecutorTool: 'Generation tool',
      modelRouteExecutorUnknown: 'Unknown',
      modelRouteProvider: 'Provider',
      modelRouteModel: 'Model',
      modelRouteToolName: 'Tool name',
      modelRouteReason: 'Reason',
      modelRouteClassificationSource: 'Classification source',
      modelRouteUnavailable: 'Model/tool unavailable',
      modelRouteUnavailableHint: 'Enable the corresponding generation tool before dispatching this task.',
      modelRouteNone: 'No routing information yet. Waiting for the server to calculate it.',
      modelRouteReady: 'Model routing is ready',
      projectStatus_active: 'Active',
      projectStatus_completed: 'Completed',
      projectStatus_archived: 'Archived',
      projectStatus_paused: 'Paused',
      projectStatus_unknown: 'Unknown status',
      autoAdvanceOn: 'Auto-advance',
      autoAdvanceOff: 'Manual',
      autoAdvanceLabel: 'Auto-advance',
      autoAdvanceHint: 'Starting the lead enables auto-advance (unless the project was explicitly turned off). For older projects, turn the switch on manually or restart the lead. Once enabled, ready tasks are dispatched, reviews are reminded, and returned work is redone until tasks are complete; advancement pauses when blocked.',
      autoAdvanceSaving: 'Saving advancement mode…',
      autoAdvanceEnabled: 'Auto-advance enabled.',
      autoAdvanceDisabled: 'Switched to manual advancement.',
      autoAdvanceUpdateFailed: 'The advancement mode could not be updated. The previous setting has been restored.',
      loading: 'Loading workbench…',
      loadFailed: 'Workbench data could not be loaded.',
      lastUpdated: 'Last updated: {time}',
      criteriaSelection: 'Criteria included in this submission',
      submitEvidence: 'Submission note',
      evidencePlaceholder: 'Describe the result, test output, file paths, or other evidence',
      dispatch: 'Dispatch task',
      dispatching: 'Dispatching…',
      submit: 'Submit for review',
      submitting: 'Submitting…',
      approve: 'Approve',
      approving: 'Approving…',
      return: 'Return',
      returning: 'Returning…',
      feedbackPlaceholder: 'Explain the review decision or requested changes',
      writeScopes: 'Write scopes',
      writeScopesHint: 'One allowed path per line. Leave blank to keep the current or default scopes.',
      writeScopesPlaceholder: 'src/\ntests/',
      projectCreatedLeadFailed: 'The project was created, but the lead could not be started. Retry from the project page.',
      submitEvidenceRequired: 'Enter at least one submission note or piece of evidence.',
      submitCriteriaRequired: 'Select every acceptance criterion before submitting.',
      revisionConflict: 'This task changed in another operation. Refresh and retry.',
      saveBeforeDispatch: 'Save task changes before continuing.',
      reviewPending: 'Lead review pending',
      reviewChanges: 'Changes requested',
      reviewApproved: 'Approved',
      reviewNone: 'No review required',
      reviewBlocked: 'Review blocked',
      reviewStatus: 'Review status',
      reviewUnknown: 'Other review status',
      projects: 'Projects',
      noTasksGuideTitle: 'Let the lead break down the goal',
      noTasksGuideBody: 'Start or open the lead session so it can create and dispatch tasks from the project goal.',
      draftConflictTitle: 'This task changed in another operation',
      draftConflictBody: 'Your edits are based on an older version and cannot be saved automatically. Load the latest task and discard local edits, or copy anything you need first.',
      loadLatest: 'Load latest and discard local edits',
      taskDetails: 'Task details',
      taskSessionLabel: 'Task session: {title}',
      projectDetails: 'Project details',
      projectDelete: 'Delete project',
      projectDeleteConfirmTitle: 'Delete project “{name}”?',
      projectDeleteConfirmMessage: 'This only removes the project from the team list and archives its associated sessions.\nIt does not delete the project directory or Session logs.\nThis action cannot be undone.',
      projectDeleteConfirm: 'Delete project',
      projectDeleting: 'Deleting…',
      projectDeleted: 'Project deleted.',
      projectDeleteWarnings: 'Warnings: {warnings}',
      projectDeleteConfirmRequired: 'Deleting a project requires explicit confirmation.',
      projectDeleteBlockedNotMigrated: 'Only a migrated source project or a completely unstarted empty project can be deleted.',
      projectDeleteBlockedRunning: 'The project or an associated session is still running. Stop it before deleting.',
      projectDeleteBlockedTasks: 'The project still has tasks; only a migrated source project can be deleted.',
      projectDeleteBlockedNativeState: 'The project task state could not be verified. Refresh and retry.',
      projectStats: 'Project statistics',
      projectTabsLabel: 'Project views',
      projectTabOverview: 'Overview',
      projectTabUsage: 'Usage',
      projectTabPipeline: 'Task timeline',
      projectTabBoard: 'Board',
      projectTabMembers: 'Members',
      usageSectionTitle: 'Usage',
      usageSectionHint: 'Review model calls and cache usage by cost basis.',
      usageRangeLabel: 'Time range',
      usageBasisLabel: 'Cost basis',
      usageRangeToday: 'Today',
      usageRange7d: 'Last 7 days',
      usageRange30d: 'Last 30 days',
      usageRangeAll: 'All time',
      usageBasisApi: 'API cost',
      usageBasisPlan: 'Plan cost',
      usageBasisTotal: 'Total cost',
      usageTotalTokens: 'Total tokens',
      usageCost: 'Cost (CNY)',
      usageCostUnknown: 'CNY cost unknown',
      usageCostUnknownHint: 'Some calls have no CNY price. Other currencies are not converted.',
      usageRequests: 'Requests',
      usageCacheHitRate: 'Cache hit rate',
      usageProjectRanking: 'Project usage ranking',
      usageProjectRankingHint: 'Sorted by total tokens, highest first.',
      usageRank: 'Rank',
      usageProject: 'Project',
      usageModelCount: 'Models',
      usageLoading: 'Loading usage…',
      usageLoadFailed: 'Usage could not be loaded. Project data is unaffected.',
      usageEmptyTitle: 'No usage data',
      usageEmptyBody: 'No model calls match this time range and cost basis.',
      usageUnavailableTitle: 'Usage unavailable',
      usageUnavailable: 'dsh-cost-meter is not installed or enabled',
      usagePartialTitle: 'Incomplete usage data',
      usagePartial: 'Some sessions have no usage data, so totals may be understated.',
      usageCoverage: 'Global coverage: {percent}%',
      usageCoverageDetail: '{covered} of {total} raw sessions covered globally',
      usageUnassigned: 'Global unassigned: {tokens} tokens · {cost} · {calls} requests',
      usageUnmappedSessions: '{count} unmapped sessions',
      usageMissingLogs: '{count} sessions missing logs',
      usageUnpricedCalls: '{count} unpriced calls',
      usageMissingCny: '{count} sessions missing CNY prices',
      usageAmbiguousSessions: '{count} sessions shared by multiple tasks',
      usageGeneratedAt: 'Generated {time}',
      usageTrendTitle: 'Usage trend',
      usageTrendHint: 'Bars show tokens and the line shows the selected cost basis; each series is scaled independently.',
      usageTrendTokens: 'Tokens',
      usageTrendCost: 'Cost',
      usageTrendEmpty: 'No trend data for this range.',
      usageModelsTitle: 'Model share',
      usageModelsHint: 'Share of total tokens.',
      usageMembersTitle: 'Member usage',
      usageMembersHint: 'Expand a member to inspect model and task details.',
      usageMembersEmpty: 'No member usage for this range.',
      usageMemberFilter: 'Filter members',
      usageMemberFilterPlaceholder: 'Search member name or role',
      usageMember: 'Member',
      usageRole: 'Role',
      usageModel: 'Model',
      usageInput: 'Input',
      usageOutput: 'Output',
      usageCacheRead: 'Cache read',
      usageCacheWrite: 'Cache write',
      usageTotal: 'Total tokens',
      usageRelatedTasks: 'Related tasks',
      usageLastActivity: 'Last activity',
      usageExpandMember: 'Expand member details: {name}',
      usageCollapseMember: 'Collapse member details: {name}',
      usageMemberDetails: 'Member details',
      usageMemberDetailsEmpty: 'No model or task details for this member in the current range.',
      usageTasksTitle: 'Task consumption ranking',
      usageTasksHint: 'Sorted by total tokens, highest first.',
      usageTask: 'Task',
      usageStatus: 'Status',
      usageOwner: 'Owner',
      usageSessionCount: 'Sessions',
      usageTasksEmpty: 'No task usage for this range.',
      usageSessionsTitle: 'Session details',
      usageSessionsHint: 'Attributed model sessions in the current range.',
      usageSession: 'Session',
      usageSessionsEmpty: 'No session details for this range.',
      usageActivitiesTitle: 'Activity details',
      usageActivitiesEmpty: 'No activity for this range.',
      usageActivityTime: 'Time',
      usageActivityType: 'Type',
      usageActivityActor: 'Member',
      usageActivityDetail: 'Details',
      usageNoDescription: 'No description',
      usageUnknownModel: 'Unknown model',
      usageMoreModels: '{count} more models',
      usageDetails: 'Details',
      timelineSummary: 'Timeline summary',
      timelineAriaLabel: 'Task timeline',
      timelineLegend: 'Task statuses',
      timelineOrderHint: 'Stably ordered by creation time and dependencies; blocked tasks remain visible.',
      timelineBlockedMarker: 'Blocked',
      timelineOpenTask: 'Open task details: {title}',
      timelineAcceptanceProgress: 'Acceptance {done} / {total}',
      timelineBottleneckBlocked: 'Bottleneck: {count} tasks are blocked. Resolve dependencies or acceptance issues first.',
      timelineBottleneckStage: 'Bottleneck: {stage} currently has {count} queued tasks.',
      timelineHealthy: 'The timeline is healthy with no blocked tasks.',
      pipelineSummary: 'Pipeline summary',
      pipelineStagesLabel: 'Task stage pipeline',
      pipelineBottleneckBlocked: 'Bottleneck: {count} tasks are blocked. Resolve dependencies or acceptance issues first.',
      pipelineBottleneckStage: 'Bottleneck: {stage} currently has {count} queued tasks.',
      pipelineHealthy: 'The pipeline is healthy with no blocked tasks.',
      blockedTasks: 'Blocked tasks',
      progress: 'Progress',
      error_network: 'The network request failed. Check your connection and retry.',
      error_http: 'The service request failed (HTTP {status}).',
      error_invalid: 'The service returned an unrecognized response.',
      error_business: 'Action failed: {message}',
      error_openSession: 'Could not open the lead session. Select it again from the sidebar.',
      error_openMemberSession: 'Could not open the latest task session. Select it again from the sidebar.',
      error_openTaskSession: 'Could not open the task session. Select it again from the sidebar.',
      error_required: 'Please complete all required fields.',
      error_noProject: 'The project could not be found. Return to the overview and retry.',
      error_general: 'The action could not be completed. Please try again later.',
      error_invalid_argument: 'The submitted data is invalid. Check it and try again.',
      error_not_found: 'The requested project, member, or task no longer exists. Refresh and try again.',
      error_forbidden: 'The current session is not allowed to perform this action.',
      error_conflict: 'The data changed in another operation. Refresh and try again.',
      error_plugin_unloading: 'The team plugin is unloading. Please try again shortly.',
      error_lead_already_assigned: 'This lead session already belongs to another project. Use a new lead session.',
      error_model_route_unavailable: 'The model or generation tool is unavailable. Check the configuration and retry.',
      error_model_catalog_unavailable: 'The model catalog is temporarily unavailable. Check model authorization and configuration in Plugins → Subagent, then retry.',
      error_invalid_model_selection_settings: 'The model authorization settings are invalid. Check and save them again in Plugins → Subagent, then retry.',
      error_team_disabled: 'Team tasks are currently unavailable. Check the configuration and retry.',
      error_agency_catalog_invalid: 'Agency returned an invalid expert directory. Please try again later.',
      error_expert_not_found: 'The expert was not found. Sync the expert library and try again.',
      error_expert_conflict: 'This expert has a name conflict and cannot be added to the project.',
      error_team_not_found: 'The team could not be found. Refresh the team library and retry.',
      error_custom_expert_not_found: 'The custom expert could not be found. Refresh the expert library and retry.',
      error_team_member_invalid: 'A team member is invalid. Check whether the expert is available.',
      error_custom_team_name_conflict: 'A team with this name already exists. Choose another name.',
      error_custom_expert_name_conflict: 'A custom expert with this name already exists. Choose another name.',
      error_expert_disabled: 'This custom expert is disabled. Enable it before applying the team.',
      error_custom_team_limit: 'The custom team limit has been reached. Delete an unused team first.',
      error_custom_expert_limit: 'The custom expert limit has been reached. Delete an unused expert first.',
      error_team_apply_failed: 'The team contains unavailable members. Check expert status or references; no members were written.',
      error_preset_team_immutable: 'Preset teams are read-only. Copy one to a custom team before editing.',
      error_refresh_failed: 'The list could not be refreshed. Please retry.',
      error_workspace_registry_unavailable: 'The Workspace service is unavailable. Please try again later.',
      error_storage_state_invalid: 'The project storage state is invalid. Refresh and try again.',
      error_store_closed: 'The project store is closed. Please try again later.',
      teams: 'Teams',
      openTeams: 'Open teams',
      teamsDrawerTitle: 'Teams',
      projectCount: '{count} projects',
      drawerSettings: 'Team settings',
      settingsTitle: 'Team settings',
      settingsSubtitle: 'Configure the team drawer and data refresh.',
      projectScope: 'Project scope',
      projectScopeActive: 'Active only',
      projectScopeAll: 'All projects',
      sort: 'Sort by',
      sortAttention: 'Needs attention',
      sortRecent: 'Recently updated',
      sortName: 'Project name',
      density: 'Display density',
      densityCompact: 'Compact',
      densityComfortable: 'Comfortable',
      showMetrics: 'Show task metrics',
      showMetricsHint: 'Show completion, progress, active, lead review pending, and blocked counts.',
      autoExpandFirst: 'Expand first project on open',
      autoExpandFirstHint: 'Applies each time the drawer opens; polling will not reopen a project you collapsed.',
      refreshInterval: 'Refresh interval',
      refreshManual: 'Manual',
      refreshEvery: 'Every {seconds} seconds',
      restoreDefaults: 'Restore defaults',
      settingsSaved: 'Settings saved.',
      settingsUnsaved: 'There are unsaved settings changes.',
      settingsConflict: 'Settings changed in another page. Refresh and try again.',
      loadLatestSettings: 'Load latest settings and discard local changes',
      noProjectsDrawer: 'No projects yet',
      noProjectsDrawerBody: 'Open the workbench to create your first project.',
      openWorkbench: 'Open workbench',
      membersCount: '{count} members',
      expandProject: 'Expand project',
      collapseProject: 'Collapse project',
      loadingTeams: 'Loading teams…',
      loadFailedTeams: 'Team data could not be loaded.',
      dismiss: 'Dismiss notification',
      expertsTitle: 'Expert library',
      openExperts: 'Open expert library',
      expertsSubtitle: 'Browse the Agency expert directory and add experts to projects.',
      loadingExperts: 'Loading expert library…',
      syncExperts: 'Sync experts',
      syncingExperts: 'Syncing experts…',
      expertsSynced: 'Expert directory synced.',
      actionSubmittedRefreshFailed: 'The action was submitted, but the list could not be refreshed. Please retry.',
      refreshRetried: 'The list has been refreshed.',
      expertsCount: '{count} experts',
      expertLastSynced: 'Last synced: {time}',
      expertImportVersion: 'Agency version: {version}',
      expertSearchPlaceholder: 'Search Chinese or English names, slugs, or descriptions',
      expertDivisionFilter: 'Expert division',
      allExpertDivisions: 'All divisions',
      expertSourceFilter: 'Expert source',
      expertSourceAll: 'All sources',
      expertSourceBuiltin: 'Agency built-in',
      expertSourceCustom: 'Agency custom',
      expertSourceLocalCustom: 'Local custom',
      expertStatusFilter: 'Enabled status',
      expertStatusAll: 'All statuses',
      expertStatusEnabled: 'Enabled',
      expertStatusDisabled: 'Disabled',
      expertStatusConflict: 'Name conflict',
      clearExpertFilters: 'Clear filters',
      expertResultCount: 'Showing {shown} / {total} experts',
      noExpertsTitle: 'The expert library is empty',
      noExpertsBody: 'Select “Sync experts” to import the Agency directory.',
      noExpertResultsTitle: 'No matching experts',
      noExpertResultsBody: 'Adjust the search or filters and try again.',
      expertLoadFailed: 'The expert library is unavailable. Confirm Agency Agents is enabled and retry.',
      expertEnabled: 'Agency enabled',
      expertDisabled: 'Agency disabled',
      expertDisabledHint: 'This team can still use the Chinese persona.',
      customExpertDisabledHint: 'Disabled. It cannot be added to new teams or applied; existing members are kept but cannot be dispatched.',
      expertCustom: 'Custom',
      expertConflict: 'Name conflict',
      expertAddToProject: 'Add to project',
      expertAdded: 'Added to project',
      expertSelectProject: 'Select target project',
      expertSelectProjectPlaceholder: 'Select a project',
      expertNoProjects: 'No projects yet. Create one in the workbench first.',
      expertConfirmAdd: 'Confirm add',
      expertAlreadyInProject: 'Already added',
      expertAddedSuccess: 'Expert added to the project.',
      memberSource: 'Member source',
      memberSourceManual: 'Manual member',
      memberSourceExpert: 'Agency expert',
      expertSearchLabel: 'Search experts',
      expertPickerPlaceholder: 'Enter a Chinese or English name or slug',
      expertSelectLabel: 'Select expert',
      selectExpert: 'Select an expert',
      noExpertsAvailable: 'No experts yet. Sync the expert library first.',
      noCustomExpertsAvailable: 'No custom experts yet. Create one in the expert library first.',
      selectedExpert: 'Selected expert',
      expertDivision: 'Expert division',
      settingsExpertsTab: 'Expert library',
      settingsTeamLibraryTab: 'Team library',
      openTeamLibrary: 'Open team library',
      teamLibraryTitle: 'Team library',
      teamLibrarySubtitle: 'Browse preset teams or create reusable custom teams.',
      teamFilterAll: 'All',
      teamFilterPreset: 'Presets',
      teamFilterCustom: 'Custom',
      teamSearchPlaceholder: 'Search team name or description',
      teamSortLabel: 'Sort by',
      teamSortName: 'Name',
      teamSortRecent: 'Recently updated',
      teamSortMembers: 'Member count',
      createTeam: 'Create team',
      createTeamTitle: 'Create team',
      editTeamTitle: 'Edit team',
      presetTeam: 'Preset team',
      customTeam: 'Custom team',
      teamGoal: 'Team goal',
      teamTags: 'Tags',
      teamTagsHint: 'Separate multiple tags with commas.',
      teamModelDefaults: 'Team default models',
      teamModelDefaultsHint: 'Show the full DSH model catalog. Unauthorized models cannot be selected. Leave a field empty to inherit the lead or generation-tool default.',
      modelDefaultsAuto: 'Automatic (inherit lead/tool default)',
      modelDefaultsLoading: 'Loading model catalog…',
      modelDefaultsLoadFailed: 'The model catalog could not be loaded. Saved models cannot be verified; other form fields remain editable.',
      modelDefaultsRetry: 'Retry loading models',
      modelDefaultsEmpty: 'The model catalog is empty. Only automatic defaults can be kept.',
      modelDefaultsAuthorized: 'Authorized',
      modelDefaultsUnauthorized: 'Unauthorized; enable it in Plugins → Subagent',
      modelDefaultsUnavailable: 'Unavailable',
      modelDefaultsNotInCatalog: 'Unavailable (no longer in the model catalog)',
      modelDefaultsCatalogUnavailable: 'Unavailable (model catalog failed to load)',
      modelDefaultsSavedUnavailable: 'Saved but unavailable',
      modelDefaultsSavedPending: 'Saved (verifying)',
      modelDefaultsSavedUnverified: 'Saved (catalog failed to load; unverified)',
      modelDefaultsSavedUnverifiedHint: 'The model catalog could not be loaded, so the saved model cannot be verified. Retry or choose Automatic.',
      modelDefaultsCurrentUnavailable: 'The saved model is unauthorized or unavailable. Select an authorized, available model or choose Automatic.',
      modelDefaultsSelectionUnavailable: 'One or more default models are unauthorized or unavailable. Select them again before saving.',
      modelDefaultsProviderFailures: 'Some model provider catalogs could not be loaded:',
      modelDefaultsProviderUnavailable: 'The model catalog is temporarily unavailable',
      modelDefaultsTaskOverrideHint: 'A model explicitly specified by a task takes precedence over the team default.',
      modelDefaultsSaved: 'Team default models saved.',
      modelDefaultsSaveFailed: 'Team default models could not be saved.',
      teamMembers: 'Team members',
      teamMemberCount: '{count} members',
      teamRoleSummary: 'Role summary',
      teamSkills: 'Skills',
      teamUpdatedAt: 'Updated {time}',
      teamComplete: 'Complete',
      teamIncomplete: 'Incomplete',
      applyTeam: 'Apply team',
      copyAsCustom: 'Copy as custom',
      edit: 'Edit',
      copy: 'Copy',
      delete: 'Delete',
      confirmDelete: 'Confirm delete',
      teamNamePlaceholder: 'e.g. Product engineering team',
      teamDescriptionPlaceholder: 'Describe when this team should be used',
      teamGoalPlaceholder: 'Describe the outcome this team should achieve',
      teamTagsPlaceholder: 'e.g. product, engineering, delivery',
      teamMemberSource: 'Member source',
      memberSourceCustomExpert: 'Custom expert',
      memberDuty: 'Duty',
      suggestedLead: 'Suggested lead',
      suggestedLeadHint: 'Can prefill the lead name when creating a project; never changes an existing project.',
      moveMemberUp: 'Move up',
      moveMemberDown: 'Move down',
      removeMember: 'Remove',
      addTeamMember: 'Add member',
      teamAtLeastOneMember: 'A team needs at least one member.',
      teamDuplicateExpert: 'The same expert cannot be added twice.',
      teamNameRequired: 'Enter a team name.',
      teamGoalRequired: 'Enter a team goal.',
      teamMemberNameRequired: 'Manual members need a name.',
      teamMemberExpertRequired: 'Select a valid expert.',
      teamConflictTitle: 'This team changed in another operation',
      teamConflictBody: 'Your local draft is preserved. Load the latest version and merge your edits, or copy anything you need first.',
      loadLatestTeam: 'Load latest and discard local changes',
      teamCreated: 'Team created.',
      teamUpdated: 'Team updated.',
      teamDeleted: 'Team deleted.',
      teamCopied: 'Copied into a custom team draft.',
      teamDeleteConfirm: 'Delete team “{name}”? This cannot be undone.',
      dataUpdatedRetry: 'This item changed in another operation. Refresh and retry.',
      teamEmptyTitle: 'The team library is empty',
      teamEmptyBody: 'Start from a preset team or create your own custom team.',
      noTeamsTitle: 'No matching teams',
      noTeamsBody: 'Adjust the filter and try again.',
      teamLoadFailed: 'The team library could not be loaded. Please try again later.',
      teamLibraryCount: '{preset} presets · {custom} custom',
      teamMemberManual: 'Manual member',
      teamMemberAgency: 'Agency expert',
      teamMemberCustom: 'Custom expert',
      teamMemberMissing: 'Expert unavailable',
      teamMemberUnnamed: 'Unnamed member',
      viewMembers: 'View members',
      viewAllMembers: 'View all',
      teamPreviewTitle: 'Team members',
      teamPreviewEmpty: 'No members to preview.',
      teamMemberDivision: 'Division',
      teamMemberAvailable: 'Available',
      teamMemberUnavailable: 'Unavailable',
      applyTeamTitle: 'Apply team',
      applyTeamHint: 'Only missing members are added. Existing members, the lead, and tasks are not changed. If a member is unavailable, nothing is written.',
      applyTeamInvalidWarning: 'This team contains unavailable members, so nothing will be applied. Fix the members in the team library and retry.',
      selectTeam: 'Select team',
      selectTeamPlaceholder: 'Select a team',
      noTeamsAvailable: 'No teams are available. Create one in the team library first.',
      teamPreview: 'Member preview',
      previewAdded: 'Will be added',
      previewUnchanged: 'Already present',
      previewSkipped: 'Will be skipped',
      previewFailed: 'Cannot apply',
      applyTeamConfirm: 'Confirm apply',
      applyingTeam: 'Applying team…',
      teamApplied: 'Team applied.',
      applyResultAdded: '{count} added',
      applyResultUnchanged: '{count} unchanged',
      applyResultSkipped: '{count} skipped',
      applyResultFailed: '{count} failed',
      applyResultTitle: 'Apply result',
      applyResultItemAdded: 'Added',
      applyResultItemUnchanged: 'Unchanged',
      applyResultItemSkipped: 'Skipped',
      applyResultItemFailed: 'Failed',
      applyResultReason: 'Reason',
      applyReasonDuplicate: 'Duplicate member identity in team',
      applyReasonReused: 'Existing member reused',
      applyReasonUnknown: 'No detailed reason was returned. Refresh and retry.',
      applyResultNoChanges: 'There are no members to add.',
      createProjectTeam: 'Apply team (optional)',
      createProjectTeamHint: 'Team members are created automatically. An empty goal or lead can be prefilled.',
      createProjectTeamNone: 'No team',
      createProjectMembersPreview: 'Team member preview',
      createProjectTeamMemberCount: '{count} members will be created',
      projectTeam: 'Team',
      noTeam: 'No team',
      customExpertCreate: 'New custom expert',
      customExpertEditTitle: 'Edit custom expert',
      customExpertCreateTitle: 'New custom expert',
      customExpertPersona: 'Persona prompt',
      customExpertPersonaHint: 'Describe the expert’s reasoning, boundaries, and output style.',
      customExpertEmoji: 'Icon',
      customExpertIconAuto: 'Automatic (default robot icon)',
      customExpertIconPreview: 'Avatar preview',
      customExpertIconHint: 'Automatic mode uses the default robot icon, or choose a common emoji.',
      customExpertIdentitySection: 'Basic information',
      customExpertClassificationSection: 'Role & division',
      customExpertBehaviorSection: 'Capabilities & persona',
      customExpertStatusSection: 'Status',
      customExpertNameEn: 'English name',
      customExpertDivisionZh: 'Division name',
      customExpertEnabled: 'Enable expert',
      customExpertEnabledHint: 'Disabled experts remain in the library but are hidden from new team selections.',
      customExpertCreated: 'Custom expert created.',
      customExpertUpdated: 'Custom expert updated.',
      customExpertDeleted: 'Custom expert deleted.',
      customExpertStatusUpdated: 'Expert status updated.',
      customExpertDeleteConfirm: 'Delete custom expert “{name}”?',
      customExpertDeleteReferenced: 'This custom expert is still referenced by a team. Remove it from those teams before deleting.',
      customExpertRequired: 'Enter a name and persona prompt.',
      customExpertConflictTitle: 'This custom expert changed in another operation',
      customExpertConflictBody: 'Your local draft is preserved. Load the latest version and merge your edits.',
      loadLatestCustomExpert: 'Load latest and discard local changes',
      discardChangesTitle: 'Discard unsaved changes?',
      discardChangesBody: 'Your current edits have not been saved and will be lost.',
      continueEditing: 'Keep editing',
      discardChanges: 'Discard changes',
      enableExpert: 'Enable',
      disableExpert: 'Disable',
    };

    const stylesheet = `
.at-root{box-sizing:border-box;height:100%;min-height:100%;width:100%;padding:clamp(16px,3vw,32px);overflow-y:auto;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;line-height:1.5;font-size:13px}
.at-root *,.at-root *::before,.at-root *::after{box-sizing:border-box}
.at-shell{max-width:1480px;margin:0 auto}
.at-header{display:flex;align-items:flex-start;justify-content:space-between;gap:20px;margin-bottom:24px}
.at-heading{min-width:0}
.at-eyebrow{margin:0 0 6px;color:var(--dsw-alias-brand-primary);font-size:11px;font-weight:700;letter-spacing:.09em;text-transform:uppercase}
.at-title{margin:0;font-size:clamp(22px,3vw,30px);font-weight:650;line-height:1.25;letter-spacing:-.02em}
.at-subtitle{margin:8px 0 0;max-width:720px;color:var(--dsw-alias-label-secondary);font-size:13px}
.at-header-actions{display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:8px;flex-shrink:0}
.at-meta{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin:-8px 0 18px;color:var(--dsw-alias-label-secondary);font-size:12px}
.at-notice{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin:0 0 18px;padding:11px 13px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1);overflow-wrap:anywhere}
.at-notice-error{border-color:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary)}
.at-notice-success{border-color:var(--dsw-alias-state-success-primary);color:var(--dsw-alias-state-success-primary)}
.at-notice p{margin:0}
.at-native-state-warning{flex-wrap:wrap;margin:0 0 18px;border-color:var(--dsw-alias-state-warn-primary);color:var(--dsw-alias-state-warn-primary);font-size:12px}
.at-native-state-warning-copy{flex:1 1 180px;min-width:0}
.at-native-state-warning .at-button{flex:0 0 auto;max-width:100%;white-space:normal}
.at-project-card>.at-native-state-warning{margin:12px 0 0}
.at-drawer-project>.at-native-state-warning{margin:0 12px 12px}
.at-drawer-comfortable .at-drawer-project>.at-native-state-warning{margin:0 15px 15px}
.at-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:10px;margin-bottom:26px}
.at-stat{min-width:0;padding:14px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1)}
.at-stat-label{margin:0 0 6px;color:var(--dsw-alias-label-secondary);font-size:12px}
.at-stat-value{margin:0;font-size:24px;font-weight:650;line-height:1.2;font-variant-numeric:tabular-nums}
.at-section-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 0 12px}
.at-section-title{margin:0;font-size:16px;font-weight:650}
.at-projects{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:14px}
.at-project-card{display:flex;flex-direction:column;min-width:0;padding:18px;border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-alias-bg-layer-1)}
.at-project-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}
.at-project-name{margin:0;font-size:16px;font-weight:650;overflow-wrap:anywhere}
.at-link-button{padding:0;border:0;background:transparent;color:var(--dsw-alias-brand-primary);font:inherit;font-weight:650;text-align:left;cursor:pointer;overflow-wrap:anywhere}
.at-link-button:hover{text-decoration:underline}
.at-project-goal{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;margin:10px 0 14px;color:var(--dsw-alias-label-secondary);white-space:pre-wrap;overflow-wrap:anywhere}
.at-progress-label{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;color:var(--dsw-alias-label-secondary);font-size:12px}
.at-progress{height:6px;overflow:hidden;border-radius:999px;background:var(--dsw-alias-bg-layer-2)}
.at-progress-bar{height:100%;border-radius:inherit;background:var(--dsw-alias-brand-primary);transition:width .2s ease}
.at-project-meta{display:grid;gap:7px;margin:16px 0 0;padding:14px 0 0;border-top:1px solid var(--dsw-alias-border-l1);font-size:12px}
.at-meta-row{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;min-width:0}
.at-meta-label{flex-shrink:0;color:var(--dsw-alias-label-secondary)}
.at-meta-value{min-width:0;text-align:right;overflow-wrap:anywhere}
.at-project-footer{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:auto;padding-top:16px}
.at-project-footer-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px}
.at-project-delete-hint{margin:8px 0 0;color:var(--dsw-alias-state-error-primary);font-size:11px;text-align:right;overflow-wrap:anywhere}
.at-detail-delete-hint{margin:-8px 0 18px;text-align:left}
.at-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;min-height:260px;padding:32px;border:1px dashed var(--dsw-alias-border-l2);border-radius:14px;background:var(--dsw-alias-bg-layer-1);text-align:center}
.at-empty-title{margin:0;font-size:17px;font-weight:650}
.at-empty-body{max-width:460px;margin:0 0 8px;color:var(--dsw-alias-label-secondary)}
.at-empty-actions{display:flex;flex-wrap:wrap;justify-content:center;gap:8px}
.at-button{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:34px;padding:6px 13px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-weight:550;line-height:1.3;cursor:pointer;white-space:nowrap}
.at-button:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2)}
.at-button-primary{border-color:var(--dsw-alias-brand-primary);background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base)}
.at-button-primary:hover:not(:disabled){background:var(--dsw-alias-brand-primary);filter:brightness(1.08)}
.at-button-danger{border-color:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary)}
.at-button-small{min-height:32px;padding:4px 10px;font-size:12px}
.at-button:disabled{opacity:.55;cursor:not-allowed}
.at-root button:focus-visible,.at-root input:focus-visible,.at-root select:focus-visible,.at-root textarea:focus-visible,.at-root a:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.at-badge{display:inline-flex;align-items:center;max-width:100%;padding:3px 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:11px;font-weight:600;line-height:1.4;white-space:nowrap;overflow-wrap:anywhere}
.at-badge-success{border-color:var(--dsw-alias-state-success-primary);color:var(--dsw-alias-state-success-primary)}
.at-badge-warn{border-color:var(--dsw-alias-state-warn-primary);color:var(--dsw-alias-state-warn-primary)}
.at-badge-error{border-color:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary)}
.at-badge-brand{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary)}
.at-back{margin-bottom:16px}
.at-detail-header{display:flex;align-items:flex-start;justify-content:space-between;gap:18px;margin-bottom:18px}
.at-detail-title{margin:0;font-size:clamp(21px,3vw,28px);font-weight:650;overflow-wrap:anywhere}
.at-detail-badges{display:flex;flex-wrap:wrap;gap:7px;margin-top:9px}
.at-detail-actions{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;flex-shrink:0}
.at-task-session{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px}
.at-task-session-copy{flex:1 1 280px;min-width:0}
.at-task-session-title{margin:0;color:var(--dsw-alias-label-primary);font-weight:600;overflow-wrap:anywhere}
.at-task-session .at-button{flex-shrink:0}
.at-panel{padding:18px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1)}
.at-panel+.at-panel{margin-top:14px}
.at-panel-title{margin:0 0 12px;font-size:14px;font-weight:650}
.at-project-stats{margin-bottom:22px}
.at-project-stats .at-stats{gap:10px;margin-bottom:14px}
.at-project-tabs{display:flex;gap:4px;margin:0 0 18px;padding:0 2px 8px;border-bottom:1px solid var(--dsw-alias-border-l1);overflow-x:auto;scrollbar-width:thin}
.at-project-tab{flex:0 0 auto;min-height:38px;padding:8px 14px;border:0;border-bottom:2px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-weight:600;cursor:pointer;white-space:nowrap}
.at-project-tab:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.at-project-tab[aria-selected="true"]{border-bottom-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary)}
.at-project-tabpanel{min-width:0}
.at-project-tabpanel[hidden]{display:none}
.at-project-report{min-width:0;margin-bottom:14px}
.at-report-head{display:flex;align-items:center;justify-content:space-between;gap:10px;min-width:0}
.at-report-head .at-panel-title{margin-bottom:0}
.at-report-summary{margin:12px 0 0;color:var(--dsw-alias-label-primary);white-space:pre-wrap;overflow-wrap:anywhere}
.at-report-section{min-width:0;margin-top:14px}
.at-report-label{margin:0 0 6px;color:var(--dsw-alias-label-secondary);font-size:11px;font-weight:650}
.at-report-label-risk{color:var(--dsw-alias-state-error-primary)}
.at-report-list{display:grid;gap:5px;min-width:0;margin:0;padding-left:18px}
.at-report-list li{min-width:0;white-space:pre-wrap;overflow-wrap:anywhere}
.at-report-updated{margin:14px 0 0;color:var(--dsw-alias-label-secondary);font-size:11px}
.at-report-empty{margin:12px 0 0}
.at-manual-intervention{min-width:0;margin:0 0 14px;padding:0;overflow:hidden}
.at-manual-intervention>summary{min-height:44px;padding:12px 16px;color:var(--dsw-alias-label-primary);font-weight:650;cursor:pointer;list-style-position:inside}
.at-manual-intervention>summary:hover{background:var(--dsw-alias-bg-layer-2)}
.at-manual-intervention>summary:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}
.at-manual-intervention-body{display:grid;gap:14px;min-width:0;padding:0 16px 16px;border-top:1px solid var(--dsw-alias-border-l1)}
.at-manual-intervention-hint{margin:12px 0 0}
.at-manual-section{min-width:0;margin-top:14px;padding-top:14px;border-top:1px solid var(--dsw-alias-border-l1)}
.at-manual-section-title{margin:0 0 12px;font-size:13px;font-weight:650}
.at-manual-actions{display:flex;flex-wrap:wrap;gap:8px}
.at-criterion-marker{flex:0 0 18px;width:18px;color:var(--dsw-alias-label-secondary);font-weight:700;text-align:center}
.at-criterion-marker-done{color:var(--dsw-alias-state-success-primary)}
.at-readonly-value{min-width:0;white-space:pre-wrap;overflow-wrap:anywhere}
    .at-timeline{display:grid;gap:14px;min-width:0}
    .at-timeline-summary{padding:14px 16px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1)}
    .at-timeline-summary .at-panel-title{margin-bottom:10px}
    .at-timeline-metrics{display:flex;flex-wrap:wrap;gap:7px 16px;color:var(--dsw-alias-label-secondary);font-size:12px}
    .at-timeline-metric{min-width:0;font-variant-numeric:tabular-nums}
    .at-timeline-metric strong{margin-left:5px;color:var(--dsw-alias-label-primary);font-weight:650}
    .at-timeline-hint{margin:10px 0 0;color:var(--dsw-alias-label-secondary);font-size:12px}
    .at-timeline-hint-warn{color:var(--dsw-alias-state-error-primary)}
    .at-timeline-hint-ok{color:var(--dsw-alias-state-success-primary)}
    .at-timeline-legend{display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:10px;color:var(--dsw-alias-label-secondary);font-size:11px}
    .at-timeline-legend-item{display:inline-flex;align-items:center;gap:5px;min-width:0}
    .at-timeline-legend-dot{width:8px;height:8px;border-radius:50%;background:currentColor}
    .at-timeline-order-hint{margin:0;color:var(--dsw-alias-label-secondary);font-size:11px}
    .at-timeline-scroll{overflow-x:auto;padding:2px 2px 12px}
    .at-timeline-list{display:grid;gap:10px;min-width:var(--at-timeline-min-width,520px);margin:0;padding:0;list-style:none}
    .at-timeline-row{min-width:0}
    .at-timeline-item{display:flex;width:100%;min-width:0;padding:0;border:0;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;text-align:left;cursor:pointer}
    .at-timeline-graph{position:relative;flex:0 0 auto;align-self:stretch;min-height:132px}
    .at-timeline-trunk{position:absolute;left:16px;top:0;bottom:0;width:2px;transform:translateX(-1px);background:var(--dsw-alias-border-l2)}
    .at-timeline-trunk-first{top:50%}
    .at-timeline-trunk-last{bottom:50%}
    .at-timeline-trunk-only{display:none}
    .at-timeline-lane{position:absolute;width:2px;transform:translateX(-1px);background:var(--dsw-alias-border-l2)}
    .at-timeline-lane-source{top:50%;bottom:0;border-radius:8px 0 0 0}
    .at-timeline-lane-target{top:0;bottom:50%;border-radius:0 0 0 8px}
    .at-timeline-lane-middle{top:0;bottom:0}
    .at-timeline-lane-blocked{background:var(--dsw-alias-state-error-primary)}
    .at-timeline-branch{position:absolute;top:50%;height:2px;transform:translateY(-1px);background:var(--dsw-alias-border-l2)}
    .at-timeline-branch-blocked{background:var(--dsw-alias-state-error-primary)}
    .at-timeline-branch-dot{position:absolute;top:50%;width:6px;height:6px;transform:translate(-50%,-50%);border-radius:50%;background:var(--dsw-alias-brand-primary)}
    .at-timeline-branch-dot-blocked{background:var(--dsw-alias-state-error-primary)}
    .at-timeline-mobile-branch{display:none;position:absolute;left:28px;top:50%;width:9px;height:2px;transform:translateY(-1px);background:var(--dsw-alias-border-l2)}
    .at-timeline-node{position:absolute;left:16px;top:50%;z-index:2;display:flex;align-items:center;justify-content:center;width:28px;height:28px;transform:translate(-50%,-50%);border:2px solid var(--dsw-alias-label-secondary);border-radius:50%;background:var(--dsw-alias-bg-layer-1);box-shadow:0 0 0 4px var(--dsw-alias-bg-layer-1);font-size:12px;font-weight:750;line-height:1}
    .at-timeline-node-done,.at-timeline-legend-done{color:var(--dsw-alias-state-success-primary)}
    .at-timeline-node-review,.at-timeline-legend-review{color:var(--dsw-alias-state-warn-primary)}
    .at-timeline-node-blocked,.at-timeline-legend-blocked{color:var(--dsw-alias-state-error-primary)}
    .at-timeline-node-in_progress,.at-timeline-legend-in_progress{color:var(--dsw-alias-brand-primary)}
    .at-timeline-node-ready,.at-timeline-legend-ready{color:var(--dsw-alias-state-idle-primary)}
    .at-timeline-node-backlog,.at-timeline-legend-backlog,.at-timeline-node-other,.at-timeline-legend-other{color:var(--dsw-alias-label-secondary)}
    .at-timeline-node-done{border-color:var(--dsw-alias-state-success-primary);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 14%,var(--dsw-alias-bg-layer-1))}
    .at-timeline-node-review{border-color:var(--dsw-alias-state-warn-primary);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 14%,var(--dsw-alias-bg-layer-1))}
    .at-timeline-node-blocked{border-color:var(--dsw-alias-state-error-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 14%,var(--dsw-alias-bg-layer-1))}
    .at-timeline-node-in_progress{border-color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 14%,var(--dsw-alias-bg-layer-1))}
    .at-timeline-node-ready{border-color:var(--dsw-alias-state-idle-primary);background:color-mix(in srgb,var(--dsw-alias-state-idle-primary) 14%,var(--dsw-alias-bg-layer-1))}
    .at-timeline-card{display:flex;flex:1;flex-direction:column;min-width:0;margin-left:10px;padding:14px 16px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1);transition:border-color .15s ease}
    .at-timeline-item:hover .at-timeline-card,.at-timeline-item:focus-visible .at-timeline-card{border-color:var(--dsw-alias-brand-primary)}
    .at-timeline-card-blocked{border-color:var(--dsw-alias-state-error-primary)}
    .at-timeline-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;min-width:0}
    .at-timeline-copy{flex:1;min-width:0}
    .at-timeline-title-row{display:flex;flex-wrap:wrap;align-items:baseline;gap:5px 10px;min-width:0}
    .at-timeline-title{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;min-width:0;max-width:100%;margin:0;font-size:14px;font-weight:650;line-height:1.4;overflow-wrap:anywhere}
    .at-timeline-id{flex:0 0 auto;max-width:100%;color:var(--dsw-alias-label-secondary);font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:11px;overflow-wrap:anywhere}
    .at-timeline-badges{display:flex;flex:0 0 auto;flex-wrap:wrap;justify-content:flex-end;gap:6px;max-width:100%}
    .at-timeline-meta{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr));gap:8px 14px;margin-top:12px;color:var(--dsw-alias-label-secondary);font-size:11px}
    .at-timeline-meta-item{display:flex;flex-direction:column;gap:2px;min-width:0}
    .at-timeline-meta-value{min-width:0;color:var(--dsw-alias-label-primary);font-weight:550;overflow-wrap:anywhere}
    .at-timeline-card-foot{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:auto;padding-top:12px}
    .at-timeline-acceptance{display:flex;align-items:center;gap:8px;min-width:0;color:var(--dsw-alias-label-secondary);font-size:11px}
    .at-timeline-progress{width:112px;max-width:32vw;height:5px;overflow:hidden;border-radius:999px;background:var(--dsw-alias-bg-layer-2)}
    .at-timeline-progress-bar{height:100%;border-radius:inherit;background:var(--dsw-alias-brand-primary)}
    .at-timeline-open{flex:0 0 auto;color:var(--dsw-alias-brand-primary);font-size:11px;font-weight:600}
    @media(max-width:680px){.at-timeline-list{min-width:0}.at-timeline-graph{width:42px!important;min-height:158px}.at-timeline-trunk{left:14px}.at-timeline-node{left:14px;width:24px;height:24px;font-size:11px}.at-timeline-lane,.at-timeline-branch,.at-timeline-branch-dot{display:none}.at-timeline-mobile-branch{display:block}.at-timeline-card{margin-left:4px;padding:12px}.at-timeline-card-head{flex-direction:column;gap:8px}.at-timeline-badges{justify-content:flex-start}.at-timeline-meta{grid-template-columns:repeat(2,minmax(0,1fr))}.at-timeline-card-foot{align-items:flex-start;flex-direction:column;gap:8px}.at-timeline-open{display:none}}
    @media(max-width:420px){.at-timeline-meta{grid-template-columns:minmax(0,1fr)}.at-timeline-progress{max-width:42vw}}
.at-route-panel-error{border-color:var(--dsw-alias-state-error-primary)}
.at-route-status{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}
.at-route-error{margin:0 0 12px;color:var(--dsw-alias-state-error-primary);font-size:12px}
.at-route-meta{display:grid;gap:8px;margin:0}
.at-project-summary{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(260px,1fr);gap:14px;margin-bottom:22px}
.at-auto-advance-panel{grid-column:1/-1;margin-top:0}
.at-auto-advance-panel .at-settings-error{margin-top:12px}
.at-description{margin:0;color:var(--dsw-alias-label-secondary);white-space:pre-wrap;overflow-wrap:anywhere}
.at-directory{margin:10px 0 0;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:12px;overflow-wrap:anywhere}
.at-project-directory-head{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-top:18px}
.at-project-directory-head .at-panel-title{margin:0}
.at-project-directory-hint{margin:8px 0 0;color:var(--dsw-alias-label-secondary);font-size:12px}
.at-migration-notice{display:flex;align-items:flex-start;justify-content:space-between;flex-wrap:wrap;gap:10px 14px;margin:0 0 18px;padding:11px 13px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1);font-size:12px;overflow-wrap:anywhere}
.at-migration-notice-copy{flex:1 1 260px;min-width:0}
.at-migration-notice-copy p{margin:0}
.at-migration-notice-copy p+p{margin-top:4px;color:var(--dsw-alias-label-secondary)}
.at-migration-notice .at-button{flex:0 0 auto;max-width:100%;white-space:normal}
.at-project-card>.at-migration-notice{margin:12px 0 0}
.at-drawer-project>.at-migration-notice{margin:0 12px 12px}
.at-lead-row{display:flex;align-items:center;justify-content:space-between;gap:12px}
.at-lead-name{font-weight:650;overflow-wrap:anywhere}
.at-lead-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}
.at-members{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:10px}
.at-members-head{flex-wrap:wrap}
.at-members-heading{display:flex;align-items:center;flex:1 1 180px;flex-wrap:wrap;gap:6px 10px;min-width:0}
.at-members-summary{color:var(--dsw-alias-label-secondary);font-size:12px;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.at-members-testing{margin:-4px 0 12px;color:var(--dsw-alias-brand-primary);font-size:12px;font-weight:600;overflow-wrap:anywhere}
.at-member{display:flex;align-items:flex-start;gap:10px;min-width:0;padding:12px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-2)}
.at-member-copy{min-width:0;flex:1}
.at-avatar{display:flex;align-items:center;justify-content:center;flex-shrink:0;width:30px;height:30px;border-radius:50%;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-brand-primary);font-size:12px;font-weight:700}
.at-member-heading{display:flex;flex-wrap:wrap;align-items:flex-start;justify-content:space-between;gap:8px;min-width:0}
.at-member-heading .at-badge{flex-shrink:0}
.at-member-name{font-weight:600;overflow-wrap:anywhere}
    .at-member-detail{margin-top:2px;color:var(--dsw-alias-label-secondary);font-size:12px;overflow-wrap:anywhere}
.at-member-detail-badges{display:flex;flex-wrap:wrap;gap:5px;margin-top:2px}
.at-member-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.at-member-actions .at-button{max-width:100%}
.at-member-docpath{display:flex;align-items:baseline;flex-wrap:wrap;gap:0 4px;min-width:0;margin-top:8px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.5;overflow-wrap:anywhere}
.at-docpath{min-width:0;max-width:100%;margin:0;padding:1px 5px;border-radius:5px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:11px;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word}
.at-member-task{margin-top:8px;color:var(--dsw-alias-label-secondary);font-size:12px;overflow-wrap:anywhere}
.at-member-persona{min-width:0;margin-top:8px;border-top:1px solid var(--dsw-alias-border-l1);padding-top:7px}
.at-member-persona summary{min-height:32px;color:var(--dsw-alias-brand-primary);font-size:11px;font-weight:600;cursor:pointer;list-style-position:inside}
.at-member-persona summary:hover{text-decoration:underline}
.at-member-persona summary:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.at-member-persona pre{max-height:240px;margin:7px 0 0;padding:9px;overflow:auto;border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font:inherit;font-size:11px;white-space:pre-wrap;overflow-wrap:anywhere}
.at-board-wrap{overflow-x:auto;padding-bottom:10px}
.at-board{display:grid;grid-template-columns:repeat(7,minmax(235px,1fr));gap:12px;min-width:1690px;align-items:start}
.at-column{min-width:0;padding:10px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1)}
.at-column-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:2px 2px 10px}
.at-column-title{font-size:12px;font-weight:650}
.at-column-count{color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.at-column-body{display:grid;gap:9px;min-height:90px}
.at-task-card{display:block;width:100%;min-width:0;padding:12px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;text-align:left}
.at-task-card-button{display:block;width:100%;padding:0;border:0;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer}
.at-task-card:hover{border-color:var(--dsw-alias-border-l2)}
.at-task-card-top{display:flex;align-items:flex-start;justify-content:space-between;gap:8px}
.at-task-card-badges{display:flex;flex-shrink:0;flex-wrap:wrap;justify-content:flex-end;gap:5px}
.at-task-title{display:block;margin:0;font-size:13px;font-weight:650;line-height:1.45;overflow-wrap:anywhere}
.at-task-meta{display:grid;gap:6px;margin-top:12px;color:var(--dsw-alias-label-secondary);font-size:11px}
.at-task-meta-row{display:flex;align-items:flex-start;justify-content:space-between;gap:8px}
.at-task-meta-value{min-width:0;text-align:right;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}
.at-route-value-error{color:var(--dsw-alias-state-error-primary)}
.at-route-value-success{color:var(--dsw-alias-state-success-primary)}
.at-task-time{display:block;margin-top:10px;padding-top:8px;border-top:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);font-size:11px}
.at-column-empty{padding:18px 8px;color:var(--dsw-alias-label-secondary);font-size:12px;text-align:center}
.at-detail-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(280px,360px);gap:14px;align-items:start}
.at-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.at-field{display:flex;flex-direction:column;gap:6px;min-width:0}
.at-field-full{grid-column:1/-1}
.at-label{color:var(--dsw-alias-label-primary);font-size:12px;font-weight:600}
.at-optional{color:var(--dsw-alias-label-secondary);font-weight:400}
.at-input,.at-select,.at-textarea{width:100%;min-width:0;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;line-height:1.5;padding:8px 10px}
.at-textarea{min-height:92px;resize:vertical}
.at-input::placeholder,.at-textarea::placeholder{color:var(--dsw-alias-label-secondary);opacity:.75}
.at-input:disabled,.at-select:disabled,.at-textarea:disabled{opacity:.6;cursor:not-allowed}
.at-hint{margin:0;color:var(--dsw-alias-label-secondary);font-size:11px}
.at-field-error{margin:0;color:var(--dsw-alias-state-error-primary);font-size:11px}
.at-model-defaults{min-width:0;margin:18px 0 0;padding:14px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-2)}
.at-model-defaults-legend{padding:0;color:var(--dsw-alias-label-primary);font-size:13px;font-weight:650}
.at-model-defaults-hint{margin:6px 0 0;color:var(--dsw-alias-label-secondary);font-size:11px}
.at-model-defaults-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:12px;margin-top:12px}
.at-model-defaults-status{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin:10px 0 0;color:var(--dsw-alias-label-secondary);font-size:12px}
.at-model-defaults-error{margin:10px 0 0;padding:9px 10px;border:1px solid var(--dsw-alias-state-error-primary);border-radius:8px;color:var(--dsw-alias-state-error-primary);font-size:12px;overflow-wrap:anywhere}
.at-model-defaults-footer{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-top:14px;padding-top:12px;border-top:1px solid var(--dsw-alias-border-l1)}
.at-model-defaults-message{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px;overflow-wrap:anywhere}
.at-model-defaults-message-success{color:var(--dsw-alias-state-success-primary)}
.at-model-defaults-message-error{color:var(--dsw-alias-state-error-primary)}
.at-conflict{display:flex;align-items:flex-start;justify-content:space-between;gap:14px;margin:0 0 16px;padding:13px 14px;border:1px solid var(--dsw-alias-state-warn-primary);border-radius:10px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-state-warn-primary)}
.at-conflict-title{margin:0;font-weight:650}
.at-conflict-body{margin:4px 0 0;color:var(--dsw-alias-label-secondary)}
.at-form-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;margin-top:18px;padding-top:14px;border-top:1px solid var(--dsw-alias-border-l1)}
.at-checklist{display:grid;gap:8px;margin:0;padding:0;list-style:none}
.at-check-item{display:flex;align-items:flex-start;gap:9px;padding:9px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-2);overflow-wrap:anywhere}
.at-check-item input{flex-shrink:0;width:16px;height:16px;margin:2px 0 0;accent-color:var(--dsw-alias-brand-primary)}
.at-check-item-done{color:var(--dsw-alias-label-secondary)}
.at-chip-list{display:flex;flex-wrap:wrap;gap:7px;margin:0;padding:0;list-style:none}
.at-chip{max-width:100%;padding:5px 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-2);font-size:12px;overflow-wrap:anywhere}
.at-evidence{display:grid;gap:9px;margin:0;padding:0;list-style:none}
.at-evidence-item{padding:10px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-2)}
.at-evidence-value{margin-top:4px;white-space:pre-wrap;overflow-wrap:anywhere}
.at-feedback{padding:12px;border-left:3px solid var(--dsw-alias-state-warn-primary);background:var(--dsw-alias-bg-layer-2);white-space:pre-wrap;overflow-wrap:anywhere}
.at-timeline{display:grid;gap:0;margin:0;padding:0;list-style:none}
.at-activity{position:relative;padding:0 0 16px 18px;border-left:1px solid var(--dsw-alias-border-l1);overflow-wrap:anywhere}
.at-activity:last-child{padding-bottom:0}
.at-activity::before{content:"";position:absolute;left:-4px;top:5px;width:7px;height:7px;border-radius:50%;background:var(--dsw-alias-brand-primary)}
.at-activity-head{display:flex;flex-wrap:wrap;gap:6px 10px;color:var(--dsw-alias-label-secondary);font-size:11px}
.at-activity-actor{color:var(--dsw-alias-label-primary);font-weight:600}
.at-activity-message{margin-top:3px;white-space:pre-wrap}
.at-dialog-backdrop,.at-drawer-backdrop,.at-migration-dialog-backdrop{background:transparent;backdrop-filter:none}
.at-dialog,.at-drawer{--at-surface:var(--dsw-alias-bg-layer-1,var(--dsw-alias-bg-base));box-sizing:border-box;overscroll-behavior:contain;background:var(--at-surface);color:var(--dsw-alias-label-primary,var(--dsw-alias-label-secondary));border:1px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l1));box-shadow:0 0 0 1px color-mix(in srgb,var(--dsw-alias-label-primary,var(--dsw-alias-label-secondary)) 6%,transparent),0 16px 44px color-mix(in srgb,var(--dsw-alias-state-idle-primary,var(--dsw-alias-brand-primary)) 22%,transparent)}
.at-dialog-backdrop{position:fixed;inset:0;z-index:2000;display:flex;align-items:center;justify-content:center;padding:20px;overflow-y:auto}
.at-dialog{width:min(580px,100%);max-height:calc(100vh - 40px);overflow-y:auto;padding:22px;border-radius:14px;font:inherit}
.at-dialog-backdrop.at-expert-dialog-backdrop{padding:12px}
.at-dialog.at-expert-dialog{width:min(760px,calc(100vw - 24px))}
.at-dialog.at-import-dialog{width:min(880px,calc(100vw - 40px));max-height:85vh}
.at-dialog.at-migration-dialog{width:min(760px,calc(100vw - 40px));max-height:90vh}
.at-import-dialog-backdrop{padding:20px}
.at-migration-dialog-backdrop{padding:20px}
.at-dialog button:focus-visible,.at-dialog input:focus-visible,.at-dialog select:focus-visible,.at-dialog textarea:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.at-dialog-head{display:flex;align-items:flex-start;justify-content:space-between;gap:14px;margin-bottom:18px}
.at-dialog-title{margin:0;font-size:18px;font-weight:650}
.at-icon-button{display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;width:32px;height:32px;padding:0;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:18px;line-height:1;cursor:pointer}
.at-icon-button:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.at-close-button{width:44px;height:44px;min-width:44px;min-height:44px}
.at-close-button:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.at-dialog-error{margin:0 0 14px;padding:10px 12px;border:1px solid var(--dsw-alias-state-error-primary);border-radius:8px;color:var(--dsw-alias-state-error-primary);white-space:pre-wrap;overflow-wrap:anywhere}
.at-dialog-footer{position:sticky;bottom:-22px;z-index:4;margin-top:18px;padding:14px 0 4px;border-top:1px solid var(--dsw-alias-border-l1);background:var(--at-surface)}
.at-dialog-footer .at-form-actions{margin-top:10px;padding-top:0;border-top:0}
.at-form-error{position:sticky;bottom:88px;z-index:5;margin:0 0 10px;padding:11px 12px;background:var(--at-surface);box-shadow:0 6px 18px color-mix(in srgb,var(--dsw-alias-bg-base) 18%,transparent);scroll-margin-bottom:96px}
.at-import-intro{margin:0 0 14px;color:var(--dsw-alias-label-secondary)}
.at-import-tabs{display:flex;gap:6px;margin-bottom:14px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.at-import-tab{min-height:36px;padding:7px 12px;border:0;border-bottom:2px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-weight:600;cursor:pointer}
.at-import-tab:hover{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2)}
.at-import-tab[aria-selected="true"]{border-bottom-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary)}
.at-import-toolbar{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;margin-bottom:10px}
.at-import-search{position:relative;display:block;min-width:0}
.at-import-search input{padding-left:32px}
.at-import-search-icon{position:absolute;left:10px;top:50%;transform:translateY(-50%);color:var(--dsw-alias-label-secondary);pointer-events:none}
.at-import-filter-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:6px}
.at-import-filter{min-height:32px;padding:4px 9px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;cursor:pointer}
.at-import-filter:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.at-import-filter[aria-pressed="true"]{border-color:var(--dsw-alias-brand-primary);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-brand-primary)}
.at-import-selection-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 12px;margin-bottom:10px;padding:9px 11px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-1);font-size:12px}
.at-import-selection-toggle{display:inline-flex;align-items:center;gap:8px;min-width:0;color:var(--dsw-alias-label-primary);font-weight:600;cursor:pointer}
.at-import-selection-toggle input,.at-import-options input{flex-shrink:0;width:16px;height:16px;margin:0;accent-color:var(--dsw-alias-brand-primary)}
.at-import-selection-count{color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.at-import-selection-copy{display:grid;gap:3px;min-width:0}
.at-import-selection-limit{color:var(--dsw-alias-state-warn-primary);font-size:11px}
.at-import-footer{position:sticky;bottom:-22px;z-index:3;padding-bottom:4px;background:var(--at-surface)}
.at-import-list{display:grid;gap:8px;max-height:min(42vh,420px);overflow-y:auto;padding:1px}
.at-import-item{display:grid;grid-template-columns:18px minmax(0,1fr);gap:10px;padding:11px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-2);overflow-wrap:anywhere}
.at-import-item-selected{border-color:var(--dsw-alias-brand-primary);background:var(--dsw-alias-bg-layer-1)}
.at-import-item-disabled{opacity:.6}
.at-import-checkbox{width:16px;height:16px;margin:2px 0 0;accent-color:var(--dsw-alias-brand-primary)}
.at-import-item-copy{min-width:0}
.at-import-item-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}
.at-import-item-name{min-width:0;font-weight:650;overflow-wrap:anywhere}
.at-import-item-path{margin-top:3px;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:11px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere;word-break:break-word}
.at-import-item-meta{display:flex;flex-wrap:wrap;gap:4px 12px;margin-top:7px;color:var(--dsw-alias-label-secondary);font-size:11px}
.at-import-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:7px;min-height:170px;padding:24px;border:1px dashed var(--dsw-alias-border-l2);border-radius:10px;color:var(--dsw-alias-label-secondary);text-align:center}
.at-import-empty-title{margin:0;color:var(--dsw-alias-label-primary);font-size:14px;font-weight:650}
.at-import-empty-body{margin:0;max-width:440px;font-size:12px}
.at-import-local-form{display:grid;gap:10px;margin-bottom:14px;padding:12px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1)}
.at-import-local-actions{display:flex;flex-wrap:wrap;gap:8px}
.at-import-inspection{display:grid;gap:7px;margin-top:4px;padding:10px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-2);font-size:12px}
.at-import-inspection .at-meta-value{text-align:left}
.at-import-directory-list{display:grid;gap:8px;max-height:30vh;overflow-y:auto}
.at-import-directory{display:grid;grid-template-columns:18px minmax(0,1fr) auto;gap:10px;align-items:start;padding:11px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-2);overflow-wrap:anywhere}
.at-import-directory-selected{border-color:var(--dsw-alias-brand-primary)}
.at-import-directory .at-icon-button{width:28px;height:28px}
.at-import-options{display:flex;align-items:flex-start;gap:9px;margin:14px 0;padding:12px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1)}
.at-import-options-copy{min-width:0}
.at-import-option-label{display:block;color:var(--dsw-alias-label-primary);font-size:12px;font-weight:600}
.at-import-option-hint{display:block;margin-top:3px;color:var(--dsw-alias-label-secondary);font-size:11px}
.at-import-results{display:grid;gap:14px}
.at-import-result-group{display:grid;gap:7px}
.at-import-result-title{margin:0;font-size:13px;font-weight:650}
.at-import-result-list{display:grid;gap:7px;margin:0;padding:0;list-style:none}
.at-import-result-item{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:10px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-2);overflow-wrap:anywhere}
.at-import-result-copy{min-width:0}
.at-import-result-name{font-weight:600;overflow-wrap:anywhere}
.at-import-result-detail{margin-top:3px;color:var(--dsw-alias-label-secondary);font-size:11px;overflow-wrap:anywhere}
.at-import-result-error{color:var(--dsw-alias-state-error-primary)}
.at-import-warning{margin:0;padding:10px 12px;border:1px solid var(--dsw-alias-state-warn-primary);border-radius:9px;color:var(--dsw-alias-state-warn-primary);font-size:12px;overflow-wrap:anywhere}
.at-import-warning p{margin:0}
.at-import-warning p+p{margin-top:4px}
.at-migration-form{display:grid;gap:14px}
.at-migration-source{padding:10px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-1);font-size:12px}
.at-migration-source .at-directory{margin-top:4px}
.at-migration-summary{display:grid;gap:8px;margin:0;padding:12px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-2);font-size:12px}
.at-migration-summary .at-meta-value{text-align:left;white-space:pre-wrap}
.at-migration-list{display:grid;gap:6px;margin:6px 0 0;padding-left:18px;color:var(--dsw-alias-label-secondary);font-size:12px;overflow-wrap:anywhere}
.at-migration-list li{white-space:pre-wrap;overflow-wrap:anywhere}
.at-migration-blockers{padding:10px 12px;border:1px solid var(--dsw-alias-state-error-primary);border-radius:9px;color:var(--dsw-alias-state-error-primary);font-size:12px}
.at-migration-blockers p{margin:0}
.at-migration-blockers p+p{margin-top:4px}
.at-migration-risk{display:grid;gap:8px;min-width:0;padding:12px;border:1px solid var(--dsw-alias-state-warn-primary,var(--dsw-alias-brand-primary));border-radius:9px;background:color-mix(in srgb,var(--dsw-alias-state-warn-primary,var(--dsw-alias-brand-primary)) 8%,var(--dsw-alias-bg-layer-1,var(--dsw-alias-bg-base)));color:var(--dsw-alias-label-primary,var(--dsw-alias-label-secondary));font-size:12px;overflow-wrap:anywhere}
.at-migration-risk-title{margin:0;color:inherit;font-size:13px;font-weight:650}
.at-migration-risk-list{display:grid;gap:6px;min-width:0;margin:0;padding-left:18px;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}
.at-migration-risk-list li{min-width:0;white-space:pre-wrap;overflow-wrap:anywhere}
.at-migration-acknowledge{cursor:pointer}
.at-migration-acknowledge:has(input:disabled){cursor:not-allowed;opacity:.6}
.at-migration-progress{display:grid;gap:10px;margin:18px 0;padding:16px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1)}
.at-migration-progress p{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px}
.at-progress-indeterminate{height:6px;overflow:hidden;border-radius:999px;background:var(--dsw-alias-bg-layer-2)}
.at-progress-indeterminate .at-progress-bar{width:35%;animation:at-migration-progress 1.2s ease-in-out infinite}
.at-migration-result{display:grid;gap:12px}
.at-migration-result-title{margin:0;font-size:16px;font-weight:650}
.at-migration-result .at-migration-summary{margin:0}
.at-migration-result-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;margin-top:4px}
.at-migration-id-list{display:flex;flex-wrap:wrap;gap:5px;margin-top:4px}
.at-migration-id-list .at-chip{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:11px}
.at-spinner{display:inline-block;flex-shrink:0;width:12px;height:12px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:at-spin .8s linear infinite}
.at-loading{display:flex;align-items:center;justify-content:center;gap:10px;min-height:240px;color:var(--dsw-alias-label-secondary)}
.at-sidebar-team-action{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:32px;padding:6px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-weight:600;line-height:1.3;text-align:left;cursor:pointer}
.at-sidebar-team-action:hover{background:var(--dsw-alias-bg-layer-2)}
.at-sidebar-team-action[aria-expanded="true"]{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary)}
.at-sidebar-team-action-label{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.at-drawer-backdrop{position:fixed;inset:0;z-index:2100}
.at-drawer{position:fixed;inset:0 auto 0 0;z-index:2101;display:flex;flex-direction:column;width:min(360px,calc(100vw - 24px));max-width:100vw;font:inherit;line-height:1.5;font-size:13px;animation:at-drawer-in .18s ease-out}
.at-drawer-wide{width:min(760px,calc(100vw - 24px))}
.at-drawer .at-dialog-backdrop{z-index:2200}
.at-drawer-header{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-shrink:0;padding:14px 12px 12px 16px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.at-drawer-heading{min-width:0}
.at-drawer-title{margin:0;font-size:17px;font-weight:650;line-height:1.3}
.at-drawer-count{margin:3px 0 0;color:var(--dsw-alias-label-secondary);font-size:12px}
.at-drawer-actions{display:flex;align-items:center;gap:4px;flex-shrink:0}
.at-drawer-body{flex:1;min-height:0;overflow-y:auto;padding:12px}
.at-drawer-footer{flex-shrink:0;padding:10px 12px;border-top:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);font-size:11px}
.at-drawer .at-button,.at-settings-page .at-button{min-height:32px}
.at-drawer .at-settings-row{grid-template-columns:minmax(0,1fr)}
.at-drawer .at-settings-control{width:100%;max-width:none}
.at-drawer-wide .at-settings-row{grid-template-columns:minmax(0,1fr) minmax(180px,280px)}
.at-drawer button:focus-visible,.at-drawer select:focus-visible,.at-drawer input:focus-visible,.at-settings-page button:focus-visible,.at-settings-page select:focus-visible,.at-settings-page input:focus-visible,.at-sidebar-team-action:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.at-drawer-projects{display:grid;gap:8px}
.at-drawer-project{overflow:hidden;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1)}
.at-drawer-project-toggle{display:block;width:100%;min-height:44px;padding:11px 12px;border:0;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer}
.at-drawer-project-toggle:hover{background:var(--dsw-alias-bg-layer-2)}
.at-drawer-project-toggle[aria-expanded="true"]{background:color-mix(in srgb,var(--dsw-alias-brand-primary,var(--dsw-alias-state-idle-primary)) 7%,transparent);box-shadow:inset 3px 0 0 var(--dsw-alias-brand-primary,var(--dsw-alias-state-idle-primary))}
.at-drawer-project-head{display:flex;align-items:flex-start;justify-content:space-between;gap:8px}
.at-drawer-project-name{min-width:0;font-weight:650;overflow-wrap:anywhere}
.at-drawer-project-chevron{flex-shrink:0;margin-top:2px;color:var(--dsw-alias-label-secondary);transition:transform .18s ease}
.at-drawer-project-toggle[aria-expanded="true"] .at-drawer-project-chevron{transform:rotate(90deg)}
.at-drawer-project-summary{display:flex;flex-wrap:wrap;align-items:center;gap:5px 8px;margin-top:7px;color:var(--dsw-alias-label-secondary);font-size:11px}
.at-drawer-project-summary .at-badge{font-size:10px}
.at-drawer-project-detail{padding:0 12px 12px;border-top:1px solid var(--dsw-alias-border-l1)}
.at-drawer-project-goal{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;margin:10px 0;color:var(--dsw-alias-label-secondary);white-space:pre-wrap;overflow-wrap:anywhere}
.at-drawer-lead{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:8px 0 10px}
.at-drawer-lead-name{min-width:0;font-weight:600;overflow-wrap:anywhere}
.at-drawer-metrics{display:flex;flex-wrap:wrap;align-items:center;gap:5px 10px;margin:8px 0;color:var(--dsw-alias-label-secondary);font-size:11px}
.at-drawer-metric strong{color:var(--dsw-alias-label-primary);font-variant-numeric:tabular-nums}
.at-drawer .at-progress{height:4px}
.at-drawer-project-meta{display:flex;flex-wrap:wrap;justify-content:space-between;gap:6px 12px;margin-top:8px;color:var(--dsw-alias-label-secondary);font-size:11px}
.at-drawer-project-actions{display:flex;flex-wrap:wrap;gap:7px;margin-top:12px}
.at-drawer-project-actions .at-button{flex:1 1 auto}
.at-drawer-comfortable .at-drawer-project-toggle{padding:14px 15px}
.at-drawer-comfortable .at-drawer-project-detail{padding:0 15px 15px}
.at-drawer-comfortable .at-progress{height:6px}
.at-drawer-comfortable .at-drawer-project-goal{-webkit-line-clamp:2}
.at-drawer-compact .at-drawer-project-goal{display:none}
.at-drawer-empty{min-height:220px}
.at-drawer-notice{margin:0 0 10px}
.at-settings-page{display:grid;gap:14px;max-width:760px;color:var(--dsw-alias-label-primary);font:inherit;line-height:1.5}
.at-settings-page-intro{margin:0;color:var(--dsw-alias-label-secondary)}
.at-settings-group{display:grid;gap:14px;margin:0;padding:16px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1)}
.at-settings-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(180px,280px);align-items:center;gap:16px}
.at-settings-row-copy{min-width:0}
.at-settings-label{display:block;color:var(--dsw-alias-label-primary);font-size:13px;font-weight:600}
.at-settings-hint{margin:4px 0 0;color:var(--dsw-alias-label-secondary);font-size:12px}
.at-settings-control{min-width:0}
.at-switch{position:relative;display:inline-flex;align-items:center;justify-content:flex-start;flex-shrink:0;width:38px;height:32px;padding:0;border:0;background:transparent;color:inherit;cursor:pointer}
.at-switch-track{position:absolute;left:0;top:7px;width:38px;height:18px;border:1px solid var(--dsw-alias-border-l2);border-radius:999px;background:var(--dsw-alias-bg-layer-2);transition:background .18s ease,border-color .18s ease}
.at-switch-thumb{position:absolute;left:3px;top:10px;width:12px;height:12px;border-radius:50%;background:var(--dsw-alias-label-secondary);transition:transform .18s ease,background .18s ease}
.at-switch[aria-checked="true"] .at-switch-track{border-color:var(--dsw-alias-brand-primary);background:var(--dsw-alias-brand-primary)}
.at-switch[aria-checked="true"] .at-switch-thumb{transform:translateX(20px);background:var(--dsw-alias-bg-base)}
.at-settings-status{margin:0;color:var(--dsw-alias-state-success-primary);font-size:12px}
.at-settings-error{margin:0;padding:10px 12px;border:1px solid var(--dsw-alias-state-error-primary);border-radius:8px;color:var(--dsw-alias-state-error-primary);overflow-wrap:anywhere}
.at-drawer-expert-entry{display:flex;align-items:center;gap:9px;width:100%;min-height:42px;margin:0 0 10px;padding:9px 11px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-weight:650;text-align:left;cursor:pointer}
.at-drawer-expert-entry:hover{background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-border-l2)}
.at-drawer-expert-entry-copy{display:grid;gap:2px;min-width:0;flex:1}
.at-drawer-expert-entry-hint{color:var(--dsw-alias-label-secondary);font-size:11px;font-weight:400}
.at-team-settings{display:grid;gap:16px;min-width:0;color:var(--dsw-alias-label-primary)}
.at-team-settings-tabs{display:flex;flex-wrap:wrap;gap:6px;padding-bottom:10px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.at-team-settings-tab{min-height:32px;padding:5px 11px;border:1px solid transparent;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-weight:600;cursor:pointer}
.at-team-settings-tab:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.at-team-settings-tab[aria-current="page"],.at-team-settings-tab[aria-selected="true"]{border-color:var(--dsw-alias-brand-primary);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-brand-primary)}
.at-expert-library{display:grid;gap:14px;min-width:0;color:var(--dsw-alias-label-primary);font:inherit;line-height:1.5}
.at-expert-library-head{display:flex;align-items:flex-start;justify-content:space-between;gap:14px}
.at-expert-library-heading{min-width:0}
.at-expert-library-title{margin:0;font-size:18px;font-weight:650;line-height:1.3}
.at-expert-library-subtitle{margin:5px 0 0;color:var(--dsw-alias-label-secondary);font-size:12px}
.at-expert-library-meta{display:flex;flex-wrap:wrap;gap:5px 12px;margin:7px 0 0;color:var(--dsw-alias-label-secondary);font-size:11px}
.at-expert-toolbar{display:grid;gap:10px}
.at-expert-search{position:relative;display:block;min-width:0}
.at-expert-search input{padding-left:32px}
.at-expert-search-icon{position:absolute;left:10px;top:50%;transform:translateY(-50%);color:var(--dsw-alias-label-secondary);pointer-events:none}
.at-expert-filters{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.at-expert-filter{display:grid;gap:5px;min-width:0}
.at-expert-filter-label{color:var(--dsw-alias-label-secondary);font-size:11px;font-weight:600}
.at-expert-results{display:flex;align-items:center;justify-content:space-between;gap:10px;color:var(--dsw-alias-label-secondary);font-size:12px}
.at-expert-results .at-link-button{font-size:12px}
.at-expert-refresh-retry{display:flex;justify-content:flex-end}
.at-expert-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.at-expert-card{display:flex;flex-direction:column;min-width:0;padding:14px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1)}
.at-expert-card-head{display:flex;align-items:flex-start;gap:10px;min-width:0}
.at-expert-avatar{display:flex;align-items:center;justify-content:center;flex-shrink:0;width:40px;height:40px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-2);font-size:22px;line-height:1}
.at-expert-card-heading{min-width:0;flex:1}
.at-expert-name{margin:0;font-size:15px;font-weight:650;line-height:1.35;overflow-wrap:anywhere}
.at-expert-name-en{margin-top:2px;color:var(--dsw-alias-label-secondary);font-size:12px;overflow-wrap:anywhere}
.at-expert-badges{display:flex;flex-wrap:wrap;gap:5px;margin-top:10px}
.at-expert-description{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;margin:10px 0 0;color:var(--dsw-alias-label-secondary);font-size:12px;white-space:pre-wrap;overflow-wrap:anywhere}
.at-expert-card-actions{display:flex;align-items:center;justify-content:flex-end;gap:8px;margin-top:auto;padding-top:12px}
.at-expert-project-picker{display:grid;gap:8px;margin-top:12px;padding-top:12px;border-top:1px solid var(--dsw-alias-border-l1)}
.at-expert-project-picker-label{color:var(--dsw-alias-label-primary);font-size:12px;font-weight:600}
.at-expert-project-picker-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:7px}
.at-expert-form{display:grid;gap:16px}
.at-expert-form-section{display:grid;gap:12px;min-width:0;margin:0;padding:14px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1)}
.at-expert-form-section-title{margin:0;font-size:13px;font-weight:650}
.at-expert-icon-preview{display:flex;align-items:center;gap:12px;min-width:0;padding:10px 12px;border:1px dashed var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-layer-2)}
.at-expert-icon-preview .at-expert-avatar{width:48px;height:48px;border-radius:12px;font-size:27px}
.at-expert-icon-preview-copy{min-width:0}
.at-expert-icon-preview-label{display:block;color:var(--dsw-alias-label-secondary);font-size:11px;font-weight:600}
.at-expert-icon-preview-value{display:block;margin-top:3px;color:var(--dsw-alias-label-primary);font-size:12px;overflow-wrap:anywhere}
.at-source-options{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.at-source-option{display:flex;align-items:center;gap:8px;min-width:0;padding:10px 11px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;font-weight:600;cursor:pointer}
.at-source-option-selected{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary)}
.at-source-option input{flex-shrink:0;width:15px;height:15px;margin:0;accent-color:var(--dsw-alias-brand-primary)}
.at-member-expert-preview{display:flex;align-items:flex-start;gap:10px;margin-top:10px;padding:11px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-2)}
.at-member-expert-preview .at-expert-avatar{width:34px;height:34px;border-radius:9px;font-size:19px}
.at-avatar-expert{font-size:16px}
.at-team-library{display:grid;gap:14px;min-width:0;color:var(--dsw-alias-label-primary);font:inherit;line-height:1.5}
.at-team-library-head{display:flex;align-items:flex-start;justify-content:space-between;gap:14px}
.at-team-library-heading{min-width:0}
.at-team-library-title{margin:0;font-size:18px;font-weight:650;line-height:1.3}
.at-team-library-subtitle{margin:5px 0 0;color:var(--dsw-alias-label-secondary);font-size:12px}
.at-team-library-meta{display:flex;flex-wrap:wrap;gap:5px 12px;margin:7px 0 0;color:var(--dsw-alias-label-secondary);font-size:11px}
.at-team-filters{display:flex;flex-wrap:wrap;gap:6px}
.at-team-filter{min-height:32px;padding:4px 11px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;font-weight:600;cursor:pointer}
.at-team-filter:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.at-team-filter[aria-pressed="true"]{border-color:var(--dsw-alias-brand-primary);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-brand-primary)}
.at-team-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.at-team-card{display:flex;flex-direction:column;min-width:0;padding:15px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1)}
.at-team-card-head{display:flex;align-items:flex-start;gap:11px;min-width:0}
.at-team-card-icon{display:flex;align-items:center;justify-content:center;flex-shrink:0;width:42px;height:42px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-2);font-size:23px;line-height:1}
.at-team-card-heading{min-width:0;flex:1}
.at-team-card-title{margin:0;font-size:15px;font-weight:650;line-height:1.35;overflow-wrap:anywhere}
.at-team-card-description{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;margin:5px 0 0;color:var(--dsw-alias-label-secondary);font-size:12px;white-space:pre-wrap;overflow-wrap:anywhere}
.at-team-card-badges{display:flex;flex-wrap:wrap;gap:5px;margin-top:10px}
.at-team-card-goal{margin:11px 0 0;color:var(--dsw-alias-label-secondary);font-size:12px;white-space:pre-wrap;overflow-wrap:anywhere}
.at-team-card-section{display:grid;gap:5px;margin-top:11px;padding-top:10px;border-top:1px solid var(--dsw-alias-border-l1)}
.at-team-card-section-head{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0}
.at-team-card-view-all{flex-shrink:0;font-size:11px}
.at-team-card-members{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin:0;padding:0;list-style:none}
.at-team-card-member{display:flex;align-items:center;gap:8px;min-width:0;padding:7px 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-2)}
.at-team-card-member-avatar{display:flex;align-items:center;justify-content:center;flex-shrink:0;width:28px;height:28px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);font-size:15px;line-height:1}
.at-team-card-member-copy{min-width:0}
.at-team-card-member-name{display:block;overflow:hidden;font-size:12px;font-weight:600;line-height:1.35;text-overflow:ellipsis;white-space:nowrap}
.at-team-card-member-meta{display:block;overflow:hidden;margin-top:2px;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.35;text-overflow:ellipsis;white-space:nowrap}
.at-team-card-label{color:var(--dsw-alias-label-secondary);font-size:11px;font-weight:600}
.at-team-card-text{margin:0;font-size:12px;overflow-wrap:anywhere}
.at-team-card-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:7px;margin-top:auto;padding-top:13px}
.at-team-card-meta{display:flex;flex-wrap:wrap;justify-content:space-between;gap:5px 10px;margin-top:10px;color:var(--dsw-alias-label-secondary);font-size:11px}
.at-dialog.at-team-preview{width:min(880px,calc(100vw - 40px));max-height:min(90vh,920px)}
.at-team-preview-summary{display:grid;gap:12px;margin:0;padding:14px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-2)}
.at-team-preview-summary-row{display:grid;grid-template-columns:72px minmax(0,1fr);gap:10px;min-width:0}
.at-team-preview-summary dt{color:var(--dsw-alias-label-secondary);font-size:12px;font-weight:600}
.at-team-preview-summary dd{min-width:0;margin:0;font-size:12px;white-space:pre-wrap;overflow-wrap:anywhere}
.at-team-preview-tags{display:flex;flex-wrap:wrap;gap:5px}
.at-team-preview-section{display:grid;gap:10px;margin-top:18px}
.at-team-preview-section-title{margin:0;font-size:14px;font-weight:650}
.at-team-preview-list{display:grid;gap:10px;margin:0;padding:0;list-style:none}
.at-team-preview-member{display:grid;grid-template-columns:auto minmax(0,1fr);gap:11px;min-width:0;padding:12px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1)}
.at-team-preview-member-avatar{display:flex;align-items:center;justify-content:center;width:42px;height:42px;border:1px solid var(--dsw-alias-border-l1);border-radius:11px;background:var(--dsw-alias-bg-layer-2);font-size:22px;line-height:1}
.at-team-preview-member-copy{min-width:0}
.at-team-preview-member-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;min-width:0}
.at-team-preview-member-heading{min-width:0}
.at-team-preview-member-name{margin:0;font-size:14px;font-weight:650;line-height:1.4;overflow-wrap:anywhere}
.at-team-preview-member-source{margin:3px 0 0;color:var(--dsw-alias-label-secondary);font-size:11px;overflow-wrap:anywhere}
.at-team-preview-member-badges{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:5px;flex-shrink:0}
.at-team-preview-details{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px 14px;margin:11px 0 0}
.at-team-preview-detail{min-width:0}
.at-team-preview-detail-full{grid-column:1/-1}
.at-team-preview-detail dt{color:var(--dsw-alias-label-secondary);font-size:11px;font-weight:600}
.at-team-preview-detail dd{min-width:0;margin:3px 0 0;font-size:12px;white-space:pre-wrap;overflow-wrap:anywhere}
.at-team-preview-skills{display:flex;flex-wrap:wrap;gap:5px}
.at-team-preview-empty{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px}
.at-team-member-editor{display:grid;gap:10px;min-width:0;padding:12px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1)}
.at-team-member-editor-head{display:flex;align-items:center;justify-content:space-between;gap:10px}
.at-team-member-editor-title{min-width:0;font-weight:650;overflow-wrap:anywhere}
.at-team-member-editor-actions{display:flex;flex-wrap:wrap;gap:5px;flex-shrink:0}
.at-team-member-editor .at-form-grid{gap:10px}
.at-team-member-check{display:flex;align-items:flex-start;gap:8px;min-width:0;padding:9px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-2);cursor:pointer}
.at-team-member-check input{flex-shrink:0;width:16px;height:16px;margin:2px 0 0;accent-color:var(--dsw-alias-brand-primary)}
.at-team-member-check-copy{min-width:0}
.at-team-member-check-label{display:block;font-size:12px;font-weight:600}
.at-team-member-check-hint{display:block;margin-top:3px;color:var(--dsw-alias-label-secondary);font-size:11px}
.at-team-editor-body{min-height:0;overflow-y:auto;padding-right:3px}
.at-team-editor-footer{position:sticky;bottom:-22px;z-index:3;margin-top:18px;padding:14px 0 4px;border-top:1px solid var(--dsw-alias-border-l1);background:var(--at-surface)}
.at-dialog.at-team-editor{display:flex;flex-direction:column;width:min(940px,calc(100vw - 40px));max-height:min(90vh,920px);overflow:hidden}
.at-dialog.at-team-library-dialog{width:min(1120px,calc(100vw - 40px));max-height:90vh}
.at-dialog.at-team-editor .at-dialog-head{flex-shrink:0}
.at-team-editor-form{display:flex;flex-direction:column;min-height:0}
.at-team-editor-members{display:grid;gap:10px}
.at-apply-dialog{width:min(720px,calc(100vw - 40px))}
.at-apply-layout{display:grid;gap:14px}
.at-apply-preview{display:grid;gap:7px;margin:0;padding:0;list-style:none}
.at-apply-preview-item{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:10px 11px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-2);overflow-wrap:anywhere}
.at-apply-preview-copy{min-width:0}
.at-apply-preview-name{font-weight:600}
.at-apply-preview-detail{margin-top:3px;color:var(--dsw-alias-label-secondary);font-size:11px}
.at-apply-result-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
.at-apply-result-stat{padding:10px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-2);text-align:center}
.at-apply-result-stat strong{display:block;font-size:20px;font-variant-numeric:tabular-nums}
.at-apply-result-stat span{display:block;margin-top:3px;color:var(--dsw-alias-label-secondary);font-size:11px}
.at-apply-result-list{display:grid;gap:7px;margin:0;padding:0;list-style:none}
.at-apply-result-item{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:10px 11px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-2);overflow-wrap:anywhere}
.at-apply-result-copy{min-width:0}
.at-apply-result-name{font-weight:600}
.at-apply-result-reason{margin-top:3px;color:var(--dsw-alias-label-secondary);font-size:11px}
.at-confirm-copy{margin:0;color:var(--dsw-alias-label-secondary);white-space:pre-wrap;overflow-wrap:anywhere}
.at-create-team-preview{margin-top:12px;padding:11px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-1)}
.at-usage{display:grid;gap:14px;min-width:0;margin:0 0 26px}
.at-usage-panel{min-width:0;padding:18px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1)}
.at-usage-head{display:flex;align-items:flex-start;justify-content:space-between;gap:14px;min-width:0}
.at-usage-heading{min-width:0}
.at-usage-title{margin:0;font-size:16px;font-weight:650}
.at-usage-hint{margin:5px 0 0;color:var(--dsw-alias-label-secondary);font-size:12px}
.at-usage-filters{display:flex;flex-wrap:wrap;align-items:end;justify-content:flex-end;gap:8px;flex-shrink:0}
.at-usage-filter{display:grid;gap:4px;min-width:120px;color:var(--dsw-alias-label-secondary);font-size:11px;font-weight:600}
.at-usage-filter .at-select{min-height:34px;padding:5px 28px 5px 9px;font-size:12px}
.at-usage-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:0}
.at-usage-kpis .at-stat{padding:13px}
.at-usage-kpis .at-stat-value{font-size:22px;overflow-wrap:anywhere}
.at-usage-state{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:9px;min-height:180px;padding:28px;border:1px dashed var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);text-align:center}
.at-usage-state-title{margin:0;color:var(--dsw-alias-label-primary);font-size:15px;font-weight:650}
.at-usage-state-body{max-width:560px;margin:0;color:var(--dsw-alias-label-secondary);font-size:12px;overflow-wrap:anywhere}
.at-usage-state-error{border-color:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary)}
.at-usage-state-warn{border-color:var(--dsw-alias-state-warn-primary);color:var(--dsw-alias-state-warn-primary)}
.at-usage-notice{display:flex;align-items:flex-start;gap:10px;margin:0;padding:11px 12px;border:1px solid var(--dsw-alias-state-warn-primary);border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 7%,var(--dsw-alias-bg-layer-1));color:var(--dsw-alias-label-primary);font-size:12px;overflow-wrap:anywhere}
.at-usage-notice strong{color:var(--dsw-alias-state-warn-primary)}
.at-usage-notice p{margin:0}
.at-usage-notice p+p{margin-top:4px;color:var(--dsw-alias-label-secondary)}
.at-usage-meta{display:flex;flex-wrap:wrap;justify-content:space-between;gap:5px 12px;color:var(--dsw-alias-label-secondary);font-size:11px}
.at-usage-table-wrap{min-width:0;overflow-x:auto;border:1px solid var(--dsw-alias-border-l1);border-radius:10px}
.at-usage-table-wrap:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.at-usage-table{width:100%;min-width:720px;border-collapse:collapse;font-size:12px;font-variant-numeric:tabular-nums}
.at-usage-table th,.at-usage-table td{padding:10px 11px;border-bottom:1px solid var(--dsw-alias-border-l1);text-align:left;vertical-align:top;overflow-wrap:anywhere}
.at-usage-table th{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:11px;font-weight:650;white-space:nowrap}
.at-usage-table td{color:var(--dsw-alias-label-primary)}
.at-usage-table tbody tr:last-child td{border-bottom:0}
.at-usage-table .at-usage-number{text-align:right;white-space:nowrap}
.at-usage-table .at-usage-actions{width:1%;white-space:nowrap}
.at-usage-member-name{display:flex;align-items:center;gap:8px;min-width:0;font-weight:650}
.at-usage-member-toggle{display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;width:30px;height:30px;padding:0;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;cursor:pointer}
.at-usage-member-toggle:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.at-usage-member-toggle[aria-expanded="true"]{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary)}
.at-usage-member-detail-cell{padding:0!important;background:var(--dsw-alias-bg-layer-2)}
.at-usage-member-details{display:grid;gap:12px;padding:14px}
.at-usage-subtitle{margin:0;font-size:12px;font-weight:650}
.at-usage-inline-list{display:grid;gap:6px;margin:0;padding:0;list-style:none}
.at-usage-inline-item{display:flex;flex-wrap:wrap;justify-content:space-between;gap:4px 12px;padding:7px 9px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);font-size:11px;overflow-wrap:anywhere}
.at-usage-inline-item span:last-child{color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.at-usage-filter-row{display:flex;flex-wrap:wrap;align-items:end;justify-content:space-between;gap:10px;margin-bottom:12px}
.at-usage-search{display:grid;gap:4px;min-width:min(100%,260px);color:var(--dsw-alias-label-secondary);font-size:11px;font-weight:600}
.at-usage-ranking-name{display:grid;gap:4px;min-width:160px}
.at-usage-ranking-bar{width:100%;max-width:260px;height:5px;overflow:hidden;border-radius:999px;background:var(--dsw-alias-bg-layer-2)}
.at-usage-ranking-bar span{display:block;height:100%;border-radius:inherit;background:var(--dsw-alias-brand-primary)}
.at-usage-trend-chart{min-width:0}
.at-usage-trend-plot{position:relative;display:grid;grid-auto-flow:column;grid-auto-columns:minmax(10px,1fr);align-items:end;gap:6px;height:180px;padding:8px 4px 0;border-bottom:1px solid var(--dsw-alias-border-l2);background:linear-gradient(to bottom,var(--dsw-alias-bg-layer-2) 1px,transparent 1px);background-size:100% 25%}
.at-usage-trend-column{display:flex;align-items:flex-end;justify-content:center;height:100%;min-width:0}
.at-usage-trend-bar{width:68%;min-height:1px;border-radius:4px 4px 0 0;background:color-mix(in srgb,var(--dsw-alias-brand-primary) 72%,var(--dsw-alias-bg-layer-1))}
.at-usage-trend-line{position:absolute;inset:8px 4px 0;width:calc(100% - 8px);height:calc(100% - 8px);overflow:visible;pointer-events:none}
.at-usage-trend-line polyline{fill:none;stroke:var(--dsw-alias-state-warn-primary);stroke-width:2;vector-effect:non-scaling-stroke}
.at-usage-trend-line circle{fill:var(--dsw-alias-bg-layer-1);stroke:var(--dsw-alias-state-warn-primary);stroke-width:1.5;vector-effect:non-scaling-stroke}
.at-usage-trend-labels{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(10px,1fr);gap:6px;padding:6px 4px 0;color:var(--dsw-alias-label-secondary);font-size:10px;text-align:center}
.at-usage-trend-labels span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.at-usage-legend{display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:10px;color:var(--dsw-alias-label-secondary);font-size:11px}
.at-usage-legend-item{display:inline-flex;align-items:center;gap:5px;min-width:0}
.at-usage-legend-dot{flex-shrink:0;width:8px;height:8px;border-radius:50%;background:currentColor}
.at-usage-color-0{color:var(--dsw-alias-brand-primary)}
.at-usage-color-1{color:var(--dsw-alias-state-success-primary)}
.at-usage-color-2{color:var(--dsw-alias-state-warn-primary)}
.at-usage-color-3{color:var(--dsw-alias-state-idle-primary)}
.at-usage-color-4{color:var(--dsw-alias-state-error-primary)}
.at-usage-color-5{color:var(--dsw-alias-label-secondary)}
.at-usage-model-bar{display:flex;height:14px;overflow:hidden;border-radius:999px;background:var(--dsw-alias-bg-layer-2)}
.at-usage-model-segment{height:100%;min-width:1px;background:currentColor}
.at-usage-activity-list{display:grid;gap:8px;margin:0;padding:0;list-style:none}
.at-usage-activity{display:grid;grid-template-columns:130px minmax(0,1fr);gap:10px;padding:10px 11px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-2);font-size:12px;overflow-wrap:anywhere}
.at-usage-activity-time{color:var(--dsw-alias-label-secondary);font-size:11px}
.at-usage-activity-head{display:flex;flex-wrap:wrap;gap:4px 9px;font-weight:600}
.at-usage-activity-detail{margin-top:4px;color:var(--dsw-alias-label-secondary);font-size:11px;white-space:pre-wrap}
.at-usage-sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
@media(max-width:1180px){.at-usage-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:980px){.at-usage-head{align-items:stretch;flex-direction:column}.at-usage-filters{justify-content:flex-start}}
@media(max-width:680px){.at-usage-panel{padding:14px}.at-usage-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.at-usage-filter{flex:1 1 120px}.at-usage-trend-plot{height:150px}.at-usage-activity{grid-template-columns:minmax(0,1fr)}.at-usage-member-details{padding:10px}}
@media(max-width:420px){.at-usage-kpis{grid-template-columns:minmax(0,1fr)}.at-usage-filters{align-items:stretch;flex-direction:column}.at-usage-filter{width:100%}}
@keyframes at-drawer-in{from{transform:translateX(-12px);opacity:0}to{transform:translateX(0);opacity:1}}
@keyframes at-spin{to{transform:rotate(360deg)}}
@media(max-width:1180px){.at-stats{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:980px){.at-project-summary,.at-detail-grid{grid-template-columns:minmax(0,1fr)}.at-detail-header{flex-direction:column}.at-detail-actions{justify-content:flex-start}}
@media(max-width:980px){.at-team-grid{grid-template-columns:minmax(0,1fr)}}
    @media(max-width:680px){.at-header{flex-direction:column}.at-header-actions{justify-content:flex-start;width:100%}.at-projects{grid-template-columns:minmax(0,1fr)}.at-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.at-form-grid{grid-template-columns:minmax(0,1fr)}.at-dialog-backdrop{padding:10px}.at-dialog{max-height:calc(100vh - 20px);padding:18px}.at-dialog.at-import-dialog,.at-dialog.at-migration-dialog,.at-dialog.at-team-editor,.at-dialog.at-team-library-dialog{width:100vw;max-width:none;height:100dvh;max-height:100dvh;border:0;border-radius:0}.at-import-dialog-backdrop,.at-migration-dialog-backdrop,.at-team-editor-backdrop,.at-team-library-dialog-backdrop{padding:0;align-items:stretch;justify-content:stretch}.at-import-toolbar{grid-template-columns:minmax(0,1fr)}.at-import-filter-row{justify-content:flex-start}.at-import-list{max-height:42vh}.at-import-footer{bottom:-18px;padding-bottom:18px}.at-team-editor-footer{bottom:-18px;padding-bottom:18px}.at-project-footer{align-items:flex-start;flex-direction:column}#at-team-drawer{inset:auto 0 0;bottom:var(--at-drawer-vv-bottom,0);left:var(--at-drawer-vv-left,0);right:0;width:var(--at-drawer-vv-width,auto);max-width:var(--at-drawer-vv-width,100%);box-sizing:border-box;height:fit-content;min-height:0;max-height:82vh;max-height:var(--at-drawer-vv-max-height,82dvh);overflow:hidden;padding-bottom:env(safe-area-inset-bottom,0px);border-right:0;border-top:1px solid var(--dsw-alias-border-l2);border-radius:14px 14px 0 0;animation-name:at-sheet-in}#at-team-drawer .at-drawer-body{flex:0 1 auto;min-height:0;overflow-y:auto}.at-settings-row,.at-drawer-wide .at-settings-row{grid-template-columns:minmax(0,1fr)}.at-settings-control{width:100%;max-width:360px}.at-expert-grid,.at-expert-filters,.at-source-options,.at-team-grid{grid-template-columns:minmax(0,1fr)}.at-expert-library-head,.at-team-library-head{flex-direction:column}.at-expert-library-head .at-button,.at-team-library-head .at-button{width:100%}.at-team-member-editor-head{align-items:flex-start;flex-direction:column}.at-apply-result-stats{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(prefers-reduced-motion:reduce){.at-progress-bar,.at-drawer,.at-drawer-project-chevron,.at-switch-track,.at-switch-thumb{transition:none}.at-drawer{animation:none}.at-spinner{animation:none}}
@media(max-width:680px){.at-dialog-footer{bottom:-18px;padding-bottom:18px}.at-form-error{bottom:80px}}
@media(max-width:680px){.at-migration-risk,.at-migration-acknowledge{padding:10px}.at-migration-risk-list{padding-left:16px}}
@media(max-width:680px){.at-model-defaults-grid{grid-template-columns:minmax(0,1fr)}.at-model-defaults-footer{align-items:flex-start;flex-direction:column}.at-model-defaults-footer .at-button{width:100%}}
@media(max-width:680px){.at-members-head .at-detail-actions{width:100%;justify-content:flex-start}}
@media(max-width:420px){.at-member-heading{flex-direction:column}.at-member-actions .at-button{width:100%}}
@media(max-width:680px){.at-dialog.at-team-preview{width:100vw;max-width:none;height:100dvh;max-height:100dvh;border:0;border-radius:0}.at-team-preview-backdrop{padding:0;align-items:stretch;justify-content:stretch}.at-team-card-members,.at-team-preview-details{grid-template-columns:minmax(0,1fr)}.at-team-preview-summary-row{grid-template-columns:minmax(0,1fr);gap:3px}.at-team-preview-member-head{align-items:flex-start;flex-direction:column}.at-team-preview-member-badges{justify-content:flex-start}.at-team-preview-footer .at-form-actions{width:100%}.at-team-preview-footer .at-button{flex:1 1 auto}}
@media(max-width:420px){.at-native-state-warning{align-items:stretch;flex-direction:column}.at-native-state-warning .at-button{width:100%}}
@keyframes at-sheet-in{from{transform:translateY(16px);opacity:0}to{transform:translateY(0);opacity:1}}
@keyframes at-migration-progress{0%{transform:translateX(-110%)}100%{transform:translateX(310%)}}
@media(max-width:680px){.at-detail-header{flex-direction:column}.at-detail-header .at-detail-actions{justify-content:flex-start}.at-project-summary{grid-template-columns:minmax(0,1fr)}}
@media(max-width:680px){.at-project-footer-actions{justify-content:flex-start}.at-project-delete-hint{text-align:left}}
@media(max-width:680px){.at-task-session{align-items:flex-start;flex-direction:column}.at-task-session .at-button{width:100%}}
@media(max-width:680px){.at-report-head{align-items:flex-start;flex-direction:column}.at-manual-intervention>summary{padding:12px}.at-manual-intervention-body{padding:0 12px 12px}}
@media(max-width:680px){
  .at-dialog.at-import-dialog,.at-dialog.at-migration-dialog,.at-dialog.at-team-editor,.at-dialog.at-team-library-dialog,.at-dialog.at-team-preview{box-sizing:border-box;height:100vh;height:100dvh;max-height:100vh;max-height:100dvh;padding-top:calc(18px + env(safe-area-inset-top,0px));padding-bottom:calc(18px + env(safe-area-inset-bottom,0px))}
  #at-team-drawer{padding-left:env(safe-area-inset-left,0px);padding-right:env(safe-area-inset-right,0px)}
  .at-dialog-head .at-icon-button,.at-drawer-header .at-icon-button{width:44px;height:44px;min-width:44px;min-height:44px}
}
`;

    function safeService(ctx, name) {
      try {
        const service = ctx[name];
        if (service) return service;
      } catch (error) {
        // Fall through to the injection-free lookup for optional services.
      }
      try {
        return typeof ctx.get === 'function' ? ctx.get(name) : undefined;
      } catch (error) {
        return undefined;
      }
    }

    function resolveUiWorkspace(ctx) {
      try {
        if (ctx.uiWorkspace) return ctx.uiWorkspace;
      } catch (error) {
        // Fall through to the optional service lookup below.
      }
      return safeService(ctx, 'uiWorkspace');
    }

    function translate(t, key, params) {
      // Plugin UI is intentionally Chinese regardless of the host locale.
      const fallback = zhCN[key] || key;
      if (!params) return fallback;
      return Object.keys(params).reduce((text, name) => text.split(`{${name}}`).join(String(params[name])), fallback);
    }

    function bindLocale(locale, fallback) {
      if (!locale || typeof locale.bind !== 'function') return fallback;
      try {
        return locale.bind(NAMESPACE) || fallback;
      } catch (error) {
        return fallback;
      }
    }

    function useLocaleRevision(locale) {
      const [, setRevision] = React.useState(0);
      React.useEffect(() => {
        if (!locale || typeof locale.subscribe !== 'function') return undefined;
        try {
          return locale.subscribe(() => setRevision(value => value + 1));
        } catch (error) {
          return undefined;
        }
      }, [locale]);
    }

    function localeId(locale) {
      return 'zh-CN';
    }

    function formatTime(value, locale, t, withDate = true) {
      if (!value) return '—';
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return '—';
      try {
        return new Intl.DateTimeFormat('zh-CN', withDate
          ? { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }
          : { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(date);
      } catch (error) {
        return date.toLocaleString('zh-CN');
      }
    }

    function usageRecord(value) {
      return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    }

    function usageNumber(value) {
      const number = typeof value === 'number' ? value : Number(value);
      return Number.isFinite(number) ? number : 0;
    }

    function usageNullableNumber(value) {
      return value === null || value === undefined || value === '' ? null : usageNumber(value);
    }

    function usageDateKey(date) {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    }

    function usageRangeParams(range, basis, now = new Date()) {
      const params = { basis: USAGE_BASES.some(item => item.id === basis) ? basis : 'total' };
      if (range === 'all') return params;
      const days = range === 'today' ? 1 : range === '30d' ? 30 : 7;
      const end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const start = new Date(end);
      start.setDate(start.getDate() - days + 1);
      params.from = usageDateKey(start);
      params.to = usageDateKey(end);
      return params;
    }

    function usageUrl(path, params) {
      const query = new URLSearchParams();
      for (const [name, value] of Object.entries(params || {})) {
        if (value === null || value === undefined || value === '') continue;
        query.append(name, String(value));
      }
      const search = query.toString();
      return `${API_URL}${path}${search ? `?${search}` : ''}`;
    }

    async function fetchUsage(path, params, t, signal) {
      let response;
      try {
        response = await fetch(usageUrl(path, params), {
          method: 'GET',
          headers: { Accept: 'application/json' },
          cache: 'no-store',
          signal,
        });
      } catch (error) {
        if (error && error.name === 'AbortError') throw error;
        const networkError = new Error(translate(t, 'error_network'));
        networkError.code = 'NETWORK_ERROR';
        throw networkError;
      }
      const data = await parseResponse(response, t);
      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        const invalidError = new Error(translate(t, 'error_invalid'));
        invalidError.code = 'INVALID_RESPONSE';
        throw invalidError;
      }
      return data;
    }

    function useUsageResource({ path, params, active = true, t }) {
      const requestKey = JSON.stringify(params || {});
      const [reloadToken, setReloadToken] = React.useState(0);
      const [state, setState] = React.useState({ data: null, loading: Boolean(active), error: '' });
      const retry = React.useCallback(() => setReloadToken(value => value + 1), []);
      React.useEffect(() => {
        if (!active) {
          setState(current => current.loading ? { ...current, loading: false } : current);
          return undefined;
        }
        const controller = new AbortController();
        let cancelled = false;
        setState({ data: null, loading: true, error: '' });
        fetchUsage(path, params, t, controller.signal).then(data => {
          if (!cancelled) setState({ data, loading: false, error: '' });
        }).catch(error => {
          if (cancelled || error && error.name === 'AbortError') return;
          setState({ data: null, loading: false, error: localizeError(error, t) });
        });
        return () => {
          cancelled = true;
          controller.abort();
        };
      }, [path, requestKey, active, reloadToken]);
      return { ...state, retry };
    }

    function usageTotals(value) {
      const source = usageRecord(value && value.totals ? value.totals : value);
      const input = usageNumber(source.input);
      const output = usageNumber(source.output);
      const cacheRead = usageNumber(source.cacheRead);
      const cacheWrite = usageNumber(source.cacheWrite);
      const reasoning = usageNumber(source.reasoning);
      return {
        input,
        output,
        cacheRead,
        cacheWrite,
        reasoning,
        calls: usageNumber(source.calls),
        cost: usageNullableNumber(source.cost),
        apiCost: usageNullableNumber(source.apiCost),
        planCost: usageNullableNumber(source.planCost),
        totalTokens: source.totalTokens === null || source.totalTokens === undefined || source.totalTokens === ''
          ? input + output + cacheRead + cacheWrite
          : usageNumber(source.totalTokens),
      };
    }

    function usageCost(totals, basis) {
      const value = basis === 'api' ? totals.apiCost : basis === 'plan' ? totals.planCost : totals.cost;
      return value === null || value === undefined ? null : usageNumber(value);
    }

    function usageCacheHitRate(totals) {
      const denominator = totals.input + totals.cacheRead + totals.cacheWrite;
      return denominator > 0 ? (totals.cacheRead / denominator) * 100 : null;
    }

    function formatUsageNumber(value) {
      if (value === null || value === undefined || value === '') return '—';
      try {
        return new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 0 }).format(usageNumber(value));
      } catch (error) {
        return String(usageNumber(value));
      }
    }

    function formatUsageCost(value) {
      if (value === null || value === undefined || value === '') return '—';
      try {
        return `¥${new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 4 }).format(usageNumber(value))}`;
      } catch (error) {
        return `¥${usageNumber(value)}`;
      }
    }

    function formatUsagePercent(value) {
      if (value === null || value === undefined || value === '') return '—';
      return `${new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 1 }).format(usageNumber(value))}%`;
    }

    function usageModelRows(value) {
      const source = Array.isArray(value) ? value : value && typeof value === 'object'
        ? Object.entries(value).map(([model, row]) => typeof row === 'object' && row !== null ? { model, ...row } : { model, totals: row })
        : [];
      return source.map((item, index) => {
        const row = typeof item === 'string' ? { model: item } : usageRecord(item);
        const model = row.model || row.modelName || row.name || row.id || `model-${index + 1}`;
        return {
          id: String(model),
          name: String(model),
          provider: typeof row.provider === 'string' ? row.provider : '',
          totals: usageTotals(row),
        };
      });
    }

    function usageModelSummary(value, t, limit = 2) {
      const models = usageModelRows(value);
      if (!models.length) return { label: '—', title: '—' };
      const names = [...new Set(models.map(model => model.name))];
      const shown = names.slice(0, limit).join(' · ');
      const remaining = Math.max(0, names.length - limit);
      return {
        label: remaining > 0 ? `${shown} · ${translate(t, 'usageMoreModels', { count: remaining })}` : shown,
        title: names.join(' · '),
      };
    }

    function usageMemberRows(value) {
      return (Array.isArray(value) ? value : []).map((item, index) => {
        const row = usageRecord(item);
        const id = row.memberId || row.id || `member-${index + 1}`;
        return {
          id: String(id),
          name: row.name || row.memberName || String(id),
          role: typeof row.role === 'string' ? row.role : '',
          totals: usageTotals(row),
          models: usageModelRows(row.models || row.model),
          taskCount: row.taskCount === undefined ? usageNumber(row.relatedTaskCount) : usageNumber(row.taskCount),
          tasks: Array.isArray(row.tasks) ? row.tasks : [],
          lastActivityAt: row.lastActivityAt || row.lastActiveAt || row.updatedAt || null,
        };
      });
    }

    function usageTaskRows(value) {
      return (Array.isArray(value) ? value : []).map((item, index) => {
        const row = usageRecord(item);
        const id = row.taskId || row.id || `task-${index + 1}`;
        const owner = typeof row.owner === 'object' && row.owner ? row.owner.name : row.owner;
        return {
          id: String(id),
          title: row.title || row.name || String(id),
          status: row.status || 'unknown',
          owner: row.ownerName || row.assigneeName || row.memberName || owner || row.assignee || '',
          totals: usageTotals(row),
          models: usageModelRows(row.models || row.model),
          sessionCount: row.sessionCount === undefined
            ? Array.isArray(row.sessions) ? row.sessions.length : usageNumber(row.sessionsCount)
            : usageNumber(row.sessionCount),
          lastActivityAt: row.lastActivityAt || row.lastActiveAt || row.updatedAt || null,
        };
      });
    }

    function usageSessionRows(value) {
      return (Array.isArray(value) ? value : []).map((item, index) => {
        const row = usageRecord(item);
        return {
          id: String(row.sessionId || row.id || `session-${index + 1}`),
          title: row.title || row.name || row.sessionId || row.id || `session-${index + 1}`,
          memberId: row.memberId || '',
          memberName: row.memberName || '',
          taskId: row.taskId || '',
          taskTitle: row.taskTitle || '',
          activityKind: row.activityKind || '',
          totals: usageTotals(row),
          models: usageModelRows(row.models || row.model),
          lastActivityAt: row.lastActivityAt || row.updatedAt || row.createdAt || null,
          activities: Array.isArray(row.activities) ? row.activities : [],
        };
      });
    }

    function usageTrendRows(value) {
      return (Array.isArray(value) ? value : []).map((item, index) => {
        const row = usageRecord(item);
        return {
          id: String(row.date || row.bucket || row.period || row.label || row.time || index),
          label: row.date || row.label || row.bucket || row.period || String(index + 1),
          totals: usageTotals(row),
        };
      });
    }

    function usageActivityRows(data) {
      const explicit = Array.isArray(data && data.activities) ? data.activities : Array.isArray(data && data.activity) ? data.activity : [];
      const rows = explicit.length ? explicit : usageSessionRows(data && data.sessions).map(session => ({
        at: session.lastActivityAt,
        type: session.activityKind,
        actor: session.memberName,
        description: session.title,
        sessionId: session.id,
      }));
      return rows.map((item, index) => {
        const row = usageRecord(item);
        return {
          id: String(row.id || `${row.at || row.time || index}-${index}`),
          at: row.at || row.time || row.createdAt || row.lastActivityAt || null,
          type: row.type || row.activityKind || row.kind || '',
          actor: row.actor || row.memberName || row.ownerName || '',
          description: row.description || row.detail || row.title || row.summary || '',
          sessionId: row.sessionId || '',
        };
      });
    }

    function usageCoverage(data) {
      const coverage = usageRecord(data && data.coverage);
      const mapped = usageNumber(coverage.mappedSessions === undefined ? coverage.coveredSessions : coverage.mappedSessions);
      const unmapped = usageNumber(coverage.unmappedSessions);
      const total = coverage.totalSessions === undefined ? mapped + unmapped : usageNumber(coverage.totalSessions);
      let percent = null;
      if (coverage.percent !== undefined && coverage.percent !== null) percent = usageNumber(coverage.percent);
      else if (coverage.ratio !== undefined && coverage.ratio !== null) {
        const ratio = usageNumber(coverage.ratio);
        percent = ratio <= 1 ? ratio * 100 : ratio;
      } else if (total > 0) percent = (mapped / total) * 100;
      return {
        percent,
        mapped,
        total,
        unmapped,
        missingLogs: usageNumber(coverage.missingLogSessions),
        unpricedCalls: usageNumber(coverage.unpricedCalls),
        missingCny: usageNumber(coverage.missingCnySessions),
        ambiguous: usageNumber(coverage.ambiguousSessions),
        leadAggregate: usageNumber(coverage.leadAggregateSessions),
        nativeStateErrors: usageNumber(coverage.nativeStateErrors),
      };
    }

    function usageUnassigned(data) {
      const source = usageRecord(data && data.unassigned);
      return {
        sessionCount: usageNumber(source.sessionCount === undefined && Array.isArray(source.sessions) ? source.sessions.length : source.sessionCount),
        totals: usageTotals(source.totals || source),
      };
    }

    function usageAvailability(data) {
      const value = data && data.availability;
      return value === 'unavailable' || value === 'partial' ? value : 'ready';
    }

    function usageHasData(data) {
      if (!data) return false;
      const totals = usageTotals(data.totals || data);
      if (totals.calls > 0 || totals.totalTokens > 0 || usageNumber(totals.cost) > 0) return true;
      return ['projects', 'members', 'tasks', 'sessions', 'models', 'trend'].some(key => Array.isArray(data[key]) && data[key].length > 0);
    }

    function usageCostUnknown(data, basis) {
      if (!data || usageAvailability(data) === 'unavailable') return false;
      const totals = usageTotals(data.totals || data);
      const coverage = usageCoverage(data);
      return usageCost(totals, basis) === null && (totals.calls > 0 || totals.totalTokens > 0)
        || coverage.unpricedCalls > 0 || coverage.missingCny > 0;
    }

    function localizeError(error, t) {
      const code = error && typeof error.code === 'string' ? error.code : '';
      if (code === 'PROJECT_DELETE_BLOCKED') {
        const reason = error && typeof error.deleteReason === 'string' ? error.deleteReason : '';
        const reasonKey = PROJECT_DELETE_BLOCKER_KEYS[reason];
        if (reasonKey) return translate(t, reasonKey);
      }
      const key = ERROR_CODE_KEYS[code];
      if (key) return translate(t, key);
      const message = error && typeof error.message === 'string' ? error.message : '';
      if (message && /[\u4e00-\u9fff]/.test(message)) return message;
      return translate(t, 'error_general');
    }

    function migrationServerMessages(error) {
      const detail = error && typeof error.detail === 'object' ? error.detail : null;
      const messages = [];
      for (const value of [error && error.serverMessage, error && error.serverDetail, detail && detail.message]) {
        if (typeof value !== 'string') continue;
        const message = value.trim();
        if (message && !messages.includes(message)) messages.push(message);
      }
      return messages;
    }

    function migrationServerWarnings(error) {
      const warnings = [];
      const values = error && Array.isArray(error.serverWarnings) ? error.serverWarnings : [];
      for (const value of values) {
        if (typeof value !== 'string') continue;
        const warning = value.trim();
        if (warning && !warnings.includes(warning)) warnings.push(warning);
      }
      return warnings;
    }

    function localizeMigrationError(error, t) {
      const code = error && typeof error.code === 'string' ? error.code.trim() : '';
      const key = ERROR_CODE_KEYS[code] || (code === 'INVALID_RESPONSE' ? 'error_invalid' : '');
      const serverMessages = migrationServerMessages(error);
      const serverWarnings = migrationServerWarnings(error);
      let message;
      if (code === 'NETWORK_ERROR') {
        message = translate(t, 'error_network');
      } else if (key && !(key === 'error_general' && serverMessages.length)) {
        message = translate(t, key);
      } else if (code === 'HTTP_ERROR') {
        message = translate(t, 'error_http', { status: error && error.status ? error.status : '?' });
      } else if (serverMessages.length) {
        message = serverMessages[0];
      } else {
        message = translate(t, 'error_general');
      }
      const parts = [message];
      for (const detail of serverMessages) {
        if (detail !== message) parts.push(translate(t, 'migrationErrorServerDetail', { message: detail }));
      }
      for (const warning of serverWarnings) {
        parts.push(translate(t, 'migrationErrorServerWarning', { message: warning }));
      }
      if (code) parts.push(translate(t, 'migrationErrorCode', { code }));
      return parts.join('\n');
    }

    function expertImportErrorMessage(expertImport, t) {
      if (!expertImport || (!expertImport.error && !expertImport.errorCode)) return '';
      const code = typeof expertImport.errorCode === 'string' ? expertImport.errorCode : '';
      return translate(t, ERROR_CODE_KEYS[code] || 'error_general');
    }

    function errorFromBody(body, t) {
      const detail = body && body.error;
      const code = detail && typeof detail.code === 'string' && detail.code.trim()
        ? detail.code.trim()
        : 'INVALID_RESPONSE';
      const key = ERROR_CODE_KEYS[code] || (code === 'INVALID_RESPONSE' ? 'error_invalid' : 'error_general');
      const error = new Error(translate(t, key));
      error.code = code;
      const nestedDetail = detail && typeof detail.detail === 'object' ? detail.detail : null;
      const errorDetails = detail && typeof detail.details === 'object'
        ? detail.details
        : body && typeof body.details === 'object' ? body.details : null;
      const deleteReason = [
        errorDetails && errorDetails.reason,
        nestedDetail && nestedDetail.reason,
        detail && detail.reason,
      ].find(value => typeof value === 'string' && value.trim());
      if (deleteReason) error.deleteReason = deleteReason.trim();
      const serverMessage = [
        detail && typeof detail.message === 'string' ? detail.message.trim() : '',
        detail && typeof detail.serverMessage === 'string' ? detail.serverMessage.trim() : '',
      ].find(value => value) || '';
      const serverDetail = [
        detail && typeof detail.serverDetail === 'string' ? detail.serverDetail.trim() : '',
        nestedDetail && typeof nestedDetail.message === 'string' ? nestedDetail.message.trim() : '',
      ].find(value => value) || '';
      error.serverMessage = serverMessage;
      error.serverDetail = serverDetail;
      const serverWarnings = [];
      for (const warnings of [body && body.warnings, detail && detail.warnings]) {
        if (!Array.isArray(warnings)) continue;
        for (const value of warnings) {
          if (typeof value !== 'string') continue;
          const warning = value.trim();
          if (warning && !serverWarnings.includes(warning)) serverWarnings.push(warning);
        }
      }
      error.serverWarnings = serverWarnings;
      return error;
    }

    async function parseResponse(response, t) {
      let body;
      let parsed = true;
      try {
        body = await response.json();
      } catch (error) {
        parsed = false;
      }
      if (!response || !response.ok) {
        if (parsed && body && body.error && typeof body.error === 'object') {
          const error = errorFromBody(body, t);
          if (response) error.status = response.status;
          throw error;
        }
        const error = new Error(translate(t, 'error_http', { status: response ? response.status : '?' }));
        error.code = 'HTTP_ERROR';
        if (response) error.status = response.status;
        throw error;
      }
      if (!parsed) {
        const error = new Error(translate(t, 'error_invalid'));
        error.code = 'INVALID_RESPONSE';
        throw error;
      }
      if (!body || body.ok !== true) throw errorFromBody(body, t);
      return body.data;
    }

    async function fetchState(t, signal) {
      let response;
      try {
        response = await fetch(API_URL, { method: 'GET', headers: { Accept: 'application/json' }, cache: 'no-store', signal });
      } catch (error) {
        if (error && error.name === 'AbortError') throw error;
        const networkError = new Error(translate(t, 'error_network'));
        networkError.code = 'NETWORK_ERROR';
        throw networkError;
      }
      const data = await parseResponse(response, t);
      if (!data || typeof data !== 'object' || !Array.isArray(data.projects) || !Array.isArray(data.tasks)) {
        const invalidError = new Error(translate(t, 'error_invalid'));
        invalidError.code = 'INVALID_RESPONSE';
        throw invalidError;
      }
      return {
        overview: data.overview && typeof data.overview === 'object' ? data.overview : {},
        projects: data.projects,
        tasks: data.tasks,
        experts: normalizeExperts(data.experts),
        customExperts: normalizeCustomExperts(data.customExperts),
        presetTeams: normalizeTeams(data.presetTeams, 'preset'),
        customTeams: normalizeTeams(data.customTeams, 'custom'),
        expertImport: data.expertImport && typeof data.expertImport === 'object' ? data.expertImport : {},
        settings: normalizeSettings(data.settings),
      };
    }

    async function postAction(action, payload, t, signal) {
      let response;
      try {
        response = await fetch(API_URL, {
          method: 'POST',
          headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, payload: payload || {} }),
          signal,
        });
      } catch (error) {
        if (error && error.name === 'AbortError') throw error;
        const networkError = new Error(translate(t, 'error_network'));
        networkError.code = 'NETWORK_ERROR';
        throw networkError;
      }
      return parseResponse(response, t);
    }

    function publishModelCatalog(patch) {
      modelCatalogStore.snapshot = { ...modelCatalogStore.snapshot, ...patch };
      for (const listener of modelCatalogStore.listeners) listener(modelCatalogStore.snapshot);
    }

    function subscribeModelCatalog(listener) {
      modelCatalogStore.listeners.add(listener);
      return () => modelCatalogStore.listeners.delete(listener);
    }

    function getModelCatalogSnapshot() {
      return modelCatalogStore.snapshot;
    }

    function modelRoutesFromResponse(data, t) {
      if (data && Array.isArray(data.catalogModels)) {
        return normalizeAllowedModelRoutes(data.catalogModels);
      }
      if (data && Array.isArray(data.allowedModels)) {
        return normalizeAllowedModelRoutes(data.allowedModels, { legacy: true });
      }
      const invalidError = new Error(translate(t, 'error_invalid'));
      invalidError.code = 'INVALID_RESPONSE';
      throw invalidError;
    }

    function modelCatalogFailuresFromResponse(data, t) {
      if (!data || !Array.isArray(data.catalogFailures)) return [];
      const failures = new Map();
      for (const item of data.catalogFailures) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
        const id = typeof item.id === 'string' ? item.id.trim() : '';
        if (!id || failures.has(id)) continue;
        const name = typeof item.name === 'string' && item.name.trim() ? item.name.trim() : id;
        const message = typeof item.message === 'string' && item.message.trim()
          ? item.message.trim()
          : translate(t, 'modelDefaultsProviderUnavailable');
        failures.set(id, { id, name, message });
      }
      return [...failures.values()];
    }

    function startModelCatalogLoad(t) {
      if (modelCatalogStore.inFlight) return modelCatalogStore.inFlight;
      const controller = new AbortController();
      modelCatalogStore.controller = controller;
      modelCatalogStore.lastStartedAt = Date.now();
      publishModelCatalog({ loading: true, error: '', errorDetail: '' });
      const operation = postAction('listModelRoutes', {}, t, controller.signal).then(data => {
        if (controller.signal.aborted) return;
        const routes = modelRoutesFromResponse(data, t);
        const failures = modelCatalogFailuresFromResponse(data, t);
        publishModelCatalog({ routes, failures, loading: false, error: '', errorDetail: '', loaded: true });
      }).catch(loadError => {
        if (controller.signal.aborted || loadError && loadError.name === 'AbortError') return;
        const errorDetail = loadError && typeof loadError.serverMessage === 'string' ? loadError.serverMessage.trim() : '';
        publishModelCatalog({ loading: false, error: localizeError(loadError, t), errorDetail });
      }).finally(() => {
        if (modelCatalogStore.inFlight !== operation) return;
        modelCatalogStore.inFlight = null;
        modelCatalogStore.controller = null;
      });
      modelCatalogStore.inFlight = operation;
      return operation;
    }

    function scheduleModelCatalogRefresh(t, delay = MODEL_CATALOG_REFRESH_DEBOUNCE_MS) {
      if (modelCatalogStore.refreshTimer !== null) return;
      modelCatalogStore.refreshTimer = setTimeout(() => {
        modelCatalogStore.refreshTimer = null;
        void refreshModelCatalog(t, { force: true });
      }, delay);
    }

    function refreshModelCatalog(t, { force = false } = {}) {
      if (modelCatalogStore.inFlight) return modelCatalogStore.inFlight;
      if (modelCatalogStore.refreshTimer !== null) return Promise.resolve(modelCatalogStore.snapshot);
      const elapsed = Date.now() - modelCatalogStore.lastStartedAt;
      if (force && modelCatalogStore.snapshot.loaded && elapsed < MODEL_CATALOG_REFRESH_MIN_INTERVAL_MS) {
        scheduleModelCatalogRefresh(t, MODEL_CATALOG_REFRESH_MIN_INTERVAL_MS - elapsed);
        return Promise.resolve(modelCatalogStore.snapshot);
      }
      if (!force && modelCatalogStore.snapshot.loaded) return Promise.resolve(modelCatalogStore.snapshot);
      return startModelCatalogLoad(t);
    }

    function isModelCatalogRefreshMessage(event) {
      return event.source === window
        && event.data
        && event.data.type === MODEL_CATALOG_REFRESH_MESSAGE
        && event.data.namespace === NAMESPACE;
    }

    function notifyModelCatalogRefresh() {
      window.postMessage({ type: MODEL_CATALOG_REFRESH_MESSAGE, namespace: NAMESPACE }, window.location.origin);
    }

    function installModelCatalogRefreshBridge(ctx, t) {
      const onMessage = event => {
        if (!isModelCatalogRefreshMessage(event)) return;
        scheduleModelCatalogRefresh(t);
      };
      const onFocus = () => notifyModelCatalogRefresh();
      window.addEventListener('message', onMessage);
      window.addEventListener('focus', onFocus);
      const remote = safeService(ctx, 'remote');
      const remoteDisposers = [];
      if (remote && typeof remote.$on === 'function') {
        for (const eventName of [
          'settings/document-updated',
          'llm/models-updated',
          'llm/adapters-updated',
          'credentials/record-updated',
          'credentials/reference-updated',
        ]) {
          try {
            const dispose = remote.$on(eventName, notifyModelCatalogRefresh);
            if (typeof dispose === 'function') remoteDisposers.push(dispose);
          } catch (error) {
            // The focus refresh remains available when an optional event bridge is absent.
          }
        }
      }
      const disposeConnection = ctx.on('connection/reset', notifyModelCatalogRefresh);
      return () => {
        window.removeEventListener('message', onMessage);
        window.removeEventListener('focus', onFocus);
        for (const dispose of remoteDisposers) dispose();
        if (typeof disposeConnection === 'function') disposeConnection();
        if (modelCatalogStore.refreshTimer !== null) {
          clearTimeout(modelCatalogStore.refreshTimer);
          modelCatalogStore.refreshTimer = null;
        }
        if (modelCatalogStore.controller) modelCatalogStore.controller.abort();
        modelCatalogStore.inFlight = null;
        modelCatalogStore.controller = null;
      };
    }

    function normalizeSettings(value) {
      const source = value && typeof value === 'object' ? value : {};
      const drawer = source.drawer && typeof source.drawer === 'object' ? source.drawer : {};
      const interval = Number(source.refreshIntervalMs);
      return {
        revision: Number.isSafeInteger(source.revision) && source.revision >= 0 ? source.revision : 0,
        updatedAt: typeof source.updatedAt === 'string' ? source.updatedAt : null,
        refreshIntervalMs: Number.isSafeInteger(interval) && (interval === 0 || interval >= 5000 && interval <= 300000)
          ? interval
          : DEFAULT_SETTINGS.refreshIntervalMs,
        drawer: {
          projectScope: ['active', 'all'].includes(drawer.projectScope) ? drawer.projectScope : DEFAULT_SETTINGS.drawer.projectScope,
          sort: ['attention', 'recent', 'name'].includes(drawer.sort) ? drawer.sort : DEFAULT_SETTINGS.drawer.sort,
          density: ['compact', 'comfortable'].includes(drawer.density) ? drawer.density : DEFAULT_SETTINGS.drawer.density,
          showMetrics: typeof drawer.showMetrics === 'boolean' ? drawer.showMetrics : DEFAULT_SETTINGS.drawer.showMetrics,
          autoExpandFirst: typeof drawer.autoExpandFirst === 'boolean' ? drawer.autoExpandFirst : DEFAULT_SETTINGS.drawer.autoExpandFirst,
        },
      };
    }

    function settingsDraftEquals(draft, settings) {
      return draft.refreshIntervalMs === settings.refreshIntervalMs
        && Object.keys(DEFAULT_SETTINGS.drawer).every(key => draft.drawer[key] === settings.drawer[key]);
    }

    function readSettingsDraft(settings) {
      const current = normalizeSettings(settings);
      try {
        if (typeof window === 'undefined' || !window.sessionStorage) return null;
        const raw = window.sessionStorage.getItem(SETTINGS_DRAFT_STORAGE_KEY);
        if (!raw) return null;
        const stored = JSON.parse(raw);
        if (!stored || stored.version !== 1 || !stored.draft || typeof stored.draft !== 'object') return null;
        const draft = normalizeSettings(stored.draft);
        if (settingsDraftEquals(draft, current)) return null;
        const baseRevision = Number.isSafeInteger(stored.baseRevision) && stored.baseRevision >= 0
          ? stored.baseRevision
          : current.revision;
        return { draft, baseRevision, conflict: baseRevision !== current.revision };
      } catch (error) {
        return null;
      }
    }

    function writeSettingsDraft(draft, baseRevision, ownerId) {
      try {
        if (typeof window === 'undefined' || !window.sessionStorage) return;
        window.sessionStorage.setItem(SETTINGS_DRAFT_STORAGE_KEY, JSON.stringify({
          version: 1,
          draft,
          baseRevision,
          ownerId,
        }));
      } catch (error) {
        // Storage can be unavailable in restricted host contexts; the live form still works.
      }
    }

    function clearSettingsDraft(ownerId) {
      try {
        if (typeof window !== 'undefined' && window.sessionStorage) {
          const raw = window.sessionStorage.getItem(SETTINGS_DRAFT_STORAGE_KEY);
          if (ownerId && raw) {
            const stored = JSON.parse(raw);
            if (stored && stored.ownerId && stored.ownerId !== ownerId) return;
          }
          window.sessionStorage.removeItem(SETTINGS_DRAFT_STORAGE_KEY);
        }
      } catch (error) {
        // Ignore unavailable storage without blocking navigation.
      }
    }

    function normalizeExperts(value) {
      if (!Array.isArray(value)) return [];
      return value.map(expert => {
        const source = expert && typeof expert === 'object' ? expert : {};
        return {
          ...source,
          slug: typeof source.slug === 'string' ? source.slug.trim() : '',
          name: typeof source.name === 'string' ? source.name.trim() : '',
          nameEn: typeof source.nameEn === 'string' ? source.nameEn.trim() : '',
          description: typeof source.description === 'string' ? source.description.trim() : '',
          descriptionEn: typeof source.descriptionEn === 'string' ? source.descriptionEn.trim() : '',
          emoji: typeof source.emoji === 'string' ? source.emoji.trim() : '',
          division: typeof source.division === 'string' ? source.division.trim() : '',
          divisionZh: typeof source.divisionZh === 'string' ? source.divisionZh.trim() : '',
          source: typeof source.source === 'string' && source.source.trim()
            ? source.source.trim()
            : (source.custom ? 'agency-agents' : 'agency-agents'),
          expertSource: typeof source.expertSource === 'string' ? source.expertSource.trim() : '',
          id: source.id === undefined || source.id === null ? '' : String(source.id),
          role: typeof source.role === 'string' ? source.role.trim() : '',
          persona: typeof source.persona === 'string' ? source.persona.trim() : '',
          skills: normalizeStringList(source.skills),
          custom: Boolean(source.custom),
          conflict: Boolean(source.conflict),
          enabled: typeof source.enabled === 'boolean' ? source.enabled : true,
          revision: Number.isSafeInteger(source.revision) && source.revision >= 0 ? source.revision : 0,
        };
      }).filter(expert => expert.slug);
    }

    function normalizeStringList(value) {
      if (Array.isArray(value)) return value.map(item => String(item || '').trim()).filter(Boolean);
      if (typeof value === 'string') return value.split(/[,，]/).map(item => item.trim()).filter(Boolean);
      return [];
    }

    function normalizeCustomExperts(value) {
      if (!Array.isArray(value)) return [];
      return value.map(item => {
        const source = item && typeof item === 'object' ? item : {};
        const id = source.id === undefined || source.id === null ? '' : String(source.id);
        const slug = typeof source.slug === 'string' && source.slug.trim()
          ? source.slug.trim()
          : (id ? `custom-${id}` : '');
        return {
          ...source,
          id,
          slug,
          source: 'custom',
          custom: true,
          name: typeof source.name === 'string' ? source.name.trim() : '',
          nameEn: typeof source.nameEn === 'string' ? source.nameEn.trim() : '',
          description: typeof source.description === 'string' ? source.description.trim() : '',
          emoji: typeof source.emoji === 'string' && source.emoji.trim() ? source.emoji.trim() : '🤖',
          division: typeof source.division === 'string' && source.division.trim() ? source.division.trim() : 'specialized',
          divisionZh: typeof source.divisionZh === 'string' ? source.divisionZh.trim() : '',
          role: typeof source.role === 'string' ? source.role.trim() : '',
          persona: typeof source.persona === 'string' ? source.persona.trim() : '',
          skills: normalizeStringList(source.skills),
          enabled: typeof source.enabled === 'boolean' ? source.enabled : true,
          conflict: Boolean(source.conflict),
          revision: Number.isSafeInteger(source.revision) && source.revision >= 0 ? source.revision : 0,
        };
      }).filter(expert => expert.id && expert.slug);
    }

    function normalizeTeamMember(value, index = 0) {
      const source = value && typeof value === 'object' ? value : {};
      const customExpertId = source.customExpertId === undefined || source.customExpertId === null
        ? '' : String(source.customExpertId);
      const expertSlug = typeof source.expertSlug === 'string' ? source.expertSlug.trim()
        : typeof source.slug === 'string' ? source.slug.trim() : '';
      const memberSource = ['agency', 'custom', 'manual'].includes(source.source)
        ? source.source
        : customExpertId ? 'custom' : expertSlug ? 'agency' : 'manual';
      return {
        ...source,
        id: source.id === undefined || source.id === null || source.id === ''
          ? `member-${index + 1}`
          : String(source.id),
        source: memberSource,
        expertSlug: memberSource === 'agency' ? expertSlug : '',
        expertDivision: typeof source.expertDivision === 'string' ? source.expertDivision.trim()
          : typeof source.division === 'string' ? source.division.trim() : '',
        customExpertId: memberSource === 'custom' ? customExpertId : '',
        name: typeof source.name === 'string' ? source.name.trim() : '',
        role: typeof source.role === 'string' ? source.role.trim() : '',
        duty: typeof source.duty === 'string' ? source.duty.trim() : '',
        persona: typeof source.persona === 'string' ? source.persona.trim() : '',
        skills: normalizeStringList(source.skills),
        suggestedLead: Boolean(source.suggestedLead || source.recommendedLead),
      };
    }

    function normalizeTeams(value, kind) {
      if (!Array.isArray(value)) return [];
      return value.map(item => {
        const source = item && typeof item === 'object' ? item : {};
        const members = (Array.isArray(source.members) ? source.members : [])
          .map((member, index) => normalizeTeamMember(member, index));
        return {
          ...source,
          id: source.id === undefined || source.id === null ? '' : String(source.id),
          kind,
          name: typeof source.name === 'string' ? source.name.trim() : '',
          description: typeof source.description === 'string' ? source.description.trim() : '',
          goal: typeof source.goal === 'string' ? source.goal.trim() : '',
          tags: normalizeStringList(source.tags),
          modelDefaults: normalizeModelDefaults(source.modelDefaults),
          icon: typeof source.icon === 'string' && source.icon.trim() ? source.icon.trim() : '◆',
          members,
          revision: Number.isSafeInteger(source.revision) && source.revision >= 0 ? source.revision : 0,
          updatedAt: typeof source.updatedAt === 'string' ? source.updatedAt : null,
        };
      }).filter(team => team.id);
    }

    function allTeams(data) {
      const presets = Array.isArray(data && data.presetTeams) ? data.presetTeams : [];
      const custom = Array.isArray(data && data.customTeams) ? data.customTeams : [];
      return [...presets, ...custom];
    }

    function snapshotExperts(snapshot) {
      const base = Array.isArray(snapshot && snapshot.experts) ? snapshot.experts : [];
      const custom = Array.isArray(snapshot && snapshot.customExperts) ? snapshot.customExperts : [];
      const merged = base.slice();
      custom.forEach(expert => {
        const index = merged.findIndex(item => isLocalCustomExpert(item)
          && (expert.id && String(item.id) === String(expert.id) || item.slug === expert.slug));
        if (index >= 0) merged[index] = expert;
        else merged.push(expert);
      });
      return merged;
    }

    function teamKey(team) {
      return team ? `${team.kind || 'custom'}:${team.id}` : '';
    }

    function isLocalCustomExpert(expert) {
      return Boolean(expert && (expert.source === 'custom' || expert.expertSource === 'custom'));
    }

    function findCustomExpert(member, experts) {
      if (!member || !Array.isArray(experts)) return null;
      const id = member.customExpertId === undefined || member.customExpertId === null ? '' : String(member.customExpertId);
      if (id) {
        const byId = experts.find(expert => String(expert.id) === id && isLocalCustomExpert(expert));
        if (byId) return byId;
      }
      const slug = memberExpertSlug(member);
      return slug ? experts.find(expert => expert.slug === slug && isLocalCustomExpert(expert)) || null : null;
    }

    function resolveTeamMember(member, experts = []) {
      if (!member) return null;
      const custom = member.source === 'custom' ? findCustomExpert(member, experts) : null;
      const agency = member.source === 'agency' || !custom && member.source !== 'manual'
        ? findMemberExpert(member, experts)
        : null;
      const expert = custom || agency;
      return {
        ...member,
        name: member.name || (expert ? expertDisplayName(expert) : ''),
        role: member.role || (expert && expert.role) || '',
        duty: member.duty || '',
        skills: Array.isArray(member.skills) && member.skills.length ? member.skills : (expert && expert.skills) || [],
        persona: member.persona || (expert && expert.persona) || '',
        expert,
        available: member.source === 'manual'
          ? Boolean(member.name)
          : member.source === 'custom'
            ? Boolean(expert && !expert.conflict && expert.enabled !== false)
            : Boolean(expert && !expert.conflict),
      };
    }

    function teamMemberKey(member) {
      if (!member) return '';
      if (member.source === 'custom' || member.customExpertId !== undefined && member.customExpertId !== '') {
        return `custom:${member.customExpertId}`;
      }
      if (member.source === 'agency' || member.expertSlug !== undefined && member.expertSlug !== '') {
        return `agency:${member.expertDivision ?? ''}:${member.expertSlug ?? ''}`;
      }
      if (member.source === 'manual' || member.teamMemberId !== undefined) {
        return `manual:${member.teamMemberId ?? member.id}`;
      }
      if (member.id !== undefined) return `manual:${member.id}`;
      return '';
    }

    function projectMemberKey(member) {
      if (!member) return '';
      if (member.identityKey !== undefined && member.identityKey !== '') return member.identityKey;
      return teamMemberKey(member);
    }

    function previewTeamMembers(team, project, experts = []) {
      const existingKeys = new Set(project && Array.isArray(project.members)
        ? project.members.map(projectMemberKey).filter(Boolean) : []);
      const seenTeamKeys = new Set();
      const members = team && Array.isArray(team.members) ? team.members : [];
      const projectMembers = project && Array.isArray(project.members) ? project.members : [];
      return members.map(member => {
        const resolved = resolveTeamMember(member, experts);
        const key = teamMemberKey(member);
        const duplicate = Boolean(key) && seenTeamKeys.has(key);
        if (key) seenTeamKeys.add(key);
        const legacyAgencyExisting = member.source === 'agency' && projectMembers.some(candidate =>
          candidate.customExpertId === undefined
          && candidate.expertSlug === member.expertSlug
          && (candidate.expertDivision === undefined || candidate.expertDivision === ''
            || candidate.expertDivision === member.expertDivision));
        const status = !resolved.available ? 'failed'
          : duplicate ? 'skipped'
            : existingKeys.has(key) || legacyAgencyExisting ? 'unchanged' : 'added';
        return { member, resolved, status };
      });
    }

    function teamCompleteness(team, experts = []) {
      const members = Array.isArray(team && team.members) ? team.members : [];
      const resolved = members.map(member => resolveTeamMember(member, experts));
      const complete = Boolean(team && team.name && team.goal && resolved.length
        && resolved.every(member => member.available));
      return { complete, resolved };
    }

    function suggestedLeadName(team, experts = []) {
      const members = Array.isArray(team && team.members) ? team.members : [];
      const suggested = members.find(member => member.suggestedLead);
      const resolved = resolveTeamMember(suggested, experts);
      return resolved && resolved.name ? resolved.name : '';
    }

    function teamDisplayName(project, teams = []) {
      if (!project) return '';
      if (typeof project.teamName === 'string' && project.teamName.trim()) return project.teamName.trim();
      if (project.teamSnapshot && typeof project.teamSnapshot.name === 'string' && project.teamSnapshot.name.trim()) {
        return project.teamSnapshot.name.trim();
      }
      if (project.teamId !== undefined && project.teamId !== null) {
        const team = teams.find(item => String(item.id) === String(project.teamId));
        if (team) return team.name;
      }
      return '';
    }

    function importPathKey(value) {
      const raw = String(value || '').trim();
      const windowsPath = /^[a-zA-Z]:[\\/]/.test(raw) || /^\\\\/.test(raw);
      const normalized = raw.replace(/[\\/]+$/, '');
      return windowsPath ? normalized.toLowerCase() : normalized;
    }

    function importPathBasename(value) {
      const text = String(value || '').trim().replace(/[\\/]+$/, '');
      const parts = text.split(/[\\/]/).filter(Boolean);
      return parts.length ? parts[parts.length - 1] : text;
    }

    function normalizeImportCandidates(value) {
      const list = Array.isArray(value)
        ? value
        : value && Array.isArray(value.workspaces) ? value.workspaces : [];
      return list.map((item, index) => {
        const source = item && typeof item === 'object' ? item : {};
        const workspaceId = typeof source.workspaceId === 'string' ? source.workspaceId.trim() : '';
        const path = typeof source.path === 'string' ? source.path.trim() : '';
        const title = typeof source.title === 'string' ? source.title.trim() : '';
        const requestedState = ['available', 'imported', 'unavailable'].includes(source.importState)
          ? source.importState
          : 'available';
        const missingDir = source.status === 'missing-dir';
        const state = missingDir ? 'unavailable' : requestedState;
        const sessionCount = Number(source.sessionCount);
        return {
          key: workspaceId || path || `workspace-${index}`,
          workspaceId,
          path,
          name: title || path || workspaceId || '—',
          sessionCount: Number.isFinite(sessionCount) ? sessionCount : 0,
          updatedAt: typeof source.updatedAt === 'string' ? source.updatedAt : null,
          status: typeof source.status === 'string' ? source.status : '',
          importState: state,
          missingDir,
          available: state === 'available' && Boolean(workspaceId),
          existingProjectId: source.existingProjectId === undefined ? null : source.existingProjectId,
        };
      }).filter(candidate => candidate.workspaceId || candidate.path);
    }

    function filterImportCandidates(candidates, query, filter) {
      const needle = String(query || '').trim().toLowerCase();
      return candidates.filter(candidate => {
        if (filter === 'available' && !candidate.available) return false;
        if (filter === 'imported' && candidate.importState !== 'imported') return false;
        if (filter === 'unavailable' && candidate.importState !== 'unavailable') return false;
        if (!needle) return true;
        return [candidate.name, candidate.path, candidate.workspaceId]
          .filter(Boolean).join(' ').toLowerCase().includes(needle);
      });
    }

    function normalizeDirectoryInspection(value) {
      const source = value && typeof value === 'object' ? value : {};
      const directory = typeof source.directory === 'string' ? source.directory.trim() : '';
      const canonicalPath = typeof source.canonicalPath === 'string' ? source.canonicalPath.trim() : directory;
      const state = ['available', 'imported', 'unavailable'].includes(source.state) ? source.state : 'unavailable';
      return {
        directory,
        canonicalPath,
        basename: typeof source.basename === 'string' && source.basename.trim() ? source.basename.trim() : importPathBasename(canonicalPath),
        workspaceId: typeof source.workspaceId === 'string' ? source.workspaceId.trim() : '',
        existingProjectId: source.existingProjectId === undefined ? null : source.existingProjectId,
        state,
        reason: typeof source.reason === 'string' ? source.reason.trim() : '',
        available: state === 'available' && Boolean(canonicalPath),
      };
    }

    function migrationMessageList(value) {
      if (!Array.isArray(value)) return [];
      return value.map(item => {
        if (typeof item === 'string') return item.trim();
        if (item && typeof item === 'object') {
          if (typeof item.message === 'string') return item.message.trim();
          if (typeof item.reason === 'string') return item.reason.trim();
          if (typeof item.code === 'string') return item.code.trim();
        }
        return '';
      }).filter(Boolean);
    }

    function migrationIdList(value) {
      if (!Array.isArray(value)) return [];
      return value.map(item => {
        if (typeof item === 'string' || typeof item === 'number') return String(item);
        if (item && typeof item === 'object') {
          if (item.taskId !== undefined && item.taskId !== null) return String(item.taskId);
          if (item.id !== undefined && item.id !== null) return String(item.id);
        }
        return '';
      }).filter(Boolean);
    }

    function migrationMapCount(value) {
      if (Array.isArray(value)) return value.length;
      if (value && typeof value === 'object') return Object.keys(value).length;
      return 0;
    }

    function normalizeProjectMigrationInspection(value) {
      const source = value && typeof value === 'object' ? value : {};
      const workspace = source.workspace && typeof source.workspace === 'object' ? source.workspace : {};
      const sourceProject = source.source && typeof source.source === 'object' ? source.source : {};
      const tasks = source.tasks && typeof source.tasks === 'object' ? source.tasks : {};
      const canonicalPath = typeof source.canonicalPath === 'string' ? source.canonicalPath.trim() : '';
      const taskCount = Number(tasks.total);
      const archived = typeof sourceProject.archived === 'boolean'
        ? sourceProject.archived
        : sourceProject.status === 'archived';
      return {
        canonicalPath,
        workspaceId: typeof workspace.workspaceId === 'string' ? workspace.workspaceId.trim() : '',
        existingProjectId: source.existingProjectId === undefined ? null : source.existingProjectId,
        running: sourceProject.running === true,
        archived,
        taskCount: Number.isFinite(taskCount) && taskCount >= 0 ? taskCount : 0,
        warnings: migrationMessageList(source.warnings),
        blockers: migrationMessageList(source.blockers),
      };
    }

    function normalizeProjectMigrationResult(value) {
      const source = value && typeof value === 'object' ? value : {};
      return {
        sourceProjectId: source.sourceProjectId === undefined ? null : source.sourceProjectId,
        targetProjectId: source.targetProjectId === undefined ? null : source.targetProjectId,
        workspaceId: typeof source.workspaceId === 'string' ? source.workspaceId.trim() : '',
        taskMap: source.taskMap && typeof source.taskMap === 'object' ? source.taskMap : {},
        sessionMap: source.sessionMap && typeof source.sessionMap === 'object' ? source.sessionMap : {},
        normalizedTaskIds: migrationIdList(source.normalizedTaskIds),
        warnings: migrationMessageList(source.warnings),
        rollbackAvailable: source.rollbackAvailable === true,
      };
    }

    function createProjectMigrationId() {
      try {
        if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID();
      } catch (error) {
        // Fall through to a browser-local unique id.
      }
      return `migration-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    }

    function projectDirectoryMigration(project) {
      const migration = project && project.directoryMigration && typeof project.directoryMigration === 'object'
        ? project.directoryMigration
        : null;
      return migration;
    }

    function isMigrationSourceProject(project) {
      const migration = projectDirectoryMigration(project);
      return Boolean(project && (migration && migration.state === 'superseded'
        || typeof project.migratedToProjectId === 'string' && project.migratedToProjectId.trim() !== ''));
    }

    function isMigrationCopyProject(project) {
      const migration = projectDirectoryMigration(project);
      return Boolean(migration && migration.state !== 'rolled-back'
        && migration.sourceProjectId !== undefined && migration.sourceProjectId !== null
        && String(migration.sourceProjectId) !== String(project.id));
    }

    function isProjectReadOnly(project) {
      const migration = projectDirectoryMigration(project);
      return isMigrationSourceProject(project)
        || Boolean(migration && ['preparing', 'staging'].includes(migration.state));
    }

    function projectDeleteEligibility(project, tasks) {
      const members = project && Array.isArray(project.members) ? project.members : [];
      const lead = project && project.lead && typeof project.lead === 'object' ? project.lead : null;
      const running = Boolean(lead && (lead.running === true || lead.status === 'running')
        || members.some(member => member && (member.running === true || member.status === 'running'
          || member.runtime?.running === true || member.runtime?.status === 'running')));
      if (running) return { allowed: false, reasonKey: 'projectDeleteBlockedRunning' };
      if (isMigrationSourceProject(project)) return { allowed: true, reasonKey: '' };
      if (project && project.nativeStateError) return { allowed: false, reasonKey: 'projectDeleteBlockedNativeState' };
      if (projectDirectoryMigration(project) || project?.migrationSourceProjectId !== undefined && project?.migrationSourceProjectId !== null) {
        return { allowed: false, reasonKey: 'projectDeleteBlockedNotMigrated' };
      }
      const hasTasks = Boolean(project && Array.isArray(project.taskIds) && project.taskIds.length > 0
        || Array.isArray(tasks) && tasks.length > 0);
      if (hasTasks) return { allowed: false, reasonKey: 'projectDeleteBlockedTasks' };
      const hasSessions = Boolean(lead && typeof lead.sessionId === 'string' && lead.sessionId.trim() !== ''
        || members.some(member => member && (
          typeof member.sessionId === 'string' && member.sessionId.trim() !== ''
          || typeof member.teamOwnerSessionId === 'string' && member.teamOwnerSessionId.trim() !== ''
        )));
      if (hasSessions || project?.status !== 'active') return { allowed: false, reasonKey: 'projectDeleteBlockedNotMigrated' };
      return { allowed: true, reasonKey: '' };
    }

    function normalizeImportResults(value) {
      const source = value && typeof value === 'object' ? value : {};
      const results = Array.isArray(source.results) ? source.results.map((item, index) => {
        const row = item && typeof item === 'object' ? item : {};
        return {
          index: Number.isSafeInteger(row.index) ? row.index : index,
          status: ['created', 'existing', 'failed'].includes(row.status) ? row.status : 'failed',
          project: row.project && typeof row.project === 'object' ? row.project : null,
          existingProjectId: row.existingProjectId === undefined ? null : row.existingProjectId,
          error: row.error === undefined ? null : row.error,
          errorCode: typeof row.errorCode === 'string' ? row.errorCode : row.error && typeof row.error.code === 'string' ? row.error.code : '',
        };
      }) : [];
      const created = results.filter(item => item.status === 'created' && item.project).map(item => item.project);
      const existing = results.filter(item => item.status === 'existing');
      const failed = results.filter(item => item.status === 'failed');
      return {
        results,
        created,
        existing,
        failed,
        createdCount: Number.isSafeInteger(source.createdCount) ? source.createdCount : created.length,
        existingCount: Number.isSafeInteger(source.existingCount) ? source.existingCount : existing.length,
        failedCount: Number.isSafeInteger(source.failedCount) ? source.failedCount : failed.length,
      };
    }

    function importSourceKind(source) {
      const kind = source && typeof source.kind === 'string' ? source.kind.trim().toLowerCase() : '';
      if (['workspace', 'dsh', 'dsh-workspace', 'dsh_workspace'].includes(kind)) return 'workspace';
      if (['local', 'directory', 'local-directory', 'local_directory'].includes(kind)) return 'local';
      return 'manual';
    }

    function importSourceLabel(t, source) {
      const kind = importSourceKind(source);
      if (kind === 'workspace') return translate(t, 'importSourceDshProject');
      if (kind === 'local') return translate(t, 'importSourceLocalProject');
      return translate(t, 'importSourceManualProject');
    }

    function projectWorkspaceId(project) {
      if (!project || typeof project !== 'object') return '';
      const direct = typeof project.workspaceId === 'string' ? project.workspaceId.trim() : '';
      if (direct) return direct;
      const source = project.importSource && typeof project.importSource === 'object' ? project.importSource : null;
      const nested = source && typeof source.workspaceId === 'string' ? source.workspaceId.trim() : '';
      return nested;
    }

    function updatedTimestamp(value) {
      const time = value ? new Date(value).getTime() : 0;
      return Number.isFinite(time) ? time : 0;
    }

    function drawerProjects(data, settings, locale) {
      const projects = (Array.isArray(data.projects) ? data.projects : [])
        .filter(project => settings.drawer.projectScope === 'all' || project.status === 'active');
      const rows = projects.map(project => {
        const counts = taskStats(tasksForProject(data, project));
        return {
          project,
          counts,
          leadOffline: !project.lead || !project.lead.live,
          updatedAt: updatedTimestamp(project.updatedAt),
        };
      });
      const byName = (left, right) => {
        try {
          return String(left.project.name || '').localeCompare(String(right.project.name || ''), locale);
        } catch (error) {
          return String(left.project.name || '').localeCompare(String(right.project.name || ''));
        }
      };
      rows.sort((left, right) => {
        if (settings.drawer.sort === 'name') return byName(left, right);
        if (settings.drawer.sort === 'recent') return right.updatedAt - left.updatedAt || byName(left, right);
        return right.counts.blocked - left.counts.blocked
          || right.counts.review - left.counts.review
          || Number(left.leadOffline) - Number(right.leadOffline)
          || right.updatedAt - left.updatedAt
          || byName(left, right);
      });
      return rows;
    }

    function readNavigationFallback() {
      try {
        const raw = window.sessionStorage.getItem(NAVIGATION_STORAGE_KEY);
        if (!raw) return null;
        window.sessionStorage.removeItem(NAVIGATION_STORAGE_KEY);
        const intent = JSON.parse(raw);
        if (!intent || !['project', 'create'].includes(intent.kind)) return null;
        return intent.target === 'workbench' ? intent : null;
      } catch (error) {
        return null;
      }
    }

    function writeNavigationFallback(intent) {
      try {
        window.sessionStorage.setItem(NAVIGATION_STORAGE_KEY, JSON.stringify(intent));
      } catch (error) {
        // Navigation still works through the apply-closure intent channel.
      }
    }

    function createTeamController({ ctx, ensureLocale, fallbackT }) {
      const listeners = new Set();
      let state = {
        overview: {},
        projects: [],
        tasks: [],
        experts: [],
        customExperts: [],
        presetTeams: [],
        customTeams: [],
        expertImport: {},
        settings: normalizeSettings(null),
        loaded: false,
        hasData: false,
        refreshing: false,
        error: '',
        errorCode: '',
        lastUpdated: null,
        intentRevision: 0,
      };
      let inFlight = null;
      let abortController = null;
      let timer = null;
      let subscriberCount = 0;
      let disposed = false;
      let pendingIntent = null;
      let visibilityHandler = null;
      let navigationRetryFrame = null;
      let navigationRetryTimer = null;

      const emit = () => {
        listeners.forEach(listener => {
          try {
            listener();
          } catch (error) {
            // One broken subscriber must not stop the other surfaces.
          }
        });
      };

      const requestTranslate = () => {
        const activeLocale = ensureLocale ? ensureLocale() : null;
        return bindLocale(activeLocale || safeService(ctx, 'locale'), fallbackT);
      };

      const syncTimer = () => {
        if (timer !== null) {
          window.clearInterval(timer);
          timer = null;
        }
        if (disposed || subscriberCount === 0 || state.settings.refreshIntervalMs === 0) return;
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
        timer = window.setInterval(() => { void refresh(false); }, state.settings.refreshIntervalMs);
      };

      const applySettings = settings => {
        const previousInterval = state.settings.refreshIntervalMs;
        state = { ...state, settings: normalizeSettings(settings) };
        emit();
        if (previousInterval !== state.settings.refreshIntervalMs) syncTimer();
      };

      const refresh = (force = false) => {
        if (disposed || subscriberCount === 0) return Promise.resolve(false);
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return Promise.resolve(false);
        if (inFlight && !force) return inFlight;
        if (abortController) abortController.abort();
        const controller = new AbortController();
        abortController = controller;
        const requestT = requestTranslate();
        state = { ...state, refreshing: true };
        emit();
        const promise = (async () => {
          try {
            const next = await fetchState(requestT, controller.signal);
            if (disposed || controller.signal.aborted || subscriberCount === 0) return false;
            const previousInterval = state.settings.refreshIntervalMs;
            state = {
              ...state,
              ...next,
              settings: normalizeSettings(next.settings),
              loaded: true,
              hasData: true,
              refreshing: false,
              error: '',
              errorCode: '',
              lastUpdated: new Date(),
            };
            emit();
            if (previousInterval !== state.settings.refreshIntervalMs) syncTimer();
            return true;
          } catch (refreshError) {
            if (disposed || controller.signal.aborted || refreshError.name === 'AbortError') return false;
            state = {
              ...state,
              loaded: true,
              refreshing: false,
              error: localizeError(refreshError, requestT),
              errorCode: refreshError && typeof refreshError.code === 'string' ? refreshError.code : 'REFRESH_FAILED',
            };
            emit();
            return false;
          } finally {
            if (inFlight === promise) inFlight = null;
            if (abortController === controller) abortController = null;
          }
        })();
        inFlight = promise;
        return promise;
      };

      const saveSettings = async (settingsPatch, expectedSettingsRevision, t) => {
        try {
          const result = await postAction('updateSettings', {
            expectedSettingsRevision,
            settings: settingsPatch,
          }, t || requestTranslate());
          if (!result || !result.settings) throw new Error(translate(t || requestTranslate(), 'error_invalid'));
          const refreshed = await refresh(true);
          if (!refreshed) applySettings(result.settings);
          return state.settings;
        } catch (saveError) {
          if (saveError.status === 409 || saveError.code === 'SETTINGS_REVISION_CONFLICT') {
            await refresh(true);
            const conflict = new Error(translate(t || requestTranslate(), 'settingsConflict'));
            conflict.code = 'SETTINGS_REVISION_CONFLICT';
            conflict.status = 409;
            throw conflict;
          }
          throw saveError;
        }
      };

      const setIntent = intent => {
        pendingIntent = intent;
        state = { ...state, intentRevision: state.intentRevision + 1 };
        if (intent.target === 'workbench') writeNavigationFallback(intent);
        emit();
      };

      const selectWorkbench = () => {
        const activeLayout = safeService(ctx, 'layout');
        if (activeLayout && typeof activeLayout.selectPanel === 'function') {
          try {
            activeLayout.selectPanel(PANEL_ID);
            return true;
          } catch (error) {
            // The intent remains queued for the next successful mount.
          }
        }
        return false;
      };

      const retryWorkbenchSelection = () => {
        if (disposed || typeof window === 'undefined') return;
        if (navigationRetryFrame !== null && typeof window.cancelAnimationFrame === 'function') {
          window.cancelAnimationFrame(navigationRetryFrame);
        }
        if (navigationRetryTimer !== null) window.clearTimeout(navigationRetryTimer);
        let attempted = false;
        const retry = () => {
          if (attempted || disposed) return;
          attempted = true;
          if (navigationRetryTimer !== null) window.clearTimeout(navigationRetryTimer);
          navigationRetryTimer = null;
          navigationRetryFrame = null;
          selectWorkbench();
        };
        if (typeof window.requestAnimationFrame === 'function') {
          navigationRetryFrame = window.requestAnimationFrame(retry);
        }
        // A single guarded retry also covers throttled or unavailable rAF.
        navigationRetryTimer = window.setTimeout(() => {
          if (navigationRetryFrame !== null && typeof window.cancelAnimationFrame === 'function') {
            window.cancelAnimationFrame(navigationRetryFrame);
          }
          retry();
        }, 80);
      };

      const openProject = projectId => {
        setIntent({ kind: 'project', projectId, target: 'workbench' });
        if (!selectWorkbench()) retryWorkbenchSelection();
      };

      const openCreateProject = () => {
        setIntent({ kind: 'create', target: 'workbench' });
        if (!selectWorkbench()) retryWorkbenchSelection();
      };

      const openSettings = () => {
        setIntent({ kind: 'settings', target: 'sidebar' });
      };

      const openLeadSession = async project => {
        const actionT = requestTranslate();
        const workspace = resolveUiWorkspace(ctx);
        if (!project || !project.lead || !project.lead.sessionId || !workspace || typeof workspace.openSession !== 'function') {
          throw new Error(translate(actionT, 'error_openSession'));
        }
        try {
          const result = workspace.openSession(project.lead.sessionId);
          if (result && typeof result.then === 'function') await result;
        } catch (error) {
          throw new Error(translate(actionT, 'error_openSession'));
        }
      };

      const startLead = async projectId => {
        const actionT = requestTranslate();
        const id = projectId && typeof projectId === 'object' ? projectId.id : projectId;
        if (id === undefined || id === null || id === '') throw new Error(translate(actionT, 'error_invalid_argument'));
        const project = state.projects.find(item => String(item.id) === String(id));
        if (isProjectReadOnly(project)) throw new Error(translate(actionT, 'migrationReadOnlyAction'));
        const result = await postAction('startLead', { projectId: id }, actionT);
        const refreshed = await refresh(true);
        if (!refreshed) throw new Error(translate(actionT, 'actionSubmittedRefreshFailed'));
        return result;
      };

      const openMemberSession = async member => {
        const actionT = requestTranslate();
        const sessionId = memberSessionId(member);
        const workspace = resolveUiWorkspace(ctx);
        if (!sessionId || !workspace || typeof workspace.openSession !== 'function') {
          throw new Error(translate(actionT, 'error_openMemberSession'));
        }
        try {
          const result = workspace.openSession(sessionId);
          if (result && typeof result.then === 'function') await result;
        } catch (error) {
          throw new Error(translate(actionT, 'error_openMemberSession'));
        }
      };

      const openTaskSession = async task => {
        const actionT = requestTranslate();
        const sessionId = taskSessionId(task);
        const workspace = resolveUiWorkspace(ctx);
        if (!sessionId || !workspace || typeof workspace.openSession !== 'function') {
          throw new Error(translate(actionT, 'error_openTaskSession'));
        }
        try {
          const result = workspace.openSession(sessionId);
          if (result && typeof result.then === 'function') await result;
        } catch (error) {
          throw new Error(translate(actionT, 'error_openTaskSession'));
        }
      };

      const onVisibilityChange = () => {
        if (document.visibilityState === 'hidden') {
          syncTimer();
          return;
        }
        syncTimer();
        void refresh(false);
      };

      const subscribe = listener => {
        if (disposed) return () => {};
        listeners.add(listener);
        subscriberCount += 1;
        if (subscriberCount === 1) {
          if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
            visibilityHandler = onVisibilityChange;
            document.addEventListener('visibilitychange', visibilityHandler);
          }
          syncTimer();
          void refresh(false);
        }
        return () => {
          if (!listeners.delete(listener)) return;
          subscriberCount = Math.max(0, subscriberCount - 1);
          if (subscriberCount > 0) return;
          if (timer !== null) {
            window.clearInterval(timer);
            timer = null;
          }
          if (visibilityHandler && typeof document !== 'undefined') {
            document.removeEventListener('visibilitychange', visibilityHandler);
            visibilityHandler = null;
          }
          const pendingRequest = inFlight;
          inFlight = null;
          if (abortController) abortController.abort();
          abortController = null;
          if (pendingRequest) state = { ...state, refreshing: false };
        };
      };

      const getSnapshot = () => state;

      const takeIntent = target => {
        if (!pendingIntent || pendingIntent.target !== target) return null;
        const intent = pendingIntent;
        pendingIntent = null;
        if (target === 'workbench') {
          try {
            window.sessionStorage.removeItem(NAVIGATION_STORAGE_KEY);
          } catch (error) {
            // The closure intent has already been consumed.
          }
        }
        return intent;
      };

      const dispose = () => {
        if (disposed) return;
        disposed = true;
        if (timer !== null) window.clearInterval(timer);
        timer = null;
        if (navigationRetryFrame !== null && typeof window.cancelAnimationFrame === 'function') {
          window.cancelAnimationFrame(navigationRetryFrame);
        }
        if (navigationRetryTimer !== null) window.clearTimeout(navigationRetryTimer);
        navigationRetryFrame = null;
        navigationRetryTimer = null;
        if (visibilityHandler && typeof document !== 'undefined') {
          document.removeEventListener('visibilitychange', visibilityHandler);
          visibilityHandler = null;
        }
        if (abortController) abortController.abort();
        abortController = null;
        inFlight = null;
        listeners.clear();
        subscriberCount = 0;
      };

      return {
        subscribe,
        getSnapshot,
        refresh,
        saveSettings,
        openProject,
        openCreateProject,
        openSettings,
        openLeadSession,
        startLead,
        openMemberSession,
        openTaskSession,
        takeIntent,
        dispose,
      };
    }

    function useTeamController(controller) {
      return React.useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
    }

    function useTeamIntent(controller, intentRevision, target, handler) {
      const handlerRef = React.useRef(handler);
      handlerRef.current = handler;
      React.useEffect(() => {
        const intent = controller.takeIntent(target);
        if (intent) handlerRef.current(intent);
      }, [controller, intentRevision, target]);
    }

    function statusLabel(t, status) {
      return translate(t, TASK_STATUSES.includes(status) ? `status_${status}` : 'status_other');
    }

    function priorityLabel(t, priority) {
      return translate(t, `priority_${priority || 'unknown'}`);
    }

    function normalizeTaskType(value) {
      return TASK_TYPES.includes(value) ? value : 'text';
    }

    function taskTypeLabel(t, value) {
      return translate(t, `taskType_${normalizeTaskType(value)}`);
    }

    function normalizeModelDefaultSelection(value) {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
      const provider = typeof value.provider === 'string' ? value.provider.trim() : '';
      const model = typeof value.model === 'string' ? value.model.trim() : '';
      return provider && model ? { provider, model } : null;
    }

    function normalizeModelDefaults(value) {
      const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
      return Object.fromEntries(TASK_TYPES.map(taskType => [
        taskType,
        normalizeModelDefaultSelection(source[taskType]),
      ]));
    }

    function normalizeAllowedModelRoutes(value, { legacy = false } = {}) {
      if (!Array.isArray(value)) return [];
      const routes = new Map();
      for (const item of value) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
        const provider = typeof item.provider === 'string' ? item.provider.trim() : '';
        const model = typeof item.model === 'string' ? item.model.trim() : '';
        const taskTypes = TASK_TYPES.filter(taskType => Array.isArray(item.taskTypes) && item.taskTypes.includes(taskType));
        if (!provider || !model || !taskTypes.length) continue;
        const key = JSON.stringify([provider, model]);
        const name = typeof item.name === 'string' && item.name.trim() ? item.name.trim() : model;
        const authorized = legacy ? item.authorized !== false : item.authorized === true;
        const unavailable = item.unavailable === true;
        const authorizationReason = typeof item.authorizationReason === 'string' && item.authorizationReason.trim()
          ? item.authorizationReason.trim()
          : authorized ? unavailable ? 'catalog_unavailable' : 'allowed' : 'not_allowed';
        const current = routes.get(key);
        if (!current) {
          routes.set(key, {
            provider,
            model,
            name,
            taskTypes,
            authorized,
            unavailable,
            authorizationReason,
          });
          continue;
        }
        const nextAuthorized = current.authorized && authorized;
        const nextUnavailable = current.unavailable || unavailable;
        const reason = !nextAuthorized
          ? current.authorized ? authorizationReason : current.authorizationReason
          : nextUnavailable
            ? current.unavailable ? current.authorizationReason : authorizationReason
            : 'allowed';
        routes.set(key, {
          provider,
          model,
          name: current.name || name,
          taskTypes: TASK_TYPES.filter(taskType => current.taskTypes.includes(taskType) || taskTypes.includes(taskType)),
          authorized: nextAuthorized,
          unavailable: nextUnavailable,
          authorizationReason: reason,
        });
      }
      return [...routes.values()];
    }

    function modelDefaultValue(selection) {
      const normalized = normalizeModelDefaultSelection(selection);
      return normalized ? JSON.stringify([normalized.provider, normalized.model]) : '';
    }

    function modelDefaultFromValue(value) {
      if (typeof value !== 'string' || !value) return null;
      try {
        const parsed = JSON.parse(value);
        return Array.isArray(parsed) && parsed.length === 2 ? normalizeModelDefaultSelection({
          provider: parsed[0],
          model: parsed[1],
        }) : null;
      } catch (error) {
        return null;
      }
    }

    function modelRoutesForTaskType(routes, taskType) {
      return (Array.isArray(routes) ? routes : []).filter(route =>
        Array.isArray(route.taskTypes) && route.taskTypes.includes(taskType));
    }

    function isModelRouteSelectable(route) {
      return Boolean(route && route.authorized === true && route.unavailable !== true);
    }

    function modelRouteForDefault(routes, taskType, selection) {
      const selectedValue = modelDefaultValue(selection);
      return selectedValue
        ? modelRoutesForTaskType(routes, taskType).find(route => modelDefaultValue(route) === selectedValue)
        : null;
    }

    function modelRouteDisplayName(route) {
      return `${route.provider} / ${route.name || route.model}`;
    }

    function modelDefaultsStatusLabel(t, route) {
      const labels = [];
      if (!route.authorized) labels.push(translate(t, 'modelDefaultsUnauthorized'));
      if (route.unavailable) {
        const key = route.authorizationReason === 'not_in_catalog'
          ? 'modelDefaultsNotInCatalog'
          : route.authorizationReason === 'catalog_unavailable'
            ? 'modelDefaultsCatalogUnavailable'
            : 'modelDefaultsUnavailable';
        labels.push(translate(t, key));
      }
      if (!labels.length) labels.push(translate(t, 'modelDefaultsAuthorized'));
      return labels.join('；');
    }

    function modelRouteOptionLabel(t, route) {
      return `${modelRouteDisplayName(route)}（${modelDefaultsStatusLabel(t, route)}）`;
    }

    function isMediaTaskType(value) {
      return ['image', 'audio', 'video'].includes(normalizeTaskType(value));
    }

    function modelRouteTarget(route) {
      const toolName = route && typeof route.toolName === 'string' ? route.toolName.trim() : '';
      if (toolName) return toolName;
      const provider = route && typeof route.provider === 'string' ? route.provider.trim() : '';
      const model = route && typeof route.model === 'string' ? route.model.trim() : '';
      if (provider && model) return `${provider} / ${model}`;
      return provider || model || '';
    }

    function modelRouteSummary(t, route) {
      if (!route || typeof route !== 'object') return null;
      if (route.status === 'unavailable') {
        return { label: translate(t, 'modelRouteUnavailable'), tone: 'error' };
      }
      return {
        label: modelRouteTarget(route) || translate(t, 'modelRouteReady'),
        tone: route.status === 'ready' ? 'success' : '',
      };
    }

    function taskModelRouteStatusLabel(t, route) {
      if (!route || typeof route !== 'object') return translate(t, 'modelRouteStatusUnknown');
      if (route.status === 'ready') return translate(t, 'modelRouteStatusReady');
      if (route.status === 'unavailable') return translate(t, 'modelRouteStatusUnavailable');
      return translate(t, 'modelRouteStatusUnknown');
    }

    function modelRouteStatusTone(route) {
      if (!route || typeof route !== 'object') return '';
      if (route.status === 'ready') return 'success';
      if (route.status === 'unavailable') return 'error';
      return '';
    }

    function modelRouteExecutorLabel(t, executor) {
      if (executor === 'chat') return translate(t, 'modelRouteExecutorChat');
      if (executor === 'tool') return translate(t, 'modelRouteExecutorTool');
      return translate(t, 'modelRouteExecutorUnknown');
    }

    function routeValue(value) {
      return typeof value === 'string' && value.trim() ? value.trim() : '—';
    }

    function projectStatusLabel(t, status) {
      return translate(t, `projectStatus_${status || 'unknown'}`);
    }

    function statusTone(status) {
      if (status === 'done') return 'success';
      if (status === 'blocked') return 'error';
      if (status === 'review') return 'warn';
      if (status === 'in_progress') return 'brand';
      return '';
    }

    function timelineStatusTone(status) {
      if (status === 'ready') return 'brand';
      return statusTone(status);
    }

    function priorityTone(priority) {
      if (priority === 'urgent') return 'error';
      if (priority === 'high') return 'warn';
      return '';
    }

    function reviewStatusLabel(t, status) {
      const keys = {
        none: 'reviewNone',
        pending: 'reviewPending',
        changes_requested: 'reviewChanges',
        approved: 'reviewApproved',
        blocked: 'reviewBlocked',
      };
      return translate(t, keys[status] || 'reviewUnknown');
    }

    function reviewStatusTone(status) {
      if (status === 'approved') return 'success';
      if (status === 'pending') return 'warn';
      if (status === 'changes_requested' || status === 'blocked') return 'error';
      return '';
    }

    function tasksForProject(data, project) {
      return data.tasks.filter(task => task && task.projectId === project.id);
    }

    function taskStats(tasks) {
      const result = { total: tasks.length, done: 0, active: 0, review: 0, blocked: 0 };
      tasks.forEach(task => {
        if (task.status === 'done') result.done += 1;
        if (task.status === 'in_progress') result.active += 1;
        if (task.status === 'review') result.review += 1;
        if (task.status === 'blocked') result.blocked += 1;
      });
      return result;
    }

    function timelineTaskId(task) {
      const id = task && task.id !== undefined && task.id !== null ? String(task.id) : '';
      return id.length > 10 ? id.slice(0, 8) : id;
    }

    function timelineDependencies(task) {
      const values = task && Array.isArray(task.dependsOn) ? task.dependsOn : [];
      return [...new Set(values.map(value => String(value || '').trim()).filter(Boolean))];
    }

    function compareTimelineTasks(left, right) {
      const leftCreated = updatedTimestamp(left.createdAt) || updatedTimestamp(left.updatedAt);
      const rightCreated = updatedTimestamp(right.createdAt) || updatedTimestamp(right.updatedAt);
      return leftCreated - rightCreated
        || updatedTimestamp(left.updatedAt) - updatedTimestamp(right.updatedAt)
        || (String(left.id) < String(right.id) ? -1 : String(left.id) > String(right.id) ? 1 : 0);
    }

    function buildTaskTimeline(tasks) {
      const sourceTasks = Array.isArray(tasks) ? tasks.filter(task => task && task.id !== undefined && task.id !== null) : [];
      const byId = new Map();
      sourceTasks.forEach(task => {
        const id = String(task.id);
        if (!byId.has(id)) byId.set(id, task);
      });
      const dependencies = new Map([...byId].map(([id, task]) => [
        id,
        timelineDependencies(task).filter(dependency => dependency !== id && byId.has(dependency)),
      ]));
      const remaining = new Set(byId.keys());
      const ordered = [];
      while (remaining.size > 0) {
        const ready = [...remaining].filter(id => dependencies.get(id).every(dependency => !remaining.has(dependency)));
        const candidates = ready.length > 0 ? ready : [...remaining];
        candidates.sort((leftId, rightId) => compareTimelineTasks(byId.get(leftId), byId.get(rightId)));
        const nextId = candidates[0];
        ordered.push(byId.get(nextId));
        remaining.delete(nextId);
      }
      const rowById = new Map(ordered.map((task, index) => [String(task.id), index]));
      const edges = [];
      ordered.forEach((task, to) => {
        timelineDependencies(task).forEach(dependency => {
          const from = rowById.get(dependency);
          if (from === undefined || from === to) return;
          const blocked = task.status === 'blocked' || byId.get(dependency).status === 'blocked';
          edges.push({
            id: `${dependency}->${task.id}`,
            from,
            to,
            lane: 0,
            blocked,
          });
        });
      });
      edges.sort((left, right) => left.from - right.from || left.to - right.to || (left.id < right.id ? -1 : 1));
      const laneEnds = [];
      edges.forEach(edge => {
        let lane = laneEnds.findIndex(end => end < edge.from);
        if (lane < 0) lane = laneEnds.length;
        edge.lane = lane;
        laneEnds[lane] = edge.to;
      });
      const laneCount = laneEnds.length;
      const laneX = lane => 34 + lane * 14;
      const gutterWidth = Math.max(52, 34 + laneCount * 14 + 10);
      const items = ordered.map((task, row) => ({
        task,
        row,
        dependencies: timelineDependencies(task),
        activeEdges: edges.filter(edge => edge.from <= row && row <= edge.to),
        sourceEdges: edges.filter(edge => edge.from === row),
        targetEdges: edges.filter(edge => edge.to === row),
      }));
      return { items, edges, laneCount, laneX, gutterWidth };
    }

    function isProjectDetailTab(tabId) {
      return PROJECT_DETAIL_TABS.some(tab => tab.id === tabId);
    }

    function projectTabStorageKey(projectId) {
      return `${PROJECT_TAB_STORAGE_PREFIX}${String(projectId)}`;
    }

    function readProjectTab(projectId) {
      try {
        if (typeof window === 'undefined' || !window.sessionStorage) return 'overview';
        const stored = window.sessionStorage.getItem(projectTabStorageKey(projectId));
        return isProjectDetailTab(stored) ? stored : 'overview';
      } catch (error) {
        return 'overview';
      }
    }

    function writeProjectTab(projectId, tabId) {
      if (!isProjectDetailTab(tabId)) return;
      try {
        if (typeof window !== 'undefined' && window.sessionStorage) {
          window.sessionStorage.setItem(projectTabStorageKey(projectId), tabId);
        }
      } catch (error) {
        // Session storage is optional; tab navigation must still work without it.
      }
    }

    function completionPercent(value, fallback) {
      const number = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
      return Math.max(0, Math.min(100, Math.round(number)));
    }

    function initials(name) {
      const text = typeof name === 'string' ? name.trim() : '';
      if (!text) return '?';
      const parts = text.split(/\s+/).filter(Boolean);
      if (parts.length > 1) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
      return Array.from(text).slice(0, 2).join('').toUpperCase();
    }

    function useDebouncedValue(value, delay = 180) {
      const [debounced, setDebounced] = React.useState(value);
      React.useEffect(() => {
        const timer = window.setTimeout(() => setDebounced(value), delay);
        return () => window.clearTimeout(timer);
      }, [value, delay]);
      return debounced;
    }

    function expertDivisionLabel(value, preferred) {
      if (typeof preferred === 'string' && preferred.trim()) return preferred.trim();
      const division = EXPERT_DIVISIONS.find(item => item.value === value);
      return division ? division.label : (typeof value === 'string' && value.trim() ? value.trim() : '—');
    }

    function expertDisplayName(expert) {
      return expert.name || expert.nameEn || expert.slug || '—';
    }

    function expertDisplayDescription(expert) {
      return expert.description || expert.descriptionEn || '—';
    }

    function expertEmoji(expert) {
      return expert.emoji || '◆';
    }

    function expertSourceLabel(t, expert) {
      if (isLocalCustomExpert(expert)) return translate(t, 'expertSourceLocalCustom');
      return translate(t, expert.custom ? 'expertSourceCustom' : 'expertSourceBuiltin');
    }

    function filterExperts(experts, { query = '', division = 'all', source = 'all', status = 'all' } = {}) {
      const needle = String(query || '').trim().toLowerCase();
      return experts.filter(expert => {
        if (division !== 'all' && expert.division !== division) return false;
        if (source === 'local' && !isLocalCustomExpert(expert)) return false;
        if (source === 'custom' && (!expert.custom || isLocalCustomExpert(expert))) return false;
        if (source === 'builtin' && expert.custom) return false;
        if (status === 'enabled' && expert.enabled !== true) return false;
        if (status === 'disabled' && expert.enabled !== false) return false;
        if (status === 'conflict' && !expert.conflict) return false;
        if (!needle) return true;
        const haystack = [
          expert.name,
          expert.nameEn,
          expert.slug,
          expert.description,
          expert.descriptionEn,
          expert.divisionZh,
          expert.division,
        ].filter(Boolean).join(' ').toLowerCase();
        return haystack.includes(needle);
      });
    }

    function expertsForMemberSource(experts, source) {
      const list = Array.isArray(experts) ? experts : [];
      if (source === 'custom') return list.filter(isLocalCustomExpert);
      if (source === 'expert') return list.filter(expert => !isLocalCustomExpert(expert));
      return [];
    }

    function addMemberExpertPayload(projectId, source, expert) {
      if (!expert) return null;
      if (source === 'custom') {
        return isLocalCustomExpert(expert) ? { projectId, customExpertId: expert.id } : null;
      }
      if (source === 'expert') {
        return isLocalCustomExpert(expert)
          ? null
          : { projectId, expertSlug: expert.slug, expertDivision: expert.division };
      }
      return null;
    }

    function memberExpertSlug(member) {
      if (!member || typeof member !== 'object') return '';
      const value = member.expertSlug || (member.expert && member.expert.slug) || member.agencyExpertSlug || '';
      return typeof value === 'string' ? value.trim() : '';
    }

    function findMemberExpert(member, experts) {
      const slug = memberExpertSlug(member);
      if (!slug || !Array.isArray(experts)) return null;
      return experts.find(expert => expert.slug === slug) || null;
    }

    function memberExpertEmoji(member, expert) {
      const value = member && (member.expertEmoji || member.emoji || (member.expert && member.expert.emoji));
      return typeof value === 'string' && value.trim() ? value.trim() : (expert ? expertEmoji(expert) : '');
    }

    function memberExpertDivisionLabel(member, expert) {
      if (!member && !expert) return '';
      const value = member && (member.expertDivisionZh || (member.expert && member.expert.divisionZh));
      if (typeof value === 'string' && value.trim()) return value.trim();
      const division = member && (member.expertDivision || (member.expert && member.expert.division));
      if (!division && !expert) return '';
      return expertDivisionLabel(division || (expert && expert.division), expert && expert.divisionZh);
    }

    function isTestingAcceptanceMember(member, expert) {
      if (!member || typeof member !== 'object') return false;
      const resolvedExpert = expert && typeof expert === 'object'
        ? expert
        : member.expert && typeof member.expert === 'object' ? member.expert : {};
      const divisions = [member.expertDivision, member.division, resolvedExpert.division];
      if (divisions.some(value => typeof value === 'string' && value.trim().toLowerCase() === 'testing')) return true;
      const identity = [member.name, member.nameEn, member.role, resolvedExpert.name, resolvedExpert.nameEn, resolvedExpert.role]
        .filter(value => typeof value === 'string')
        .join(' ');
      return /测试|QA/i.test(identity);
    }

    function memberRuntime(member) {
      const value = member && member.runtime && typeof member.runtime === 'object' ? member.runtime : {};
      const status = MEMBER_RUNTIME_STATUSES.includes(value.status) ? value.status : 'offline';
      return {
        status,
        tone: status === 'running' ? 'success' : status === 'idle' ? 'brand' : '',
        labelKey: `memberRuntime_${status}`,
        currentTaskTitle: typeof value.currentTaskTitle === 'string' ? value.currentTaskTitle.trim() : '',
      };
    }

    function memberSessionId(member) {
      return member && typeof member.sessionId === 'string' && member.sessionId.trim()
        ? member.sessionId.trim()
        : '';
    }

    function taskSessionId(task) {
      return task && typeof task.workSessionId === 'string' && task.workSessionId.trim()
        ? task.workSessionId.trim()
        : '';
    }

    function projectHasExpert(project, slug) {
      if (!project || !Array.isArray(project.members) || !slug) return false;
      return project.members.some(member => memberExpertSlug(member) === slug);
    }

    function projectHasExpertById(project, expert) {
      if (!project || !Array.isArray(project.members) || !expert) return false;
      if (isLocalCustomExpert(expert) && expert.id) {
        return project.members.some(member => member.customExpertId !== undefined
          && member.customExpertId !== null
          && String(member.customExpertId) === String(expert.id));
      }
      return projectHasExpert(project, expert.slug);
    }

    function Icon({ name, size = 16 }) {
      const common = {
        width: size, height: size, viewBox: '0 0 20 20', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': true, focusable: false, style: { display: 'block', flexShrink: 0 },
      };
      const paths = {
        team: [
          h('circle', { key: 'a', cx: 7, cy: 7, r: 2.6 }),
          h('path', { key: 'b', d: 'M2.8 16v-1.3A3.7 3.7 0 0 1 6.5 11h1a3.7 3.7 0 0 1 3.7 3.7V16' }),
          h('path', { key: 'c', d: 'M13.2 5a2.6 2.6 0 0 1 0 5M14 11.2a3.7 3.7 0 0 1 3.2 3.5V16' }),
        ],
        plus: [h('path', { key: 'a', d: 'M10 4v12M4 10h12' })],
        refresh: [h('path', { key: 'a', d: 'M16.5 8A6.5 6.5 0 1 0 16 13M16.5 3.8V8h-4.2' })],
        back: [h('path', { key: 'a', d: 'M11.5 5l-5 5 5 5M6.5 10h8' })],
        external: [h('path', { key: 'a', d: 'M11 4h5v5M16 4l-7 7M14.5 11.5V16h-10v-10h4.5' })],
        play: [h('path', { key: 'a', d: 'M6.5 4.5l9 5.5-9 5.5z' })],
        settings: [
          h('path', { key: 'a', d: 'M8 3.5h4l.6 2.1 1.8 1 2.1-.5 2 3.4-1.5 1.6v2l1.5 1.6-2 3.4-2.1-.5-1.8 1L12 18.5H8l-.6-2.4-1.8-1-2.1.5-2-3.4 1.5-1.6v-2L1.5 7l2-3.4 2.1.5 1.8-1z' }),
          h('circle', { key: 'b', cx: 10, cy: 11, r: 2.6 }),
        ],
        chevron: [h('path', { key: 'a', d: 'M7.5 5l5 5-5 5' })],
        search: [
          h('circle', { key: 'a', cx: 8.5, cy: 8.5, r: 5 }),
          h('path', { key: 'b', d: 'M12.2 12.2 16.5 16.5' }),
        ],
        library: [
          h('path', { key: 'a', d: 'M3 4.5h4.2A2.8 2.8 0 0 1 10 7.3V16a3 3 0 0 0-2.8-2H3z' }),
          h('path', { key: 'b', d: 'M17 4.5h-4.2A2.8 2.8 0 0 0 10 7.3V16a3 3 0 0 1 2.8-2H17z' }),
        ],
      };
      return h('svg', common, paths[name] || paths.team);
    }

    function Spinner() {
      return h('span', { className: 'at-spinner', 'aria-hidden': true });
    }

    function Button({ icon, busy, children, variant = '', small = false, className = '', disabled, type = 'button', ...props }) {
      const classes = ['at-button', variant ? `at-button-${variant}` : '', small ? 'at-button-small' : '', className].filter(Boolean).join(' ');
      return h('button', {
        type,
        className: classes,
        disabled: Boolean(busy) || Boolean(disabled),
        'aria-busy': busy ? true : undefined,
        ...props,
      }, busy ? h(Spinner) : (icon ? h(Icon, { name: icon }) : null), children);
    }

    function Badge({ tone = '', children }) {
      return h('span', { className: `at-badge${tone ? ` at-badge-${tone}` : ''}` }, children);
    }

    function reportTextList(value) {
      return Array.isArray(value)
        ? value.filter(item => typeof item === 'string').map(item => item.trim()).filter(Boolean)
        : [];
    }

    function ProjectReportCard({ project, t, locale, hasTasks = false }) {
      const titleId = React.useId();
      const source = project && project.report && typeof project.report === 'object' ? project.report : null;
      const outcome = source && REPORT_OUTCOMES[source.outcome] ? REPORT_OUTCOMES[source.outcome] : null;
      const summary = source && typeof source.summary === 'string' ? source.summary.trim() : '';
      const deliverables = reportTextList(source && source.deliverables);
      const risks = reportTextList(source && source.risks);
      const updatedAt = source && typeof source.updatedAt === 'string' ? source.updatedAt : '';
      const hasReport = Boolean(source && (outcome || summary || deliverables.length || risks.length || updatedAt));
      const emptyKey = project && (project.status === 'completed' || !hasTasks)
        ? 'reportEmptyCompleted'
        : 'reportEmptyLead';
      return h('section', {
        className: 'at-panel at-project-report',
        'aria-labelledby': titleId,
        'data-report-outcome': hasReport ? source.outcome : 'empty',
      },
        h('div', { className: 'at-report-head' },
          h('h3', { className: 'at-panel-title', id: titleId }, translate(t, 'reportTitle')),
          outcome ? h(Badge, { tone: outcome.tone }, translate(t, outcome.labelKey)) : null,
        ),
        hasReport ? h(React.Fragment, null,
          summary ? h('div', { className: 'at-report-section' },
            h('h4', { className: 'at-report-label' }, translate(t, 'reportSummary')),
            h('p', { className: 'at-report-summary' }, summary),
          ) : null,
          deliverables.length ? h('div', { className: 'at-report-section' },
            h('h4', { className: 'at-report-label' }, translate(t, 'reportDeliverables')),
            h('ul', { className: 'at-report-list' }, deliverables.map((item, index) => h('li', { key: index }, item))),
          ) : null,
          risks.length ? h('div', { className: 'at-report-section' },
            h('h4', { className: 'at-report-label at-report-label-risk' }, translate(t, 'reportRisks')),
            h('ul', { className: 'at-report-list' }, risks.map((item, index) => h('li', { key: index }, item))),
          ) : null,
          updatedAt ? h('p', { className: 'at-report-updated' }, `${translate(t, 'updated')} ${formatTime(updatedAt, locale, t)}`) : null,
        ) : h('p', { className: 'at-hint at-report-empty' }, translate(t, emptyKey)),
      );
    }

    function ManualIntervention({ t, hintKey, kind, children }) {
      return h('details', { className: 'at-panel at-manual-intervention', 'data-manual-intervention': kind },
        h('summary', null, translate(t, 'manualIntervention')),
        h('div', { className: 'at-manual-intervention-body' },
          h('p', { className: 'at-hint at-manual-intervention-hint' }, translate(t, hintKey)),
          children,
        ),
      );
    }

    function Notice({ notice, onDismiss, dismissLabel }) {
      if (!notice) return null;
      return h('div', {
        className: `at-notice${notice.tone === 'error' ? ' at-notice-error' : notice.tone === 'success' ? ' at-notice-success' : ''}`,
        role: notice.tone === 'error' ? 'alert' : 'status',
      }, h('p', null, notice.message), h('button', {
        type: 'button', className: 'at-icon-button', onClick: onDismiss, 'aria-label': dismissLabel,
      }, '×'));
    }

    function NativeStateWarning({ project, t, busy, onStartLead, readOnly = false }) {
      const [confirming, setConfirming] = React.useState(false);
      const [restarting, setRestarting] = React.useState(false);
      const nativeError = project && project.nativeStateError && typeof project.nativeStateError === 'object'
        ? project.nativeStateError
        : null;
      const hasNativeError = Boolean(nativeError);
      React.useEffect(() => {
        if (!hasNativeError) setConfirming(false);
      }, [hasNativeError]);
      if (!nativeError) return null;
      const startLeadBusyKey = `startLead:${project.id}`;
      const restartBusy = restarting || busy === startLeadBusyKey;
      const requestRestart = () => {
        if (restartBusy || confirming || Boolean(busy) && busy !== startLeadBusyKey) return;
        setConfirming(true);
      };
      const cancelRestart = () => {
        if (!restartBusy) setConfirming(false);
      };
      const confirmRestart = async () => {
        if (restartBusy) return;
        setRestarting(true);
        try {
          await onStartLead(project);
          setConfirming(false);
        } finally {
          setRestarting(false);
        }
      };
      return h(React.Fragment, null,
        h('div', {
          className: 'at-notice at-native-state-warning',
          role: 'alert',
          'data-native-state-error': typeof nativeError.code === 'string' ? nativeError.code : undefined,
        },
          h('p', { className: 'at-native-state-warning-copy' }, translate(t, 'nativeStateUnavailable')),
          !readOnly && project.nativeStateRecoverable === true && typeof onStartLead === 'function' ? h(Button, {
            small: true,
            icon: 'play',
            onClick: requestRestart,
            busy: restartBusy,
            disabled: confirming || Boolean(busy) && busy !== startLeadBusyKey,
          }, restartBusy ? translate(t, 'starting') : translate(t, 'restartLead')) : null,
        ),
        confirming ? h(ConfirmDialog, {
          title: translate(t, 'restartLead'),
          message: translate(t, 'restartLeadConfirmMessage'),
          confirmLabel: translate(t, 'restartLead'),
          cancelLabel: translate(t, 'cancel'),
          busy: restartBusy,
          onClose: cancelRestart,
          onConfirm: confirmRestart,
        }) : null,
      );
    }

    function Field({ id, label, hint, error, optional, full, children }) {
      const descriptions = [
        React.isValidElement(children) ? children.props['aria-describedby'] : null,
        hint ? `${id}-hint` : null,
        error ? `${id}-error` : null,
      ].filter(Boolean).join(' ') || undefined;
      const control = React.isValidElement(children) && (descriptions || error)
        ? React.cloneElement(children, {
          'aria-describedby': descriptions,
          'aria-invalid': error ? true : children.props['aria-invalid'],
        })
        : children;
      return h('div', { className: `at-field${full ? ' at-field-full' : ''}` },
        h('label', { className: 'at-label', htmlFor: id }, label, optional ? h('span', { className: 'at-optional' }, ` · ${optional}`) : null),
        control,
        hint ? h('p', { className: 'at-hint', id: `${id}-hint` }, hint) : null,
        error ? h('p', { className: 'at-field-error', id: `${id}-error`, role: 'alert' }, error) : null,
      );
    }

    function TeamModelDefaultsFields({ idPrefix = 'at-model-defaults', value, onChange, onValidityChange, disabled = false, t, hint }) {
      const defaults = normalizeModelDefaults(value);
      const { routes, failures = [], loading, error: loadError, errorDetail = '' } = React.useSyncExternalStore(
        subscribeModelCatalog,
        getModelCatalogSnapshot,
        getModelCatalogSnapshot,
      );
      const validityCallback = React.useRef(onValidityChange);
      validityCallback.current = onValidityChange;

      React.useEffect(() => {
        void refreshModelCatalog(t, { force: true });
      }, [t]);

      const selectionsValid = TASK_TYPES.every(taskType => {
        const selected = defaults[taskType];
        if (!selected) return true;
        if (loading || loadError) return false;
        return isModelRouteSelectable(modelRouteForDefault(routes, taskType, selected));
      });
      React.useEffect(() => {
        if (typeof validityCallback.current === 'function') validityCallback.current(selectionsValid);
      }, [selectionsValid]);

      const controlsDisabled = disabled || loading;
      const selectDefault = (taskType, nextValue) => {
        if (typeof onChange !== 'function') return;
        if (nextValue) {
          const route = modelRoutesForTaskType(routes, taskType)
            .find(candidate => modelDefaultValue(candidate) === nextValue);
          if (loadError || !isModelRouteSelectable(route)) return;
        }
        onChange({
          ...defaults,
          [taskType]: modelDefaultFromValue(nextValue),
        });
      };

      return h('fieldset', {
        className: 'at-model-defaults',
        disabled,
        'data-model-defaults-valid': selectionsValid ? 'true' : 'false',
        'aria-busy': loading ? true : undefined,
        'aria-labelledby': `${idPrefix}-legend`,
        'aria-describedby': `${idPrefix}-hint`,
      },
        h('legend', { className: 'at-model-defaults-legend', id: `${idPrefix}-legend` }, translate(t, 'teamModelDefaults')),
        h('p', { className: 'at-model-defaults-hint', id: `${idPrefix}-hint` }, hint || translate(t, 'teamModelDefaultsHint')),
        loading ? h('div', { className: 'at-model-defaults-status', role: 'status' }, h(Spinner), translate(t, 'modelDefaultsLoading')) : null,
        loadError || failures.length ? h('div', { className: 'at-model-defaults-error', role: 'alert' },
          loadError
            ? h('p', null, `${translate(t, 'modelDefaultsLoadFailed')} ${loadError}${errorDetail ? `（${errorDetail}）` : ''}`)
            : null,
          failures.length ? h('div', { className: 'at-model-defaults-provider-failures' },
            h('p', null, translate(t, 'modelDefaultsProviderFailures')),
            h('ul', null, failures.map(failure => h('li', { key: failure.id },
              `${failure.name || failure.id}：${failure.message || translate(t, 'modelDefaultsProviderUnavailable')}`))),
          ) : null,
          h(Button, {
            small: true,
            icon: 'refresh',
            onClick: () => refreshModelCatalog(t, { force: true }),
            disabled: disabled || loading,
          }, translate(t, 'modelDefaultsRetry')),
        ) : null,
        !loading && !loadError && !failures.length && !routes.length
          ? h('p', { className: 'at-model-defaults-status', role: 'status' }, translate(t, 'modelDefaultsEmpty'))
          : null,
        !loading && !loadError && !selectionsValid
          ? h('p', { className: 'at-model-defaults-error', role: 'alert' }, translate(t, 'modelDefaultsSelectionUnavailable'))
          : null,
        h('div', { className: 'at-model-defaults-grid' }, TASK_TYPES.map(taskType => {
          const fieldId = `${idPrefix}-${taskType}`;
          const taskRoutes = modelRoutesForTaskType(routes, taskType);
          const selected = defaults[taskType];
          const selectedValue = modelDefaultValue(selected);
          const selectedRoute = modelRouteForDefault(routes, taskType, selected);
          const selectedSelectable = isModelRouteSelectable(selectedRoute);
          const showSavedSelection = Boolean(selected) && !selectedSelectable;
          const savedLabel = selected
            ? selectedRoute
              ? modelRouteOptionLabel(t, selectedRoute)
              : `${selected.provider} / ${selected.model}（${translate(t, loading
                ? 'modelDefaultsSavedPending'
                : loadError ? 'modelDefaultsSavedUnverified' : 'modelDefaultsSavedUnavailable')}）`
            : '';
          const fieldHint = selected
            ? loadError
              ? translate(t, 'modelDefaultsSavedUnverifiedHint')
              : showSavedSelection ? translate(t, 'modelDefaultsCurrentUnavailable') : undefined
            : undefined;
          return h(Field, {
            key: taskType,
            id: fieldId,
            label: taskTypeLabel(t, taskType),
            hint: fieldHint,
          }, h('select', {
            id: fieldId,
            className: 'at-select',
            value: selectedValue,
            disabled: controlsDisabled,
            'aria-busy': loading ? true : undefined,
            onChange: event => selectDefault(taskType, event.target.value),
          },
            h('option', { value: '' }, translate(t, 'modelDefaultsAuto')),
            showSavedSelection ? h('option', { value: selectedValue, disabled: true }, savedLabel) : null,
            taskRoutes
              .filter(route => !showSavedSelection || modelDefaultValue(route) !== selectedValue)
              .map(route => h('option', {
                key: modelDefaultValue(route),
                value: modelDefaultValue(route),
                disabled: Boolean(loadError) || !isModelRouteSelectable(route),
              }, modelRouteOptionLabel(t, route))),
          ));
        })),
      );
    }

    function pushOverlay(panel) {
      if (!panel) return () => {};
      if (!overlayStack.includes(panel)) overlayStack.push(panel);
      return () => {
        const index = overlayStack.indexOf(panel);
        if (index >= 0) overlayStack.splice(index, 1);
      };
    }

    function isTopOverlay(panel) {
      return overlayStack[overlayStack.length - 1] === panel;
    }

    function focusableElements(root) {
      if (!root) return [];
      return Array.from(root.querySelectorAll(
        'button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])',
      )).filter(element => !element.closest('[hidden],[aria-hidden="true"]') && element.getClientRects().length > 0);
    }

    function MemberDocPath({ docPath, t }) {
      if (typeof docPath !== 'string' || !docPath.trim()) return null;
      return h('div', { className: 'at-member-docpath' },
        h('span', null, `${translate(t, 'memberDocPath')}：`),
        h('code', { className: 'at-docpath' }, docPath.trim()),
      );
    }

    function Dialog({ title, closeLabel, onClose, busy, className = '', backdropClassName = '', focusKey, describedBy, children }) {
      const panelRef = React.useRef(null);
      const titleId = React.useId();
      const closeRef = React.useRef(onClose);
      const busyRef = React.useRef(busy);
      closeRef.current = onClose;
      busyRef.current = busy;

      React.useEffect(() => pushOverlay(panelRef.current), []);

      React.useEffect(() => {
        const previous = document.activeElement;
        const panel = panelRef.current;
        const frame = window.requestAnimationFrame(() => {
          const preferred = panel && Array.from(panel.querySelectorAll('[data-autofocus="true"]'))
            .find(element => !element.matches(':disabled') && !element.closest('[hidden],[aria-hidden="true"]') && element.getClientRects().length > 0);
          (preferred || focusableElements(panel)[0] || panel).focus();
        });
        const onKeyDown = event => {
          if (!isTopOverlay(panel)) return;
          if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            if (!busyRef.current) closeRef.current();
            return;
          }
          if (event.key !== 'Tab') return;
          const items = focusableElements(panel);
          if (!items.length) {
            event.preventDefault();
            panel.focus();
            return;
          }
          const first = items[0];
          const last = items[items.length - 1];
          const active = document.activeElement;
          if (event.shiftKey && (active === first || !panel.contains(active))) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && (active === last || !panel.contains(active))) {
            event.preventDefault();
            first.focus();
          }
        };
        document.addEventListener('keydown', onKeyDown, true);
        return () => {
          window.cancelAnimationFrame(frame);
          document.removeEventListener('keydown', onKeyDown, true);
          if (previous && previous.isConnected && typeof previous.focus === 'function') previous.focus();
        };
      }, [titleId, title, focusKey]);

      return h('div', {
        className: `at-dialog-backdrop${backdropClassName ? ` ${backdropClassName}` : ''}`,
        onMouseDown: event => { if (event.target === event.currentTarget && !busy) onClose(); },
      }, h('section', {
        ref: panelRef, className: `at-dialog${className ? ` ${className}` : ''}`, role: 'dialog', 'aria-modal': true,
        'aria-labelledby': titleId, 'aria-describedby': describedBy, 'aria-busy': busy ? true : undefined, tabIndex: -1,
      },
        h('div', { className: 'at-dialog-head' },
          h('h2', { className: 'at-dialog-title', id: titleId }, title),
          h('button', { type: 'button', className: 'at-icon-button at-close-button', onClick: onClose, disabled: busy, 'aria-label': closeLabel }, '×'),
        ),
        children,
      ));
    }

    function FormError({ message, id, docked = false }) {
      const errorRef = React.useRef(null);
      React.useEffect(() => {
        if (!docked || !message || !errorRef.current || typeof errorRef.current.scrollIntoView !== 'function') return;
        errorRef.current.scrollIntoView({ block: 'nearest' });
      }, [docked, message, id]);
      if (!message) return null;
      return h('p', { ref: errorRef, className: `at-dialog-error${docked ? ' at-form-error' : ''}`, id, role: 'alert' }, message);
    }

    function SettingSwitch({ id, label, hint, status, checked, onChange, disabled, busy = false }) {
      const describedBy = [hint ? `${id}-hint` : null, status ? `${id}-status` : null].filter(Boolean).join(' ') || undefined;
      return h('div', { className: 'at-settings-row' },
        h('div', { className: 'at-settings-row-copy' },
          h('span', { className: 'at-settings-label', id: `${id}-label` }, label),
          hint ? h('p', { className: 'at-settings-hint', id: `${id}-hint` }, hint) : null,
          status ? h('p', { className: 'at-settings-hint', id: `${id}-status`, role: 'status' }, status) : null,
        ),
        h('div', { className: 'at-settings-control' },
          h('button', {
            id,
            type: 'button',
            role: 'switch',
            className: 'at-switch',
            'aria-checked': checked,
            'aria-labelledby': `${id}-label`,
            'aria-describedby': describedBy,
            'aria-busy': busy ? true : undefined,
            disabled: Boolean(disabled) || busy,
            onClick: () => onChange(!checked),
          },
            h('span', { className: 'at-switch-track', 'aria-hidden': true }),
            h('span', { className: 'at-switch-thumb', 'aria-hidden': true }),
          ),
        ),
      );
    }

    function SettingsForm({ controller, snapshot, t, onCancel, onSaved, onDirtyChange, draftOwner }) {
      const formId = React.useId();
      const draftOwnerId = draftOwner || formId;
      const settings = snapshot.settings;
      const [restoredDraft] = React.useState(() => readSettingsDraft(settings));
      const [draft, setDraft] = React.useState(() => restoredDraft ? restoredDraft.draft : normalizeSettings(settings));
      const [baseRevision, setBaseRevision] = React.useState(restoredDraft ? restoredDraft.baseRevision : settings.revision);
      const [conflict, setConflict] = React.useState(Boolean(restoredDraft && restoredDraft.conflict));
      const [saving, setSaving] = React.useState(false);
      const [error, setError] = React.useState('');
      const [saved, setSaved] = React.useState(false);
      const savingRef = React.useRef(false);
      savingRef.current = saving;
      const dirty = !settingsDraftEquals(draft, settings);
      const dirtyRef = React.useRef(dirty);
      const persistedDirtyRef = React.useRef(false);
      dirtyRef.current = dirty;
      React.useEffect(() => {
        if (onDirtyChange) onDirtyChange(dirty);
      }, [dirty, onDirtyChange]);
      React.useEffect(() => {
        if (dirty) writeSettingsDraft(draft, baseRevision, draftOwnerId);
        else if (persistedDirtyRef.current) clearSettingsDraft(draftOwnerId);
        persistedDirtyRef.current = dirty;
      }, [draft, baseRevision, dirty, draftOwnerId]);
      React.useEffect(() => {
        if (!dirty) return undefined;
        const onBeforeUnload = event => {
          event.preventDefault();
          event.returnValue = '';
        };
        window.addEventListener('beforeunload', onBeforeUnload);
        return () => window.removeEventListener('beforeunload', onBeforeUnload);
      }, [dirty]);
      const refreshIntervalOptions = REFRESH_INTERVALS.includes(draft.refreshIntervalMs)
        ? REFRESH_INTERVALS
        : [...REFRESH_INTERVALS, draft.refreshIntervalMs].sort((left, right) => left - right);

      React.useEffect(() => {
        if (savingRef.current) return;
        if (settings.revision === baseRevision) return;
        if (dirtyRef.current) {
          setConflict(true);
          return;
        }
        setDraft(normalizeSettings(settings));
        setBaseRevision(settings.revision);
        setConflict(false);
      }, [settings.revision]);

      const updateDrawer = (key, value) => {
        setDraft(current => ({ ...current, drawer: { ...current.drawer, [key]: value } }));
        setError('');
        setSaved(false);
      };

      const reset = () => {
        clearSettingsDraft(draftOwnerId);
        setDraft(normalizeSettings(settings));
        setBaseRevision(settings.revision);
        setConflict(false);
        setError('');
        setSaved(false);
      };

      const restoreDefaults = () => {
        setDraft({
          ...normalizeSettings(DEFAULT_SETTINGS),
          revision: baseRevision,
          updatedAt: settings.updatedAt,
        });
        setError('');
        setSaved(false);
      };

      const save = async event => {
        event.preventDefault();
        if (saving || !dirty || conflict) return;
        const drawerPatch = {};
        Object.keys(DEFAULT_SETTINGS.drawer).forEach(key => {
          if (draft.drawer[key] !== settings.drawer[key]) drawerPatch[key] = draft.drawer[key];
        });
        const patch = {};
        if (Object.keys(drawerPatch).length) patch.drawer = drawerPatch;
        if (draft.refreshIntervalMs !== settings.refreshIntervalMs) patch.refreshIntervalMs = draft.refreshIntervalMs;
        savingRef.current = true;
        setSaving(true);
        setError('');
        setSaved(false);
        try {
          const next = await controller.saveSettings(patch, baseRevision, t);
          setDraft(normalizeSettings(next));
          setBaseRevision(next.revision);
          setConflict(false);
          setSaved(true);
          if (onSaved) onSaved(next);
        } catch (saveError) {
          setSaved(false);
          if (saveError.code === 'SETTINGS_REVISION_CONFLICT' || saveError.status === 409) {
            setConflict(true);
            setError('');
          } else {
            setError(localizeError(saveError, t));
          }
        } finally {
            savingRef.current = false;
            setSaving(false);
        }
      };

      const selectRow = (id, label, value, options, onChange) => h('div', { className: 'at-settings-row' },
        h('div', { className: 'at-settings-row-copy' },
          h('label', { className: 'at-settings-label', htmlFor: id }, label),
        ),
        h('div', { className: 'at-settings-control' },
          h('select', {
            id,
            className: 'at-select',
            value,
            disabled: saving,
            onChange: event => { onChange(event.target.value); setError(''); setSaved(false); },
          }, options.map(option => h('option', { key: option.value, value: option.value }, option.label))),
        ),
      );

      return h('form', { className: 'at-settings-page', onSubmit: save, noValidate: true },
        h('p', { className: 'at-settings-page-intro' }, translate(t, 'settingsSubtitle')),
        error && !conflict ? h('p', { className: 'at-settings-error', role: 'alert' }, error) : null,
        conflict ? h('div', { className: 'at-conflict', role: 'alert' },
          h('p', { className: 'at-conflict-title' }, translate(t, 'settingsConflict')),
          h(Button, { small: true, onClick: reset, disabled: saving }, translate(t, 'loadLatestSettings')),
        ) : null,
        saved ? h('p', { className: 'at-settings-status', role: 'status' }, translate(t, 'settingsSaved')) : null,
        h('section', { className: 'at-settings-group', 'aria-label': translate(t, 'drawerSettings') },
          selectRow(`${formId}-project-scope`, translate(t, 'projectScope'), draft.drawer.projectScope, [
            { value: 'active', label: translate(t, 'projectScopeActive') },
            { value: 'all', label: translate(t, 'projectScopeAll') },
          ], value => updateDrawer('projectScope', value)),
          selectRow(`${formId}-sort`, translate(t, 'sort'), draft.drawer.sort, [
            { value: 'attention', label: translate(t, 'sortAttention') },
            { value: 'recent', label: translate(t, 'sortRecent') },
            { value: 'name', label: translate(t, 'sortName') },
          ], value => updateDrawer('sort', value)),
          selectRow(`${formId}-density`, translate(t, 'density'), draft.drawer.density, [
            { value: 'compact', label: translate(t, 'densityCompact') },
            { value: 'comfortable', label: translate(t, 'densityComfortable') },
          ], value => updateDrawer('density', value)),
          h(SettingSwitch, {
            id: `${formId}-show-metrics`,
            label: translate(t, 'showMetrics'),
            hint: translate(t, 'showMetricsHint'),
            checked: draft.drawer.showMetrics,
            disabled: saving,
            onChange: value => updateDrawer('showMetrics', value),
          }),
          h(SettingSwitch, {
            id: `${formId}-auto-expand`,
            label: translate(t, 'autoExpandFirst'),
            hint: translate(t, 'autoExpandFirstHint'),
            checked: draft.drawer.autoExpandFirst,
            disabled: saving,
            onChange: value => updateDrawer('autoExpandFirst', value),
          }),
        ),
        h('section', { className: 'at-settings-group', 'aria-label': translate(t, 'refreshInterval') },
          selectRow(`${formId}-refresh-interval`, translate(t, 'refreshInterval'), draft.refreshIntervalMs,
            refreshIntervalOptions.map(interval => ({
              value: interval,
              label: interval === 0 ? translate(t, 'refreshManual') : translate(t, 'refreshEvery', { seconds: interval / 1000 }),
            })),
            value => { setDraft(current => ({ ...current, refreshIntervalMs: Number(value) })); setError(''); setSaved(false); },
          ),
        ),
        h('div', { className: 'at-form-actions' },
          h(Button, { onClick: restoreDefaults, disabled: saving }, translate(t, 'restoreDefaults')),
          h(Button, { onClick: () => { if (onCancel) onCancel(dirty); else reset(); }, disabled: saving }, translate(t, 'cancel')),
          h(Button, { type: 'submit', variant: 'primary', busy: saving, disabled: !dirty || conflict }, saving ? translate(t, 'saving') : translate(t, 'save')),
        ),
      );
    }

    function makeCustomExpertDraft(expert) {
      const source = expert && typeof expert === 'object' ? expert : {};
      return {
        name: source.name || '',
        nameEn: source.nameEn || '',
        description: source.description || '',
        emoji: source.emoji || '',
        division: source.division || 'engineering',
        divisionZh: source.divisionZh || '',
        role: source.role || '',
        skills: Array.isArray(source.skills) ? source.skills.join(', ') : '',
        persona: source.persona || '',
        enabled: typeof source.enabled === 'boolean' ? source.enabled : true,
      };
    }

    function CustomExpertDialog({ controller, snapshot, t, expert, onClose, onSaved }) {
      const idPrefix = React.useId();
      const customExperts = Array.isArray(snapshot.customExperts) ? snapshot.customExperts : [];
      const latestExpert = expert && expert.id
        ? customExperts.find(item => String(item.id) === String(expert.id)) || expert
        : expert;
      const [draft, setDraft] = React.useState(() => makeCustomExpertDraft(expert));
      const [baseline, setBaseline] = React.useState(() => JSON.stringify(makeCustomExpertDraft(expert)));
      const [baseRevision, setBaseRevision] = React.useState(expert && expert.revision ? expert.revision : 0);
      const [saving, setSaving] = React.useState(false);
      const [error, setError] = React.useState('');
      const [fieldErrors, setFieldErrors] = React.useState({});
      const [conflict, setConflict] = React.useState(false);
      const [confirmDiscard, setConfirmDiscard] = React.useState(false);
      const savingRef = React.useRef(false);
      const dirtyRef = React.useRef(false);
      const dirty = JSON.stringify(draft) !== baseline;
      dirtyRef.current = dirty;
      savingRef.current = saving;

      const requestClose = () => {
        if (savingRef.current) return;
        if (dirtyRef.current) {
          setConfirmDiscard(true);
          return;
        }
        onClose();
      };

      const loadDraft = source => {
        const next = makeCustomExpertDraft(source);
        setDraft(next);
        setBaseline(JSON.stringify(next));
        setBaseRevision(source && source.revision ? source.revision : 0);
        setFieldErrors({});
        setError('');
        setConflict(false);
      };

      React.useEffect(() => {
        if (!expert || !latestExpert) return;
        const revision = latestExpert.revision || 0;
        if (revision === baseRevision) return;
        if (dirtyRef.current) {
          setConflict(true);
          return;
        }
        loadDraft(latestExpert);
      }, [latestExpert && latestExpert.revision]);

      const update = (key, value) => {
        setDraft(current => ({ ...current, [key]: value }));
        setFieldErrors(current => ({ ...current, [key]: '' }));
        setError('');
      };

      const submit = async event => {
        event.preventDefault();
        if (savingRef.current || conflict) return;
        const required = ['name', 'persona'];
        const nextErrors = {};
        required.forEach(key => { if (!String(draft[key] || '').trim()) nextErrors[key] = translate(t, 'customExpertRequired'); });
        setFieldErrors(nextErrors);
        if (Object.keys(nextErrors).length) return;
        const payload = {
          name: draft.name.trim(),
          nameEn: draft.nameEn.trim(),
          description: draft.description.trim(),
          emoji: draft.emoji.trim() || '🤖',
          division: draft.division,
          divisionZh: draft.divisionZh.trim() || expertDivisionLabel(draft.division),
          role: draft.role.trim(),
          skills: normalizeStringList(draft.skills),
          persona: draft.persona.trim(),
          enabled: draft.enabled,
        };
        savingRef.current = true;
        setSaving(true);
        setError('');
        try {
          const editing = Boolean(expert && expert.id);
          const result = await postAction(editing ? 'updateCustomExpert' : 'createCustomExpert', editing
            ? { customExpertId: expert.id, expectedRevision: baseRevision, ...payload }
            : payload, t);
          const refreshed = await controller.refresh(true);
          if (onSaved) onSaved(result && result.expert ? result.expert : null, editing, refreshed);
          onClose();
        } catch (saveError) {
          if (saveError.code === 'CUSTOM_EXPERT_REVISION_CONFLICT' || saveError.status === 409 && !saveError.code) {
            setConflict(true);
            setError('');
            await controller.refresh(true);
          } else {
            setError(localizeError(saveError, t));
          }
        } finally {
          savingRef.current = false;
          setSaving(false);
        }
      };

      const iconOptions = draft.emoji && !CUSTOM_EXPERT_ICON_OPTIONS.some(option => option.value === draft.emoji)
        ? [{ value: draft.emoji, labelKey: '' }, ...CUSTOM_EXPERT_ICON_OPTIONS]
        : CUSTOM_EXPERT_ICON_OPTIONS;

      return h(Dialog, {
        title: translate(t, expert && expert.id ? 'customExpertEditTitle' : 'customExpertCreateTitle'),
        closeLabel: translate(t, 'close'), onClose: requestClose, busy: saving, className: 'at-expert-dialog', backdropClassName: 'at-expert-dialog-backdrop',
      }, h('form', { className: 'at-expert-form', onSubmit: submit, noValidate: true },
        conflict ? h('div', { className: 'at-conflict', role: 'alert' },
          h('div', null,
            h('p', { className: 'at-conflict-title' }, translate(t, 'customExpertConflictTitle')),
            h('p', { className: 'at-conflict-body' }, translate(t, 'customExpertConflictBody')),
          ),
          h(Button, { small: true, onClick: () => loadDraft(latestExpert), disabled: saving }, translate(t, 'loadLatestCustomExpert')),
        ) : null,
        h('section', { className: 'at-expert-form-section', 'aria-labelledby': `${idPrefix}-identity-title` },
          h('h3', { className: 'at-expert-form-section-title', id: `${idPrefix}-identity-title` }, translate(t, 'customExpertIdentitySection')),
          h('div', { className: 'at-form-grid' },
            h(Field, { id: `${idPrefix}-emoji`, label: translate(t, 'customExpertEmoji'), hint: translate(t, 'customExpertIconHint') },
              h('select', {
                id: `${idPrefix}-emoji`, className: 'at-select', value: draft.emoji, disabled: saving,
                onChange: event => update('emoji', event.target.value),
              }, iconOptions.map(option => h('option', {
                key: option.value || 'auto', value: option.value,
              }, option.labelKey ? translate(t, option.labelKey) : option.value))),
            ),
            h('div', { className: 'at-expert-icon-preview', 'aria-live': 'polite' },
              h('span', { className: 'at-expert-avatar', 'aria-hidden': true }, draft.emoji || '🤖'),
              h('div', { className: 'at-expert-icon-preview-copy' },
                h('span', { className: 'at-expert-icon-preview-label' }, translate(t, 'customExpertIconPreview')),
                h('span', { className: 'at-expert-icon-preview-value' }, draft.emoji || translate(t, 'customExpertIconAuto')),
              ),
            ),
            h(Field, { id: `${idPrefix}-name`, label: translate(t, 'name'), error: fieldErrors.name },
              h('input', {
                id: `${idPrefix}-name`, className: 'at-input', value: draft.name, disabled: saving, required: true,
                'data-autofocus': 'true', onChange: event => update('name', event.target.value),
              }),
            ),
            h(Field, { id: `${idPrefix}-name-en`, label: translate(t, 'customExpertNameEn'), optional: translate(t, 'optional') },
              h('input', {
                id: `${idPrefix}-name-en`, className: 'at-input', value: draft.nameEn, disabled: saving,
                onChange: event => update('nameEn', event.target.value),
              }),
            ),
          ),
        ),
        h('section', { className: 'at-expert-form-section', 'aria-labelledby': `${idPrefix}-classification-title` },
          h('h3', { className: 'at-expert-form-section-title', id: `${idPrefix}-classification-title` }, translate(t, 'customExpertClassificationSection')),
          h('div', { className: 'at-form-grid' },
            h(Field, { id: `${idPrefix}-division`, label: translate(t, 'expertDivisionFilter') },
              h('select', {
                id: `${idPrefix}-division`, className: 'at-select', value: draft.division, disabled: saving,
                onChange: event => update('division', event.target.value),
              }, EXPERT_DIVISIONS.map(item => h('option', { key: item.value, value: item.value }, item.label))),
            ),
            h(Field, { id: `${idPrefix}-division-zh`, label: translate(t, 'customExpertDivisionZh'), optional: translate(t, 'optional') },
              h('input', {
                id: `${idPrefix}-division-zh`, className: 'at-input', value: draft.divisionZh, disabled: saving,
                onChange: event => update('divisionZh', event.target.value),
              }),
            ),
            h(Field, { id: `${idPrefix}-role`, label: translate(t, 'role'), error: fieldErrors.role, full: true },
              h('input', {
                id: `${idPrefix}-role`, className: 'at-input', value: draft.role, disabled: saving,
                placeholder: translate(t, 'rolePlaceholder'), onChange: event => update('role', event.target.value),
              }),
            ),
          ),
        ),
        h('section', { className: 'at-expert-form-section', 'aria-labelledby': `${idPrefix}-behavior-title` },
          h('h3', { className: 'at-expert-form-section-title', id: `${idPrefix}-behavior-title` }, translate(t, 'customExpertBehaviorSection')),
          h('div', { className: 'at-form-grid' },
            h(Field, { id: `${idPrefix}-description`, label: translate(t, 'description'), error: fieldErrors.description, full: true },
              h('textarea', {
                id: `${idPrefix}-description`, className: 'at-textarea', value: draft.description, disabled: saving,
                onChange: event => update('description', event.target.value),
              }),
            ),
            h(Field, { id: `${idPrefix}-skills`, label: translate(t, 'skills'), hint: translate(t, 'skillsHint'), optional: translate(t, 'optional'), full: true },
              h('input', {
                id: `${idPrefix}-skills`, className: 'at-input', value: draft.skills, disabled: saving,
                placeholder: translate(t, 'skillsPlaceholder'), onChange: event => update('skills', event.target.value),
              }),
            ),
            h(Field, { id: `${idPrefix}-persona`, label: translate(t, 'customExpertPersona'), hint: translate(t, 'customExpertPersonaHint'), error: fieldErrors.persona, full: true },
              h('textarea', {
                id: `${idPrefix}-persona`, className: 'at-textarea', value: draft.persona, disabled: saving, required: true,
                placeholder: translate(t, 'customExpertPersonaHint'), onChange: event => update('persona', event.target.value),
              }),
            ),
          ),
        ),
        h('section', { className: 'at-expert-form-section', 'aria-labelledby': `${idPrefix}-status-title` },
          h('h3', { className: 'at-expert-form-section-title', id: `${idPrefix}-status-title` }, translate(t, 'customExpertStatusSection')),
          h(SettingSwitch, {
            id: `${idPrefix}-enabled`, label: translate(t, 'customExpertEnabled'), hint: translate(t, 'customExpertEnabledHint'),
            checked: draft.enabled, disabled: saving, onChange: value => update('enabled', value),
          }),
        ),
        confirmDiscard ? h('div', { className: 'at-conflict', role: 'alert' },
          h('div', null,
            h('p', { className: 'at-conflict-title' }, translate(t, 'discardChangesTitle')),
            h('p', { className: 'at-conflict-body' }, translate(t, 'discardChangesBody')),
          ),
          h('div', { className: 'at-detail-actions' },
            h(Button, { small: true, onClick: () => setConfirmDiscard(false), disabled: saving }, translate(t, 'continueEditing')),
            h(Button, { small: true, variant: 'danger', onClick: onClose, disabled: saving }, translate(t, 'discardChanges')),
          ),
        ) : null,
        h('div', { className: 'at-dialog-footer' },
          h(FormError, { message: error, docked: true }),
          h('div', { className: 'at-form-actions' },
            h(Button, { onClick: requestClose, disabled: saving }, translate(t, 'cancel')),
            h(Button, { type: 'submit', variant: 'primary', busy: saving, disabled: conflict }, saving ? translate(t, 'saving') : translate(t, 'save')),
          ),
        ),
      ));
    }

    function ExpertCard({ expert, projects, t, busy, managing, onAdd, onEdit, onToggle, onDelete }) {
      const pickerId = React.useId();
      const pickerPanelId = `${pickerId}-panel`;
      const [choosingProject, setChoosingProject] = React.useState(false);
      const [projectId, setProjectId] = React.useState('');
      const selectedProject = projects.find(project => String(project.id) === String(projectId));
      const alreadyAdded = Boolean(selectedProject && projectHasExpertById(selectedProject, expert));
      const confirmAdd = async () => {
        if (!projectId || busy || alreadyAdded) return;
        const ok = await onAdd(expert, projectId);
        if (ok) {
          setChoosingProject(false);
          setProjectId('');
        }
      };
      return h('article', { className: 'at-expert-card' },
        h('div', { className: 'at-expert-card-head' },
          h('span', { className: 'at-expert-avatar', 'aria-hidden': true }, expertEmoji(expert)),
          h('div', { className: 'at-expert-card-heading' },
            h('h3', { className: 'at-expert-name' }, expertDisplayName(expert)),
            expert.nameEn ? h('div', { className: 'at-expert-name-en' }, expert.nameEn) : null,
          ),
        ),
        h('div', { className: 'at-expert-badges' },
          h(Badge, { tone: 'brand' }, expertDivisionLabel(expert.division, expert.divisionZh)),
          h(Badge, { tone: expert.enabled ? 'success' : '' }, translate(t, isLocalCustomExpert(expert)
            ? expert.enabled ? 'expertStatusEnabled' : 'expertStatusDisabled'
            : expert.enabled ? 'expertEnabled' : 'expertDisabled')),
          h(Badge, null, expertSourceLabel(t, expert)),
          expert.conflict ? h(Badge, { tone: 'error' }, translate(t, 'expertConflict')) : null,
        ),
        !expert.enabled ? h('p', { className: 'at-hint', style: { marginTop: '8px' } },
          translate(t, isLocalCustomExpert(expert) ? 'customExpertDisabledHint' : 'expertDisabledHint')) : null,
        h('p', { className: 'at-expert-description' }, expertDisplayDescription(expert)),
        h('div', { className: 'at-expert-card-actions' },
          isLocalCustomExpert(expert) ? h(React.Fragment, null,
            h(Button, { small: true, disabled: managing, onClick: () => onEdit(expert) }, translate(t, 'edit')),
            h(Button, { small: true, disabled: managing, onClick: () => onToggle(expert) },
              translate(t, expert.enabled ? 'disableExpert' : 'enableExpert')),
            h(Button, { small: true, variant: 'danger', disabled: managing, onClick: () => onDelete(expert) }, translate(t, 'delete')),
          ) : null,
          h(Button, {
            small: true,
            variant: 'primary',
            busy,
            disabled: expert.conflict || managing || isLocalCustomExpert(expert) && !expert.enabled,
            onClick: () => setChoosingProject(current => !current),
            'aria-expanded': choosingProject,
            'aria-controls': pickerPanelId,
            'aria-label': `${translate(t, 'expertAddToProject')}: ${expertDisplayName(expert)}`,
          }, translate(t, 'expertAddToProject')),
        ),
        choosingProject ? h('div', { id: pickerPanelId, className: 'at-expert-project-picker' },
          h('label', { className: 'at-expert-project-picker-label', htmlFor: pickerId }, translate(t, 'expertSelectProject')),
          projects.length ? h('select', {
            id: pickerId,
            className: 'at-select',
            value: projectId,
            disabled: busy || managing,
            onChange: event => setProjectId(event.target.value),
          },
            h('option', { value: '' }, translate(t, 'expertSelectProjectPlaceholder')),
            projects.map(project => {
              const added = projectHasExpertById(project, expert);
              return h('option', { key: project.id, value: project.id, disabled: added },
                `${project.name}${added ? `（${translate(t, 'expertAlreadyInProject')}）` : ''}`);
            }),
          ) : h('p', { className: 'at-hint' }, translate(t, 'expertNoProjects')),
          h('div', { className: 'at-expert-project-picker-actions' },
            h(Button, { small: true, onClick: () => { setChoosingProject(false); setProjectId(''); }, disabled: busy }, translate(t, 'cancel')),
            h(Button, { small: true, variant: 'primary', busy, disabled: !projectId || alreadyAdded, onClick: confirmAdd }, translate(t, 'expertConfirmAdd')),
          ),
        ) : null,
      );
    }

    function ExpertLibrary({ controller, snapshot, t, locale, showHeading = true, active = true }) {
      const idPrefix = React.useId();
      const [query, setQuery] = React.useState('');
      const debouncedQuery = useDebouncedValue(query, 180);
      const [division, setDivision] = React.useState('all');
      const [source, setSource] = React.useState('all');
      const [status, setStatus] = React.useState('all');
      const [syncing, setSyncing] = React.useState(false);
      const [addingSlug, setAddingSlug] = React.useState('');
      const [syncError, setSyncError] = React.useState('');
      const [actionError, setActionError] = React.useState('');
      const [notice, setNotice] = React.useState(null);
      const [refreshRetry, setRefreshRetry] = React.useState('');
      const [retrying, setRetrying] = React.useState(false);
      const [editor, setEditor] = React.useState(null);
      const [deleting, setDeleting] = React.useState(null);
      const [managingSlug, setManagingSlug] = React.useState('');
      const mountedRef = React.useRef(true);
      const searchRef = React.useRef(null);
      const focusedRef = React.useRef(false);
      const experts = snapshotExperts(snapshot);
      const projects = Array.isArray(snapshot.projects) ? snapshot.projects : [];
      const expertImport = snapshot.expertImport && typeof snapshot.expertImport === 'object' ? snapshot.expertImport : {};
      const filtered = React.useMemo(() => filterExperts(experts, {
        query: debouncedQuery,
        division,
        source,
        status,
      }), [experts, debouncedQuery, division, source, status]);
      const divisionCounts = React.useMemo(() => {
        const counts = {};
        experts.forEach(expert => { counts[expert.division] = (counts[expert.division] || 0) + 1; });
        return counts;
      }, [experts]);
      const activeFilters = Boolean(query || division !== 'all' || source !== 'all' || status !== 'all');
      const errorMessage = syncError || actionError
        || expertImportErrorMessage(expertImport, t)
        || snapshot.error;

      React.useEffect(() => {
        mountedRef.current = true;
        return () => { mountedRef.current = false; };
      }, []);

      React.useEffect(() => {
        if (!active || focusedRef.current || !experts.length) return;
        focusedRef.current = true;
        if (searchRef.current) searchRef.current.focus();
      }, [active, experts.length]);

      const clearFilters = () => {
        setQuery('');
        setDivision('all');
        setSource('all');
        setStatus('all');
      };

      const syncExperts = async () => {
        if (syncing) return;
        setSyncing(true);
        setSyncError('');
        setActionError('');
        setNotice(null);
        setRefreshRetry('');
        try {
          await postAction('importExperts', {}, t);
          const refreshed = await controller.refresh(true);
          if (mountedRef.current) {
            if (refreshed) {
              setNotice({ tone: 'success', message: translate(t, 'expertsSynced') });
            } else {
              setNotice({ tone: 'error', message: translate(t, 'actionSubmittedRefreshFailed') });
              setRefreshRetry('sync');
            }
          }
        } catch (syncFailure) {
          if (mountedRef.current) setSyncError(localizeError(syncFailure, t));
        } finally {
          if (mountedRef.current) setSyncing(false);
        }
      };

      const addExpertToProject = async (expert, projectId) => {
        if (addingSlug) return false;
        setAddingSlug(expert.slug);
        setActionError('');
        setNotice(null);
        setRefreshRetry('');
        try {
          await postAction('addMember', {
            projectId,
            ...(isLocalCustomExpert(expert) ? { customExpertId: expert.id } : { expertSlug: expert.slug, expertDivision: expert.division }),
          }, t);
          const refreshed = await controller.refresh(true);
          if (mountedRef.current) {
            if (refreshed) {
              setNotice({ tone: 'success', message: translate(t, 'expertAddedSuccess') });
            } else {
              setNotice({ tone: 'error', message: translate(t, 'actionSubmittedRefreshFailed') });
              setRefreshRetry('add');
            }
          }
          return true;
        } catch (addFailure) {
          if (mountedRef.current) setActionError(localizeError(addFailure, t));
          return false;
        } finally {
          if (mountedRef.current) setAddingSlug('');
        }
      };

      const retryRefresh = async () => {
        if (retrying) return;
        setRetrying(true);
        const refreshed = await controller.refresh(true);
        if (mountedRef.current) {
          if (refreshed) {
            setNotice({ tone: 'success', message: translate(t, 'refreshRetried') });
            setRefreshRetry('');
          } else {
            setNotice({ tone: 'error', message: translate(t, 'actionSubmittedRefreshFailed') });
          }
          setRetrying(false);
        }
      };

      const toggleCustomExpert = async expert => {
        if (managingSlug) return;
        setManagingSlug(expert.slug);
        setActionError('');
        setNotice(null);
        try {
          await postAction('updateCustomExpert', {
            customExpertId: expert.id,
            expectedRevision: expert.revision || 0,
            enabled: !expert.enabled,
          }, t);
          const refreshed = await controller.refresh(true);
          if (mountedRef.current) setNotice({
            tone: refreshed ? 'success' : 'error',
            message: translate(t, refreshed ? 'customExpertStatusUpdated' : 'actionSubmittedRefreshFailed'),
          });
        } catch (toggleError) {
          if (mountedRef.current) setActionError(localizeError(toggleError, t));
        } finally {
          if (mountedRef.current) setManagingSlug('');
        }
      };

      const deleteCustomExpert = async () => {
        if (!deleting || managingSlug) return;
        setManagingSlug(deleting.slug);
        setActionError('');
        setNotice(null);
        try {
          await postAction('deleteCustomExpert', {
            customExpertId: deleting.id,
            expectedRevision: deleting.revision || 0,
          }, t);
          const refreshed = await controller.refresh(true);
          if (mountedRef.current) {
            setDeleting(null);
            setNotice({
              tone: refreshed ? 'success' : 'error',
              message: translate(t, refreshed ? 'customExpertDeleted' : 'actionSubmittedRefreshFailed'),
            });
          }
        } catch (deleteError) {
          if (mountedRef.current) {
            setDeleting(null);
            if (deleteError.status === 409) await controller.refresh(true);
            setActionError(deleteError.code === 'CUSTOM_EXPERT_IN_USE'
              ? translate(t, 'customExpertDeleteReferenced')
              : deleteError.status === 409 || deleteError.code === 'CUSTOM_EXPERT_REVISION_CONFLICT'
                ? translate(t, 'dataUpdatedRetry')
                : localizeError(deleteError, t));
          }
        } finally {
          if (mountedRef.current) setManagingSlug('');
        }
      };

      const dismissError = () => {
        setSyncError('');
        setActionError('');
        if (expertImport.error || expertImport.errorCode || snapshot.error || snapshot.errorCode) void controller.refresh(true);
      };

      let content;
      if (!snapshot.loaded) {
        content = h('div', { className: 'at-loading', role: 'status' }, h(Spinner), translate(t, 'loadingExperts'));
      } else if (!snapshot.hasData) {
        content = h('div', { className: 'at-empty at-drawer-empty' },
          h('h3', { className: 'at-empty-title' }, translate(t, 'expertLoadFailed')),
          h('p', { className: 'at-empty-body' }, snapshot.error || translate(t, 'error_network')),
          h(Button, { icon: 'refresh', onClick: () => controller.refresh(true), busy: snapshot.refreshing }, translate(t, 'retry')),
        );
      } else if (!experts.length) {
        content = h('div', { className: 'at-empty at-drawer-empty' },
          h('h3', { className: 'at-empty-title' }, translate(t, 'noExpertsTitle')),
          h('p', { className: 'at-empty-body' }, translate(t, 'noExpertsBody')),
          h('div', { className: 'at-empty-actions' },
            h(Button, { icon: 'refresh', variant: 'primary', onClick: syncExperts, busy: syncing }, syncing ? translate(t, 'syncingExperts') : translate(t, 'syncExperts')),
            h(Button, { icon: 'plus', onClick: () => setEditor({ expert: null }) }, translate(t, 'customExpertCreate')),
          ),
        );
      } else if (!filtered.length) {
        content = h('div', { className: 'at-empty at-drawer-empty' },
          h('h3', { className: 'at-empty-title' }, translate(t, 'noExpertResultsTitle')),
          h('p', { className: 'at-empty-body' }, translate(t, 'noExpertResultsBody')),
          h(Button, { onClick: clearFilters }, translate(t, 'clearExpertFilters')),
        );
      } else {
        content = h('div', { className: 'at-expert-grid' }, filtered.map(expert => h(ExpertCard, {
          key: expert.slug,
          expert,
          projects,
          t,
          busy: addingSlug === expert.slug,
          managing: Boolean(managingSlug),
          onAdd: addExpertToProject,
          onEdit: selected => setEditor({ expert: selected }),
          onToggle: toggleCustomExpert,
          onDelete: selected => setDeleting(selected),
        })));
      }

      return h('section', { className: 'at-expert-library', 'aria-label': translate(t, 'expertsTitle') },
        h('div', { className: 'at-expert-library-head' },
          h('div', { className: 'at-expert-library-heading' },
            showHeading ? h('h2', { className: 'at-expert-library-title' }, translate(t, 'expertsTitle')) : null,
            showHeading ? h('p', { className: 'at-expert-library-subtitle' }, translate(t, 'expertsSubtitle')) : null,
            h('p', { className: 'at-expert-library-meta' },
              h('span', null, translate(t, 'expertsCount', { count: experts.length })),
              expertImport.importedAt ? h('span', null, translate(t, 'expertLastSynced', { time: formatTime(expertImport.importedAt, locale, t) })) : null,
              expertImport.version ? h('span', null, translate(t, 'expertImportVersion', { version: expertImport.version })) : null,
            ),
          ),
          h('div', { className: 'at-detail-actions' },
            h(Button, { icon: 'plus', onClick: () => setEditor({ expert: null }) }, translate(t, 'customExpertCreate')),
            h(Button, { icon: 'refresh', variant: 'primary', onClick: syncExperts, busy: syncing }, syncing ? translate(t, 'syncingExperts') : translate(t, 'syncExperts')),
          ),
        ),
        h(Notice, {
          notice: notice,
          onDismiss: () => { setNotice(null); setRefreshRetry(''); },
          dismissLabel: translate(t, 'dismiss'),
        }),
        refreshRetry ? h('div', { className: 'at-expert-refresh-retry' },
          h(Button, { icon: 'refresh', small: true, onClick: retryRefresh, busy: retrying || snapshot.refreshing }, translate(t, 'retry')),
        ) : null,
        errorMessage && snapshot.hasData ? h(Notice, {
          notice: { tone: 'error', message: errorMessage },
          onDismiss: dismissError,
          dismissLabel: translate(t, expertImport.error || expertImport.errorCode || snapshot.error || snapshot.errorCode ? 'retry' : 'dismiss'),
        }) : null,
        h('div', { className: 'at-expert-toolbar' },
          h('label', { className: 'at-expert-search', htmlFor: `${idPrefix}-search` },
            h('span', { className: 'at-expert-search-icon' }, h(Icon, { name: 'search', size: 15 })),
            h('input', {
              id: `${idPrefix}-search`,
              ref: searchRef,
              type: 'search',
              className: 'at-input',
              value: query,
              disabled: !experts.length,
              placeholder: translate(t, 'expertSearchPlaceholder'),
              'aria-label': translate(t, 'expertSearchLabel'),
              'data-autofocus': experts.length ? 'true' : undefined,
              onChange: event => setQuery(event.target.value),
            }),
          ),
          h('div', { className: 'at-expert-filters' },
            h('label', { className: 'at-expert-filter', htmlFor: `${idPrefix}-division` },
              h('span', { className: 'at-expert-filter-label' }, translate(t, 'expertDivisionFilter')),
              h('select', {
                id: `${idPrefix}-division`,
                className: 'at-select',
                value: division,
                disabled: !experts.length,
                onChange: event => setDivision(event.target.value),
              },
                h('option', { value: 'all' }, `${translate(t, 'allExpertDivisions')} (${experts.length})`),
                EXPERT_DIVISIONS.map(item => h('option', { key: item.value, value: item.value }, `${item.label} (${divisionCounts[item.value] || 0})`)),
              ),
            ),
            h('label', { className: 'at-expert-filter', htmlFor: `${idPrefix}-source` },
              h('span', { className: 'at-expert-filter-label' }, translate(t, 'expertSourceFilter')),
              h('select', {
                id: `${idPrefix}-source`,
                className: 'at-select',
                value: source,
                disabled: !experts.length,
                onChange: event => setSource(event.target.value),
              },
                h('option', { value: 'all' }, translate(t, 'expertSourceAll')),
                h('option', { value: 'builtin' }, translate(t, 'expertSourceBuiltin')),
                h('option', { value: 'custom' }, translate(t, 'expertSourceCustom')),
                h('option', { value: 'local' }, translate(t, 'expertSourceLocalCustom')),
              ),
            ),
            h('label', { className: 'at-expert-filter', htmlFor: `${idPrefix}-status` },
              h('span', { className: 'at-expert-filter-label' }, translate(t, 'expertStatusFilter')),
              h('select', {
                id: `${idPrefix}-status`,
                className: 'at-select',
                value: status,
                disabled: !experts.length,
                onChange: event => setStatus(event.target.value),
              },
                h('option', { value: 'all' }, translate(t, 'expertStatusAll')),
                h('option', { value: 'enabled' }, translate(t, 'expertStatusEnabled')),
                h('option', { value: 'disabled' }, translate(t, 'expertStatusDisabled')),
                h('option', { value: 'conflict' }, translate(t, 'expertStatusConflict')),
              ),
            ),
          ),
        ),
        experts.length ? h('div', { className: 'at-expert-results', role: 'status', 'aria-live': 'polite', 'aria-atomic': true },
          h('span', null, translate(t, 'expertResultCount', { shown: filtered.length, total: experts.length })),
          activeFilters ? h('button', { type: 'button', className: 'at-link-button', onClick: clearFilters }, translate(t, 'clearExpertFilters')) : null,
        ) : null,
        content,
        editor ? h(CustomExpertDialog, {
          key: editor.expert && editor.expert.id ? editor.expert.id : 'new-custom-expert',
          controller, snapshot, t, expert: editor.expert,
          onClose: () => setEditor(null),
          onSaved: (savedExpert, editing, refreshed) => setNotice({
            tone: refreshed ? 'success' : 'error',
            message: translate(t, refreshed ? editing ? 'customExpertUpdated' : 'customExpertCreated' : 'actionSubmittedRefreshFailed'),
          }),
        }) : null,
        deleting ? h(ConfirmDialog, {
          title: translate(t, 'confirmDelete'),
          message: translate(t, 'customExpertDeleteConfirm', { name: expertDisplayName(deleting) }),
          confirmLabel: translate(t, 'delete'), cancelLabel: translate(t, 'cancel'), busy: Boolean(managingSlug),
          onClose: () => { if (!managingSlug) setDeleting(null); }, onConfirm: deleteCustomExpert,
        }) : null,
      );
    }

    function ExpertLibraryPanel({ open, onClose, controller, snapshot, t, locale }) {
      if (!open) return null;
      return h(Dialog, {
        title: translate(t, 'expertsTitle'),
        closeLabel: translate(t, 'close'),
        onClose,
        className: 'at-expert-dialog',
        backdropClassName: 'at-expert-dialog-backdrop',
      }, h(ExpertLibrary, { controller, snapshot, t, locale, showHeading: false }));
    }

    function ConfirmDialog({ title, message, confirmLabel, cancelLabel, busy, onClose, onConfirm, error = '' }) {
      const messageId = React.useId();
      const errorId = React.useId();
      return h(Dialog, { title, closeLabel: cancelLabel, onClose, busy, describedBy: messageId },
        h('p', { className: 'at-confirm-copy', id: messageId }, message),
        h(FormError, { message: error, id: errorId }),
        h('div', { className: 'at-form-actions' },
          h(Button, { onClick: onClose, disabled: busy }, cancelLabel),
          h(Button, { variant: 'danger', busy, onClick: onConfirm }, confirmLabel),
        ),
      );
    }

    function makeTeamDraft(team, experts, copy = false, idPrefix = 'member') {
      const source = team && typeof team === 'object' ? team : {};
      const sourceMembers = Array.isArray(source.members) ? source.members : [];
      return {
        name: copy && source.name ? `${source.name} 副本` : source.name || '',
        description: source.description || '',
        goal: source.goal || '',
        tags: Array.isArray(source.tags) ? source.tags.join(', ') : '',
        modelDefaults: normalizeModelDefaults(source.modelDefaults),
        members: sourceMembers.length ? sourceMembers.map((member, index) => {
          const resolved = resolveTeamMember(member, experts);
          return {
            id: copy ? `${idPrefix}-${index + 1}` : member.id || `${idPrefix}-${index + 1}`,
            source: member.source || 'manual',
            expertSlug: member.expertSlug || '',
            expertDivision: member.expertDivision || '',
            customExpertId: member.customExpertId || '',
            name: member.name || (resolved && resolved.name) || '',
            role: member.role || (resolved && resolved.role) || '',
            duty: member.duty || '',
            skills: Array.isArray(member.skills) && member.skills.length
              ? member.skills.join(', ')
              : resolved && Array.isArray(resolved.skills) ? resolved.skills.join(', ') : '',
            persona: member.persona || (resolved && resolved.persona) || '',
            suggestedLead: Boolean(member.suggestedLead),
          };
        }) : [{
          id: `${idPrefix}-1`, source: 'manual', expertSlug: '', expertDivision: '', customExpertId: '',
          name: '', role: '', duty: '', skills: '', persona: '', suggestedLead: false,
        }],
      };
    }

    function teamDraftPayload(draft) {
      return {
        name: draft.name.trim(),
        description: draft.description.trim(),
        goal: draft.goal.trim(),
        tags: normalizeStringList(draft.tags),
        modelDefaults: normalizeModelDefaults(draft.modelDefaults),
        members: draft.members.map(member => ({
          id: member.id,
          source: member.source,
          ...(member.source === 'agency' ? { expertSlug: member.expertSlug, expertDivision: member.expertDivision } : {}),
          ...(member.source === 'custom' ? { customExpertId: member.customExpertId } : {}),
          name: member.name.trim(),
          role: member.role.trim(),
          duty: member.duty.trim(),
          skills: normalizeStringList(member.skills),
            ...(member.source === 'manual' ? { persona: member.persona.trim() } : {}),
          suggestedLead: Boolean(member.suggestedLead),
        })),
      };
    }

    function TeamEditorDialog({ controller, snapshot, t, team, copy = false, onClose, onSaved }) {
      const idPrefix = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
      const experts = snapshotExperts(snapshot);
      const customTeams = Array.isArray(snapshot.customTeams) ? snapshot.customTeams : [];
      const latestTeam = !copy && team && team.id
        ? customTeams.find(item => String(item.id) === String(team.id)) || team
        : team;
      const [draft, setDraft] = React.useState(() => makeTeamDraft(team, experts, copy, idPrefix));
      const [baseRevision, setBaseRevision] = React.useState(team && team.revision ? team.revision : 0);
      const [baseline, setBaseline] = React.useState(() => JSON.stringify(makeTeamDraft(team, experts, copy, idPrefix)));
      const [saving, setSaving] = React.useState(false);
      const [modelDefaultsValid, setModelDefaultsValid] = React.useState(true);
      const [error, setError] = React.useState('');
      const [fieldErrors, setFieldErrors] = React.useState({});
      const [memberErrors, setMemberErrors] = React.useState({});
      const [conflict, setConflict] = React.useState(false);
      const [confirmDiscard, setConfirmDiscard] = React.useState(false);
      const [customExpertOpen, setCustomExpertOpen] = React.useState(false);
      const [syncingExperts, setSyncingExperts] = React.useState(false);
      const memberCounter = React.useRef(draft.members.length);
      const savingRef = React.useRef(false);
      const dirtyRef = React.useRef(false);
      const dirty = JSON.stringify(draft) !== baseline;
      dirtyRef.current = dirty;
      savingRef.current = saving;

      const requestClose = () => {
        if (savingRef.current) return;
        if (dirtyRef.current) {
          setConfirmDiscard(true);
          return;
        }
        onClose();
      };

      const loadDraft = source => {
        const next = makeTeamDraft(source, experts, false, idPrefix);
        memberCounter.current = next.members.length;
        setDraft(next);
        setBaseline(JSON.stringify(next));
        setBaseRevision(source && source.revision ? source.revision : 0);
        setFieldErrors({});
        setMemberErrors({});
        setError('');
        setConflict(false);
      };

      React.useEffect(() => {
        if (copy || !team || !latestTeam) return;
        const revision = latestTeam.revision || 0;
        if (revision === baseRevision) return;
        if (dirtyRef.current) {
          setConflict(true);
          return;
        }
        loadDraft(latestTeam);
      }, [latestTeam && latestTeam.revision]);

      const updateField = (key, value) => {
        setDraft(current => ({ ...current, [key]: value }));
        setFieldErrors(current => ({ ...current, [key]: '' }));
        setError('');
      };

      const updateMember = (index, patch) => {
        setDraft(current => ({
          ...current,
          members: current.members.map((member, memberIndex) => memberIndex === index ? { ...member, ...patch } : member),
        }));
        setMemberErrors(current => ({ ...current, [index]: '' }));
        setError('');
      };

      const selectMemberSource = (index, source) => {
        updateMember(index, {
          source,
          expertSlug: '',
          expertDivision: '',
          customExpertId: '',
          name: '',
          role: '',
          duty: '',
          skills: '',
          persona: '',
        });
      };

      const selectMemberExpert = (index, expert) => {
        if (!expert) {
          updateMember(index, { expertSlug: '', expertDivision: '', customExpertId: '', name: '', role: '', skills: '', persona: '' });
          return;
        }
        const member = draft.members[index];
        const custom = isLocalCustomExpert(expert);
        updateMember(index, {
          expertSlug: custom ? '' : expert.slug,
          expertDivision: custom ? '' : expert.division,
          customExpertId: custom ? expert.id : '',
          name: expertDisplayName(expert),
          role: member.role || expert.role || '',
          skills: member.skills || (Array.isArray(expert.skills) ? expert.skills.join(', ') : ''),
          persona: member.persona || expert.persona || '',
        });
      };

      const addMember = () => {
        memberCounter.current += 1;
        setDraft(current => ({
          ...current,
          members: [...current.members, {
            id: `${idPrefix}-${memberCounter.current}`, source: 'manual', expertSlug: '', expertDivision: '', customExpertId: '',
            name: '', role: '', duty: '', skills: '', persona: '', suggestedLead: false,
          }],
        }));
        setError('');
      };

      const removeMember = index => {
        setDraft(current => ({ ...current, members: current.members.filter((_, memberIndex) => memberIndex !== index) }));
        setMemberErrors({});
        setError('');
      };

      const moveMember = (index, direction) => {
        const target = index + direction;
        if (target < 0 || target >= draft.members.length) return;
        setDraft(current => {
          const members = current.members.slice();
          const [member] = members.splice(index, 1);
          members.splice(target, 0, member);
          return { ...current, members };
        });
        setMemberErrors({});
      };

      const validate = () => {
        const nextFields = {};
        const nextMembers = {};
        if (!draft.name.trim()) nextFields.name = translate(t, 'teamNameRequired');
        if (!draft.goal.trim()) nextFields.goal = translate(t, 'teamGoalRequired');
        if (!draft.members.length) nextFields.members = translate(t, 'teamAtLeastOneMember');
        const seen = new Set();
        draft.members.forEach((member, index) => {
          let message = '';
          if (member.source === 'manual') {
            if (!member.name.trim()) message = translate(t, 'teamMemberNameRequired');
          } else {
            const resolved = resolveTeamMember(member, experts);
            if (!resolved || !resolved.available) {
              message = translate(t, 'teamMemberExpertRequired');
            } else {
              const key = teamMemberKey(member);
              if (key && seen.has(key)) message = translate(t, 'teamDuplicateExpert');
              else if (key) seen.add(key);
            }
          }
          if (message) nextMembers[index] = message;
        });
        setFieldErrors(nextFields);
        setMemberErrors(nextMembers);
        return !Object.keys(nextFields).length && !Object.keys(nextMembers).length;
      };

      const save = async event => {
        event.preventDefault();
        if (savingRef.current || conflict) return;
        if (!modelDefaultsValid) {
          setError(translate(t, 'modelDefaultsSelectionUnavailable'));
          return;
        }
        if (!validate()) return;
        const payload = teamDraftPayload(draft);
        savingRef.current = true;
        setSaving(true);
        setError('');
        try {
          const editing = !copy && team && team.id;
          const result = await postAction(editing ? 'updateCustomTeam' : 'createCustomTeam', editing
            ? { teamId: team.id, expectedRevision: baseRevision, ...payload }
            : payload, t);
          const refreshed = await controller.refresh(true);
          if (onSaved) onSaved(result && result.team ? result.team : null, editing, refreshed);
          onClose();
        } catch (saveError) {
          if (saveError.code === 'CUSTOM_TEAM_REVISION_CONFLICT' || saveError.status === 409 && !saveError.code) {
            setConflict(true);
            setError('');
            await controller.refresh(true);
          } else {
            setError(localizeError(saveError, t));
          }
        } finally {
          savingRef.current = false;
          setSaving(false);
        }
      };

      const sourceOptions = [
        ['manual', 'teamMemberManual'],
        ['agency', 'teamMemberAgency'],
        ['custom', 'teamMemberCustom'],
      ];
      const agencyExperts = experts.filter(expert => !isLocalCustomExpert(expert));
      const localExperts = experts.filter(isLocalCustomExpert);

      const syncExperts = async () => {
        if (syncingExperts) return;
        setSyncingExperts(true);
        setError('');
        try {
          await postAction('importExperts', {}, t);
          await controller.refresh(true);
        } catch (syncError) {
          setError(localizeError(syncError, t));
        } finally {
          setSyncingExperts(false);
        }
      };

      return h(React.Fragment, null, h(Dialog, {
        title: translate(t, !copy && team && team.id ? 'editTeamTitle' : 'createTeamTitle'),
        closeLabel: translate(t, 'close'), onClose: requestClose, busy: saving,
        className: 'at-team-editor', backdropClassName: 'at-team-editor-backdrop',
      }, h('form', { className: 'at-team-editor-form', onSubmit: save, noValidate: true },
        h('div', { className: 'at-team-editor-body' },
          conflict ? h('div', { className: 'at-conflict', role: 'alert' },
            h('div', null,
              h('p', { className: 'at-conflict-title' }, translate(t, 'teamConflictTitle')),
              h('p', { className: 'at-conflict-body' }, translate(t, 'teamConflictBody')),
            ),
            h(Button, { small: true, onClick: () => loadDraft(latestTeam || team), disabled: saving }, translate(t, 'loadLatestTeam')),
          ) : null,
          h('div', { className: 'at-form-grid' },
            h(Field, { id: `${idPrefix}-name`, label: translate(t, 'name'), error: fieldErrors.name, full: true },
              h('input', {
                id: `${idPrefix}-name`, className: 'at-input', value: draft.name, disabled: saving, required: true,
                'data-autofocus': 'true', placeholder: translate(t, 'teamNamePlaceholder'),
                onChange: event => updateField('name', event.target.value),
              }),
            ),
            h(Field, { id: `${idPrefix}-description`, label: translate(t, 'description'), optional: translate(t, 'optional'), full: true },
              h('textarea', {
                id: `${idPrefix}-description`, className: 'at-textarea', value: draft.description, disabled: saving,
                placeholder: translate(t, 'teamDescriptionPlaceholder'), onChange: event => updateField('description', event.target.value),
              }),
            ),
            h(Field, { id: `${idPrefix}-goal`, label: translate(t, 'teamGoal'), error: fieldErrors.goal, full: true },
              h('textarea', {
                id: `${idPrefix}-goal`, className: 'at-textarea', value: draft.goal, disabled: saving, required: true,
                placeholder: translate(t, 'teamGoalPlaceholder'), onChange: event => updateField('goal', event.target.value),
              }),
            ),
            h(Field, { id: `${idPrefix}-tags`, label: translate(t, 'teamTags'), hint: translate(t, 'teamTagsHint'), optional: translate(t, 'optional'), full: true },
              h('input', {
                id: `${idPrefix}-tags`, className: 'at-input', value: draft.tags, disabled: saving,
                placeholder: translate(t, 'teamTagsPlaceholder'), onChange: event => updateField('tags', event.target.value),
              }),
            ),
          ),
          h(TeamModelDefaultsFields, {
            idPrefix: `${idPrefix}-model-defaults`,
            value: draft.modelDefaults,
            onChange: value => updateField('modelDefaults', value),
            onValidityChange: setModelDefaultsValid,
            disabled: saving,
            t,
          }),
          h('section', { style: { marginTop: '18px' }, 'aria-labelledby': `${idPrefix}-members-title` },
            h('div', { className: 'at-section-head' },
              h('h3', { className: 'at-panel-title', id: `${idPrefix}-members-title`, style: { margin: 0 } },
                `${translate(t, 'teamMembers')} (${draft.members.length})`),
              h(Button, { icon: 'plus', small: true, onClick: addMember, disabled: saving }, translate(t, 'addTeamMember')),
            ),
            fieldErrors.members ? h('p', { className: 'at-field-error', role: 'alert' }, fieldErrors.members) : null,
            h('div', { className: 'at-team-editor-members' }, draft.members.map((member, index) => {
              const expertOptions = member.source === 'custom' ? localExperts : agencyExperts;
              const selectedValue = member.source === 'custom' ? member.customExpertId : member.expertSlug;
              return h('section', { className: 'at-team-member-editor', key: member.id, 'aria-label': `${translate(t, 'teamMembers')} ${index + 1}` },
                h('div', { className: 'at-team-member-editor-head' },
                  h('div', { className: 'at-team-member-editor-title' },
                    `${index + 1}. ${member.name || translate(t, 'teamMemberUnnamed')}`),
                  h('div', { className: 'at-team-member-editor-actions' },
                    h(Button, {
                      small: true, disabled: saving || index === 0, onClick: () => moveMember(index, -1),
                      'aria-label': `${translate(t, 'moveMemberUp')}: ${index + 1}`,
                    }, translate(t, 'moveMemberUp')),
                    h(Button, {
                      small: true, disabled: saving || index === draft.members.length - 1, onClick: () => moveMember(index, 1),
                      'aria-label': `${translate(t, 'moveMemberDown')}: ${index + 1}`,
                    }, translate(t, 'moveMemberDown')),
                    h(Button, {
                      small: true, variant: 'danger', disabled: saving, onClick: () => removeMember(index),
                      'aria-label': `${translate(t, 'removeMember')}: ${index + 1}`,
                    }, translate(t, 'removeMember')),
                  ),
                ),
                memberErrors[index] ? h('p', { className: 'at-field-error', role: 'alert' }, memberErrors[index]) : null,
                h('div', { className: 'at-form-grid' },
                  h(Field, { id: `${idPrefix}-member-${index}-source`, label: translate(t, 'teamMemberSource'), full: true },
                    h('select', {
                      id: `${idPrefix}-member-${index}-source`, className: 'at-select', value: member.source, disabled: saving,
                      onChange: event => selectMemberSource(index, event.target.value),
                    }, sourceOptions.map(([value, key]) => h('option', { key: value, value }, translate(t, key)))),
                  ),
                  member.source === 'manual' ? h(Field, { id: `${idPrefix}-member-${index}-name`, label: translate(t, 'name'), full: true },
                    h('input', {
                      id: `${idPrefix}-member-${index}-name`, className: 'at-input', value: member.name, disabled: saving,
                      placeholder: translate(t, 'memberNamePlaceholder'), onChange: event => updateMember(index, { name: event.target.value }),
                    }),
                  ) : h(Field, { id: `${idPrefix}-member-${index}-expert`, label: translate(t, 'expertSelectLabel'), full: true },
                    h('select', {
                      id: `${idPrefix}-member-${index}-expert`, className: 'at-select', value: selectedValue, disabled: saving,
                      onChange: event => selectMemberExpert(index, expertOptions.find(expert =>
                        String(member.source === 'custom' ? expert.id : expert.slug) === String(event.target.value)) || null),
                    },
                      h('option', { value: '' }, translate(t, 'selectExpert')),
                      expertOptions.map(expert => {
                        const candidateKey = teamMemberKey({
                          source: member.source,
                          expertSlug: member.source === 'agency' ? expert.slug : '',
                          customExpertId: member.source === 'custom' ? expert.id : '',
                        });
                        const duplicate = draft.members.some((other, otherIndex) => otherIndex !== index
                          && teamMemberKey(other) === candidateKey);
                        const available = resolveTeamMember({
                          source: member.source,
                          expertSlug: member.source === 'agency' ? expert.slug : '',
                          customExpertId: member.source === 'custom' ? expert.id : '',
                        }, experts).available;
                        const statusKey = expert.conflict ? 'expertConflict'
                          : expert.enabled === false ? member.source === 'custom' ? 'expertStatusDisabled' : 'expertDisabled'
                            : '';
                        return h('option', { key: expert.slug, value: member.source === 'custom' ? expert.id : expert.slug, disabled: duplicate || !available },
                          `${expertEmoji(expert)} ${expertDisplayName(expert)} · ${expertDivisionLabel(expert.division, expert.divisionZh)}${statusKey ? `（${translate(t, statusKey)}）` : ''}`);
                      }),
                    ),
                  ),
                  member.source !== 'manual' && !expertOptions.length ? h('div', { className: 'at-field-full' },
                    h('p', { className: 'at-hint' }, translate(t, member.source === 'custom' ? 'noCustomExpertsAvailable' : 'noExpertsAvailable')),
                    member.source === 'custom'
                      ? h(Button, { icon: 'plus', small: true, onClick: () => setCustomExpertOpen(true), disabled: saving }, translate(t, 'customExpertCreate'))
                      : h(Button, { icon: 'refresh', small: true, onClick: syncExperts, busy: syncingExperts, disabled: saving },
                        syncingExperts ? translate(t, 'syncingExperts') : translate(t, 'syncExperts')),
                  ) : null,
                  h(Field, { id: `${idPrefix}-member-${index}-role`, label: translate(t, 'role'), optional: translate(t, 'optional') },
                    h('input', {
                      id: `${idPrefix}-member-${index}-role`, className: 'at-input', value: member.role, disabled: saving,
                      placeholder: translate(t, 'rolePlaceholder'), onChange: event => updateMember(index, { role: event.target.value }),
                    }),
                  ),
                  h(Field, { id: `${idPrefix}-member-${index}-duty`, label: translate(t, 'memberDuty'), optional: translate(t, 'optional') },
                    h('input', {
                      id: `${idPrefix}-member-${index}-duty`, className: 'at-input', value: member.duty, disabled: saving,
                      placeholder: translate(t, 'memberDuty'), onChange: event => updateMember(index, { duty: event.target.value }),
                    }),
                  ),
                  h(Field, { id: `${idPrefix}-member-${index}-skills`, label: translate(t, 'skills'), hint: translate(t, 'skillsHint'), optional: translate(t, 'optional'), full: true },
                    h('input', {
                      id: `${idPrefix}-member-${index}-skills`, className: 'at-input', value: member.skills, disabled: saving,
                      placeholder: translate(t, 'skillsPlaceholder'), onChange: event => updateMember(index, { skills: event.target.value }),
                    }),
                  ),
                  member.source === 'manual' ? h(Field, { id: `${idPrefix}-member-${index}-persona`, label: translate(t, 'customExpertPersona'), optional: translate(t, 'optional'), full: true },
                    h('textarea', {
                      id: `${idPrefix}-member-${index}-persona`, className: 'at-textarea', value: member.persona, disabled: saving,
                      placeholder: translate(t, 'customExpertPersonaHint'), onChange: event => updateMember(index, { persona: event.target.value }),
                    }),
                  ) : null,
                  h('label', { className: 'at-team-member-check at-field-full' },
                    h('input', {
                      type: 'checkbox', checked: member.suggestedLead, disabled: saving,
                      onChange: event => {
                        const checked = event.target.checked;
                        setDraft(current => ({
                          ...current,
                          members: current.members.map((item, memberIndex) => ({
                            ...item,
                            suggestedLead: checked ? memberIndex === index : memberIndex === index ? false : item.suggestedLead,
                          })),
                        }));
                        setMemberErrors(current => ({ ...current, [index]: '' }));
                        setError('');
                      },
                    }),
                    h('span', { className: 'at-team-member-check-copy' },
                      h('span', { className: 'at-team-member-check-label' }, translate(t, 'suggestedLead')),
                      h('span', { className: 'at-team-member-check-hint' }, translate(t, 'suggestedLeadHint')),
                    ),
                  ),
                ),
              )
            })),
          ),
        ),
        confirmDiscard ? h('div', { className: 'at-conflict', role: 'alert' },
          h('div', null,
            h('p', { className: 'at-conflict-title' }, translate(t, 'discardChangesTitle')),
            h('p', { className: 'at-conflict-body' }, translate(t, 'discardChangesBody')),
          ),
          h('div', { className: 'at-detail-actions' },
            h(Button, { small: true, onClick: () => setConfirmDiscard(false), disabled: saving }, translate(t, 'continueEditing')),
            h(Button, { small: true, variant: 'danger', onClick: onClose, disabled: saving }, translate(t, 'discardChanges')),
          ),
        ) : null,
        h('div', { className: 'at-dialog-footer at-team-editor-footer' },
          h(FormError, { message: error, docked: true }),
          h('div', { className: 'at-form-actions' },
            h(Button, { onClick: requestClose, disabled: saving }, translate(t, 'cancel')),
            h(Button, { type: 'submit', variant: 'primary', busy: saving, disabled: conflict || !modelDefaultsValid }, saving ? translate(t, 'saving') : translate(t, 'save')),
          ),
        ),
      )), customExpertOpen ? h(CustomExpertDialog, {
        controller, snapshot, t, expert: null,
        onClose: () => setCustomExpertOpen(false),
        onSaved: () => {},
      }) : null);
    }

    function TeamPreviewDialog({ team, experts, t, busy, onClose, onApply, onEdit, onCopy }) {
      const { complete, resolved } = teamCompleteness(team, experts);
      const preset = team.kind === 'preset';
      const tags = normalizeStringList(team.tags);
      const title = `${translate(t, 'teamPreviewTitle')} · ${team.name || '—'}`;
      return h(Dialog, {
        title,
        closeLabel: translate(t, 'close'),
        onClose,
        busy,
        className: 'at-team-preview',
        backdropClassName: 'at-team-preview-backdrop',
      },
        h('dl', { className: 'at-team-preview-summary' },
          h('div', { className: 'at-team-preview-summary-row' },
            h('dt', null, translate(t, 'description')),
            h('dd', null, team.description || '—'),
          ),
          h('div', { className: 'at-team-preview-summary-row' },
            h('dt', null, translate(t, 'teamGoal')),
            h('dd', null, team.goal || '—'),
          ),
          h('div', { className: 'at-team-preview-summary-row' },
            h('dt', null, translate(t, 'teamTags')),
            h('dd', null, tags.length
              ? h('div', { className: 'at-team-preview-tags' }, tags.map(tag => h(Badge, { key: tag }, tag)))
              : '—'),
          ),
          h('div', { className: 'at-team-preview-summary-row' },
            h('dt', null, translate(t, 'status')),
            h('dd', null, h('div', { className: 'at-team-preview-tags' },
              h(Badge, { tone: preset ? 'brand' : '' }, translate(t, preset ? 'presetTeam' : 'customTeam')),
              h(Badge, { tone: complete ? 'success' : 'warn' }, translate(t, complete ? 'teamComplete' : 'teamIncomplete')),
              h(Badge, null, translate(t, 'teamMemberCount', { count: resolved.length })),
            )),
          ),
        ),
        h('section', { className: 'at-team-preview-section', 'aria-label': translate(t, 'teamMembers') },
          h('h3', { className: 'at-team-preview-section-title' }, `${translate(t, 'teamMembers')} (${resolved.length})`),
          resolved.length ? h('ul', { className: 'at-team-preview-list' }, resolved.map((member, index) => {
            const name = member.name || translate(t, 'teamMemberUnnamed');
            const division = memberExpertDivisionLabel(member, member.expert) || '—';
            const skills = normalizeStringList(member.skills);
            const docPath = typeof member.docPath === 'string' ? member.docPath.trim() : '';
            const suggestedLead = Boolean(member.suggestedLead || member.recommendedLead);
            const testingAcceptance = isTestingAcceptanceMember(member, member.expert);
            const sourceKey = member.source === 'custom' ? 'teamMemberCustom'
              : member.source === 'agency' ? 'teamMemberAgency' : 'teamMemberManual';
            return h('li', {
              className: 'at-team-preview-member',
              key: teamMemberKey(member) || member.id || `member-${index + 1}`,
              'data-available': member.available ? 'true' : 'false',
            },
              h('span', { className: 'at-team-preview-member-avatar', 'aria-hidden': true },
                memberExpertEmoji(member, member.expert) || initials(name)),
              h('div', { className: 'at-team-preview-member-copy' },
                h('div', { className: 'at-team-preview-member-head' },
                  h('div', { className: 'at-team-preview-member-heading' },
                    h('h4', { className: 'at-team-preview-member-name' }, name),
                    h('p', { className: 'at-team-preview-member-source' }, translate(t, sourceKey)),
                  ),
                  h('div', { className: 'at-team-preview-member-badges' },
                    testingAcceptance ? h(Badge, { tone: 'success' }, translate(t, 'testingAcceptance')) : null,
                    suggestedLead ? h(Badge, { tone: 'brand' }, translate(t, 'suggestedLead')) : null,
                    h(Badge, { tone: member.available ? 'success' : 'error' },
                      translate(t, member.available ? 'teamMemberAvailable' : 'teamMemberUnavailable')),
                  ),
                ),
                h('dl', { className: 'at-team-preview-details' },
                  h('div', { className: 'at-team-preview-detail' },
                    h('dt', null, translate(t, 'teamMemberDivision')),
                    h('dd', null, division),
                  ),
                  h('div', { className: 'at-team-preview-detail' },
                    h('dt', null, translate(t, 'role')),
                    h('dd', null, member.role || '—'),
                  ),
                  h('div', { className: 'at-team-preview-detail at-team-preview-detail-full' },
                    h('dt', null, translate(t, 'memberDuty')),
                    h('dd', null, member.duty || '—'),
                  ),
                  h('div', { className: 'at-team-preview-detail at-team-preview-detail-full' },
                    h('dt', null, translate(t, 'skills')),
                    h('dd', null, skills.length
                      ? h('div', { className: 'at-team-preview-skills' }, skills.map(skill => h('span', { className: 'at-chip', key: skill }, skill)))
                      : '—'),
                  ),
                  docPath ? h('div', { className: 'at-team-preview-detail at-team-preview-detail-full' },
                    h('dt', null, translate(t, 'memberDocPath')),
                    h('dd', null, h('code', { className: 'at-docpath' }, docPath)),
                  ) : null,
                ),
              ),
            );
          })) : h('p', { className: 'at-team-preview-empty' }, translate(t, 'teamPreviewEmpty')),
        ),
        h('div', { className: 'at-dialog-footer at-team-preview-footer' },
          h('div', { className: 'at-form-actions' },
            h(Button, { onClick: onClose, disabled: busy }, translate(t, 'close')),
            h(Button, { variant: 'primary', busy, onClick: onApply }, translate(t, 'applyTeam')),
            preset ? h(Button, { onClick: onCopy, disabled: busy }, translate(t, 'copyAsCustom'))
              : h(Button, { onClick: onEdit, disabled: busy }, translate(t, 'edit')),
          ),
        ),
      );
    }

    function TeamCard({ team, experts, t, locale, busy, onPreview, onApply, onEdit, onCopy, onDelete }) {
      const { complete, resolved } = teamCompleteness(team, experts);
      const previewMembers = resolved.slice(0, 4);
      const roles = Array.from(new Set(resolved.map(member => member.role).filter(Boolean))).slice(0, 4);
      const skills = Array.from(new Set(resolved.flatMap(member => Array.isArray(member.skills) ? member.skills : []))).slice(0, 8);
      const preset = team.kind === 'preset';
      return h('article', { className: 'at-team-card' },
        h('div', { className: 'at-team-card-head' },
          h('span', { className: 'at-team-card-icon', 'aria-hidden': true }, team.icon || '◆'),
          h('div', { className: 'at-team-card-heading' },
            h('h3', { className: 'at-team-card-title' }, team.name || '—'),
            team.description ? h('p', { className: 'at-team-card-description' }, team.description) : null,
          ),
        ),
        h('div', { className: 'at-team-card-badges' },
          h(Badge, { tone: preset ? 'brand' : '' }, translate(t, preset ? 'presetTeam' : 'customTeam')),
          !preset ? h(Badge, { tone: complete ? 'success' : 'warn' }, translate(t, complete ? 'teamComplete' : 'teamIncomplete')) : null,
          h(Badge, null, translate(t, 'teamMemberCount', { count: resolved.length })),
        ),
        team.goal ? h('p', { className: 'at-team-card-goal' }, team.goal) : null,
        h('div', { className: 'at-team-card-section' },
          h('div', { className: 'at-team-card-section-head' },
            h('span', { className: 'at-team-card-label' }, translate(t, 'teamPreview')),
            resolved.length > 4 ? h('button', {
              type: 'button',
              className: 'at-link-button at-team-card-view-all',
              onClick: () => onPreview(team),
              'aria-label': `${translate(t, 'viewAllMembers')}：${team.name || '—'}`,
            }, translate(t, 'viewAllMembers')) : null,
          ),
          previewMembers.length ? h('ul', { className: 'at-team-card-members' }, previewMembers.map((member, index) => {
            const name = member.name || translate(t, 'teamMemberUnnamed');
            const detail = member.role || memberExpertDivisionLabel(member, member.expert) || '—';
            return h('li', {
              className: 'at-team-card-member',
              key: teamMemberKey(member) || member.id || `member-${index + 1}`,
            },
              h('span', { className: 'at-team-card-member-avatar', 'aria-hidden': true },
                memberExpertEmoji(member, member.expert) || initials(name)),
              h('span', { className: 'at-team-card-member-copy' },
                h('span', { className: 'at-team-card-member-name', title: name }, name),
                h('span', { className: 'at-team-card-member-meta', title: detail }, detail),
              ),
            );
          })) : h('p', { className: 'at-team-card-text' }, translate(t, 'teamPreviewEmpty')),
        ),
        h('div', { className: 'at-team-card-section' },
          h('span', { className: 'at-team-card-label' }, translate(t, 'teamRoleSummary')),
          h('p', { className: 'at-team-card-text' }, roles.length ? roles.join(' · ') : '—'),
        ),
        h('div', { className: 'at-team-card-section' },
          h('span', { className: 'at-team-card-label' }, translate(t, 'teamSkills')),
          skills.length ? h('ul', { className: 'at-chip-list' }, skills.map(skill => h('li', { className: 'at-chip', key: skill }, skill)))
            : h('p', { className: 'at-team-card-text' }, '—'),
        ),
        Array.isArray(team.tags) && team.tags.length ? h('div', { className: 'at-team-card-badges' },
          team.tags.map(tag => h(Badge, { key: tag }, tag)),
        ) : null,
        !preset ? h('div', { className: 'at-team-card-meta' },
          h('span', null, translate(t, 'teamUpdatedAt', { time: formatTime(team.updatedAt, locale, t) })),
          h('span', null, `#${team.revision || 0}`),
        ) : null,
        h('div', { className: 'at-team-card-actions' },
          h(Button, {
            small: true,
            onClick: () => onPreview(team),
            'aria-label': `${translate(t, 'viewMembers')}：${team.name || '—'}`,
          }, translate(t, 'viewMembers')),
          h(Button, { small: true, variant: 'primary', busy, onClick: () => onApply(team) }, translate(t, 'applyTeam')),
          preset ? h(Button, { small: true, onClick: () => onCopy(team) }, translate(t, 'copyAsCustom'))
            : h(React.Fragment, null,
              h(Button, { small: true, onClick: () => onEdit(team) }, translate(t, 'edit')),
              h(Button, { small: true, onClick: () => onCopy(team) }, translate(t, 'copy')),
              h(Button, { small: true, variant: 'danger', onClick: () => onDelete(team) }, translate(t, 'delete')),
            ),
        ),
      );
    }

    function TeamLibrary({ controller, snapshot, t, locale, showHeading = true }) {
      const idPrefix = React.useId();
      const [filter, setFilter] = React.useState('all');
      const [query, setQuery] = React.useState('');
      const debouncedQuery = useDebouncedValue(query, 180);
      const [sort, setSort] = React.useState('name');
      const [notice, setNotice] = React.useState(null);
      const [error, setError] = React.useState('');
      const [editor, setEditor] = React.useState(null);
      const [previewKey, setPreviewKey] = React.useState(null);
      const [deleting, setDeleting] = React.useState(null);
      const [deleteBusy, setDeleteBusy] = React.useState(false);
      const [applying, setApplying] = React.useState(null);
      const experts = snapshotExperts(snapshot);
      const presets = Array.isArray(snapshot.presetTeams) ? snapshot.presetTeams : [];
      const custom = Array.isArray(snapshot.customTeams) ? snapshot.customTeams : [];
      const teams = allTeams(snapshot);
      const previewTeam = previewKey ? teams.find(team => teamKey(team) === previewKey) || null : null;
      const needle = debouncedQuery.trim().toLowerCase();
      const filtered = teams
        .filter(team => filter === 'all' || team.kind === filter)
        .filter(team => !needle || [team.name, team.description].filter(Boolean).join(' ').toLowerCase().includes(needle))
        .sort((left, right) => {
          if (sort === 'recent') return updatedTimestamp(right.updatedAt) - updatedTimestamp(left.updatedAt)
            || String(left.name).localeCompare(String(right.name), 'zh-CN');
          if (sort === 'members') return right.members.length - left.members.length
            || String(left.name).localeCompare(String(right.name), 'zh-CN');
          return String(left.name).localeCompare(String(right.name), 'zh-CN');
        });

      const deleteTeam = async () => {
        if (!deleting || deleteBusy) return;
        setDeleteBusy(true);
        setError('');
        setNotice(null);
        try {
          await postAction('deleteCustomTeam', { teamId: deleting.id, expectedRevision: deleting.revision || 0 }, t);
          const refreshed = await controller.refresh(true);
          setDeleting(null);
          setNotice({ tone: refreshed ? 'success' : 'error', message: translate(t, refreshed ? 'teamDeleted' : 'actionSubmittedRefreshFailed') });
        } catch (deleteError) {
          setDeleting(null);
          if (deleteError.status === 409 || deleteError.code === 'CUSTOM_TEAM_REVISION_CONFLICT') await controller.refresh(true);
          const message = deleteError.status === 409 || deleteError.code === 'CUSTOM_TEAM_REVISION_CONFLICT'
            ? translate(t, 'dataUpdatedRetry')
            : localizeError(deleteError, t);
          setError(message);
        } finally {
          setDeleteBusy(false);
        }
      };

      let content;
      if (!snapshot.loaded) {
        content = h('div', { className: 'at-loading', role: 'status' }, h(Spinner), translate(t, 'loadingTeams'));
      } else if (!snapshot.hasData) {
        content = h('div', { className: 'at-empty at-drawer-empty' },
          h('h3', { className: 'at-empty-title' }, translate(t, 'teamLoadFailed')),
          h('p', { className: 'at-empty-body' }, snapshot.error || translate(t, 'error_network')),
          h(Button, { icon: 'refresh', onClick: () => controller.refresh(true), busy: snapshot.refreshing }, translate(t, 'retry')),
        );
      } else if (!teams.length) {
        content = h('div', { className: 'at-empty at-drawer-empty' },
          h('h3', { className: 'at-empty-title' }, translate(t, 'teamEmptyTitle')),
          h('p', { className: 'at-empty-body' }, translate(t, 'teamEmptyBody')),
          h(Button, { icon: 'plus', variant: 'primary', onClick: () => setEditor({ team: null, copy: false }) }, translate(t, 'createTeam')),
        );
      } else if (!filtered.length) {
        content = h('div', { className: 'at-empty at-drawer-empty' },
          h('h3', { className: 'at-empty-title' }, translate(t, 'noTeamsTitle')),
          h('p', { className: 'at-empty-body' }, translate(t, 'noTeamsBody')),
          h(Button, { onClick: () => setFilter('all') }, translate(t, 'teamFilterAll')),
        );
      } else {
        content = h('div', { className: 'at-team-grid' }, filtered.map(team => h(TeamCard, {
          key: teamKey(team), team, experts, t, locale,
          onPreview: selected => setPreviewKey(teamKey(selected)),
          onApply: selected => setApplying({ teamId: selected.id }),
          onEdit: selected => setEditor({ team: selected, copy: false }),
          onCopy: selected => setEditor({ team: selected, copy: true }),
          onDelete: selected => setDeleting(selected),
        })));
      }

      return h('section', { className: 'at-team-library', 'aria-label': translate(t, 'teamLibraryTitle') },
        h('div', { className: 'at-team-library-head' },
          h('div', { className: 'at-team-library-heading' },
            showHeading ? h('h2', { className: 'at-team-library-title' }, translate(t, 'teamLibraryTitle')) : null,
            showHeading ? h('p', { className: 'at-team-library-subtitle' }, translate(t, 'teamLibrarySubtitle')) : null,
            h('p', { className: 'at-team-library-meta' }, translate(t, 'teamLibraryCount', { preset: presets.length, custom: custom.length })),
          ),
          h(Button, { icon: 'plus', variant: 'primary', onClick: () => setEditor({ team: null, copy: false }) }, translate(t, 'createTeam')),
        ),
        h(Notice, { notice, onDismiss: () => setNotice(null), dismissLabel: translate(t, 'dismiss') }),
        error ? h(Notice, { notice: { tone: 'error', message: error }, onDismiss: () => setError(''), dismissLabel: translate(t, 'dismiss') }) : null,
        snapshot.error && snapshot.hasData ? h(Notice, {
          notice: { tone: 'error', message: snapshot.error }, onDismiss: () => controller.refresh(true), dismissLabel: translate(t, 'retry'),
        }) : null,
        h('div', { className: 'at-import-toolbar' },
          h('label', { className: 'at-expert-search', htmlFor: `${idPrefix}-team-library-search` },
            h('span', { className: 'at-expert-search-icon' }, h(Icon, { name: 'search', size: 15 })),
            h('input', {
              id: `${idPrefix}-team-library-search`, type: 'search', className: 'at-input', value: query,
              placeholder: translate(t, 'teamSearchPlaceholder'), 'aria-label': translate(t, 'teamSearchPlaceholder'),
              onChange: event => setQuery(event.target.value),
            }),
          ),
          h('label', { className: 'at-expert-filter', htmlFor: `${idPrefix}-team-library-sort` },
            h('span', { className: 'at-expert-filter-label' }, translate(t, 'teamSortLabel')),
            h('select', {
              id: `${idPrefix}-team-library-sort`, className: 'at-select', value: sort,
              onChange: event => setSort(event.target.value),
            },
              h('option', { value: 'name' }, translate(t, 'teamSortName')),
              h('option', { value: 'recent' }, translate(t, 'teamSortRecent')),
              h('option', { value: 'members' }, translate(t, 'teamSortMembers')),
            ),
          ),
        ),
        h('div', { className: 'at-team-filters', 'aria-label': translate(t, 'teamFilterAll') },
          [['all', 'teamFilterAll'], ['preset', 'teamFilterPreset'], ['custom', 'teamFilterCustom']].map(([value, key]) => h('button', {
            type: 'button', key: value, className: 'at-team-filter', 'aria-pressed': filter === value,
            onClick: () => setFilter(value),
          }, translate(t, key))),
        ),
        h('div', { className: 'at-expert-results', role: 'status', 'aria-live': 'polite' },
          h('span', null, translate(t, 'teamMemberCount', { count: filtered.reduce((sum, team) => sum + team.members.length, 0) })),
        ),
        content,
        previewTeam ? h(TeamPreviewDialog, {
          key: teamKey(previewTeam),
          team: previewTeam,
          experts,
          t,
          busy: Boolean(applying),
          onClose: () => setPreviewKey(null),
          onApply: () => {
            setPreviewKey(null);
            setApplying({ teamId: previewTeam.id });
          },
          onEdit: () => {
            setPreviewKey(null);
            setEditor({ team: previewTeam, copy: false });
          },
          onCopy: () => {
            setPreviewKey(null);
            setEditor({ team: previewTeam, copy: true });
          },
        }) : null,
        editor ? h(TeamEditorDialog, {
          key: `${editor.copy ? 'copy' : 'edit'}:${editor.team ? teamKey(editor.team) : 'new'}`,
          controller, snapshot, t, team: editor.team, copy: editor.copy,
          onClose: () => setEditor(null),
          onSaved: (savedTeam, editing, refreshed) => setNotice({
            tone: refreshed ? 'success' : 'error',
            message: translate(t, refreshed ? editing ? 'teamUpdated' : 'teamCreated' : 'actionSubmittedRefreshFailed'),
          }),
        }) : null,
        deleting ? h(ConfirmDialog, {
          title: translate(t, 'confirmDelete'), message: translate(t, 'teamDeleteConfirm', { name: deleting.name }),
          confirmLabel: translate(t, 'delete'), cancelLabel: translate(t, 'cancel'), busy: deleteBusy,
          onClose: () => { if (!deleteBusy) setDeleting(null); }, onConfirm: deleteTeam,
        }) : null,
        applying ? h(ApplyTeamDialog, {
          controller, snapshot, t, initialTeamId: applying.teamId, onClose: () => setApplying(null),
        }) : null,
      );
    }

    function TeamLibraryPanel({ open, onClose, controller, snapshot, t, locale }) {
      if (!open) return null;
      return h(Dialog, {
        title: translate(t, 'teamLibraryTitle'),
        closeLabel: translate(t, 'close'),
        onClose,
        className: 'at-team-library-dialog',
        backdropClassName: 'at-team-library-dialog-backdrop',
      }, h(TeamLibrary, { controller, snapshot, t, locale, showHeading: false }));
    }

    function normalizeApplyResult(value) {
      const source = value && typeof value === 'object' ? value : {};
      const count = key => Number.isSafeInteger(source[key]) && source[key] >= 0 ? source[key] : 0;
      return {
        ...source,
        added: count('added'),
        unchanged: count('unchanged'),
        skipped: count('skipped'),
        failed: count('failed'),
        items: Array.isArray(source.items) ? source.items : [],
      };
    }

    function ApplyTeamDialog({ controller, snapshot, t, initialTeamId = '', fixedProject = null, onClose, onApplied }) {
      const idPrefix = React.useId();
      const projectFieldId = `${idPrefix}-apply-project`;
      const teamFieldId = `${idPrefix}-apply-team`;
      const previewTitleId = `${idPrefix}-apply-preview-title`;
      const [projectId, setProjectId] = React.useState(fixedProject ? String(fixedProject.id) : '');
      const [teamId, setTeamId] = React.useState(initialTeamId ? String(initialTeamId) : '');
      const [submitting, setSubmitting] = React.useState(false);
      const [error, setError] = React.useState('');
      const [result, setResult] = React.useState(null);
      const submitLock = React.useRef(false);
      const projects = Array.isArray(snapshot.projects) ? snapshot.projects : [];
      const teams = allTeams(snapshot);
      const experts = snapshotExperts(snapshot);
      const project = fixedProject || projects.find(item => String(item.id) === String(projectId)) || null;
      const team = teams.find(item => String(item.id) === String(teamId)) || null;
      const preview = previewTeamMembers(team, project, experts);
      const hasInvalidMembers = preview.some(row => row.status === 'failed');

      const submit = async event => {
        event.preventDefault();
        if (submitLock.current) return;
        if (!project || !team) {
          setError(translate(t, !projects.length ? 'expertNoProjects' : 'error_required'));
          return;
        }
        if (hasInvalidMembers) {
          setError(translate(t, 'applyTeamInvalidWarning'));
          return;
        }
        submitLock.current = true;
        setSubmitting(true);
        setError('');
        try {
          const response = await postAction('applyTeam', { projectId: project.id, teamId: team.id }, t);
          const normalized = normalizeApplyResult(response);
          const refreshed = await controller.refresh(true);
          setResult(normalized);
          if (onApplied) onApplied(normalized, refreshed);
        } catch (applyError) {
          setError(localizeError(applyError, t));
        } finally {
          submitLock.current = false;
          setSubmitting(false);
        }
      };

      const previewRow = (row, index) => {
        const labels = { added: 'previewAdded', unchanged: 'previewUnchanged', skipped: 'previewSkipped', failed: 'previewFailed' };
        const tones = { added: 'brand', unchanged: 'success', skipped: 'warn', failed: 'error' };
        return h('li', { className: 'at-apply-preview-item', key: row.member.id || index },
          h('div', { className: 'at-apply-preview-copy' },
            h('div', { className: 'at-apply-preview-name' }, row.resolved.name || translate(t, 'teamMemberUnnamed')),
            h('div', { className: 'at-apply-preview-detail' },
              [row.resolved.role, row.resolved.duty, Array.isArray(row.resolved.skills) ? row.resolved.skills.join(' · ') : ''].filter(Boolean).join(' · ') || '—'),
          ),
          h(Badge, { tone: tones[row.status] }, translate(t, labels[row.status])),
        );
      };

      if (result) {
        const statusLabels = {
          added: ['applyResultItemAdded', 'success'],
          unchanged: ['applyResultItemUnchanged', ''],
          skipped: ['applyResultItemSkipped', 'warn'],
          failed: ['applyResultItemFailed', 'error'],
        };
        return h(Dialog, { title: translate(t, 'applyResultTitle'), closeLabel: translate(t, 'close'), onClose, className: 'at-apply-dialog', focusKey: 'apply-result' },
          h('div', { className: 'at-apply-layout', 'aria-live': 'polite', 'data-autofocus': 'true', tabIndex: -1 },
            h('p', { className: 'at-hint' }, `${project ? project.name : ''} · ${team ? team.name : ''}`),
            h('div', { className: 'at-apply-result-stats' },
              [['added', 'applyResultAdded'], ['unchanged', 'applyResultUnchanged'], ['skipped', 'applyResultSkipped'], ['failed', 'applyResultFailed']].map(([key, label]) =>
                h('div', { className: 'at-apply-result-stat', key },
                  h('strong', null, result[key]), h('span', null, translate(t, label, { count: result[key] })))),
            ),
            result.items.length ? h('ul', { className: 'at-apply-result-list' }, result.items.map((item, index) => {
              const [label, tone] = statusLabels[item.status] || statusLabels.failed;
              return h('li', { className: 'at-apply-result-item', key: `${item.teamMemberId || index}:${index}` },
                h('div', { className: 'at-apply-result-copy' },
                  h('div', { className: 'at-apply-result-name' }, item.name || `#${item.teamMemberId || index + 1}`),
                  item.reason ? h('div', { className: 'at-apply-result-reason' },
                    `${translate(t, 'applyResultReason')}: ${translate(t,
                      item.reason === 'duplicate member identity in team' ? 'applyReasonDuplicate'
                        : item.reason === 'existing member reused' ? 'applyReasonReused'
                          : 'applyReasonUnknown')}`) : null,
                ),
                h(Badge, { tone }, translate(t, label)),
              );
            })) : h('p', { className: 'at-hint' }, translate(t, 'applyResultNoChanges')),
          ),
          h('div', { className: 'at-form-actions' },
            h(Button, { variant: 'primary', onClick: onClose }, translate(t, 'close')),
          ),
        );
      }

      return h(Dialog, {
        title: translate(t, 'applyTeamTitle'), closeLabel: translate(t, 'close'), onClose, busy: submitting, className: 'at-apply-dialog',
      }, h('form', { onSubmit: submit, noValidate: true },
        h('p', { className: 'at-hint', style: { marginBottom: '14px' } }, translate(t, 'applyTeamHint')),
        h('div', { className: 'at-form-grid' },
          fixedProject ? null : h(Field, { id: projectFieldId, label: translate(t, 'projects'), full: true },
            h('select', {
              id: projectFieldId, className: 'at-select', value: projectId, disabled: submitting,
              'data-autofocus': 'true', onChange: event => { setProjectId(event.target.value); setError(''); },
            },
              h('option', { value: '' }, translate(t, 'expertSelectProjectPlaceholder')),
              projects.map(item => h('option', { key: item.id, value: item.id }, item.name)),
            ),
          ),
          h(Field, { id: teamFieldId, label: translate(t, 'selectTeam'), full: true },
            h('select', {
              id: teamFieldId, className: 'at-select', value: teamId, disabled: submitting || !teams.length,
              'data-autofocus': fixedProject ? 'true' : undefined,
              onChange: event => { setTeamId(event.target.value); setError(''); },
            },
              h('option', { value: '' }, translate(t, 'selectTeamPlaceholder')),
              teams.map(item => h('option', { key: teamKey(item), value: item.id }, `${item.icon || '◆'} ${item.name} · ${translate(t, item.kind === 'preset' ? 'presetTeam' : 'customTeam')}`)),
            ),
          ),
        ),
        !teams.length ? h('p', { className: 'at-hint', style: { marginTop: '10px' } }, translate(t, 'noTeamsAvailable')) : null,
        team ? h('section', { className: 'at-create-team-preview', 'aria-labelledby': previewTitleId },
          h('h3', { className: 'at-panel-title', id: previewTitleId }, translate(t, 'teamPreview')),
          team.goal ? h('p', { className: 'at-hint' }, team.goal) : null,
          hasInvalidMembers ? h('p', { className: 'at-field-error', role: 'alert' }, translate(t, 'applyTeamInvalidWarning')) : null,
          preview.length ? h('ul', { className: 'at-apply-preview' }, preview.map(previewRow))
            : h('p', { className: 'at-hint' }, translate(t, 'teamAtLeastOneMember')),
        ) : null,
        h('div', { className: 'at-dialog-footer' },
          h(FormError, { message: error, docked: true }),
          h('div', { className: 'at-form-actions' },
            h(Button, { onClick: onClose, disabled: submitting }, translate(t, 'cancel')),
            h(Button, { type: 'submit', variant: 'primary', busy: submitting, disabled: !project || !team || hasInvalidMembers },
              submitting ? translate(t, 'applyingTeam') : translate(t, 'applyTeamConfirm')),
          ),
        ),
      ));
    }

    function DrawerProjectCard({ row, expanded, onToggle, settings, t, locale, onOpenProject, onOpenLead, onStartLead }) {
      const { project, counts } = row;
      const [leadBusy, setLeadBusy] = React.useState(false);
      const [leadError, setLeadError] = React.useState('');
      const [restartBusy, setRestartBusy] = React.useState(false);
      const [restartError, setRestartError] = React.useState('');
      const detailId = `at-team-project-${String(project.id).replace(/[^a-zA-Z0-9_-]/g, '-')}`;
      const toggleId = `${detailId}-toggle`;
      const members = Array.isArray(project.members) ? project.members : [];
      const lead = project.lead || null;
      const readOnly = isProjectReadOnly(project);
      const percent = completionPercent(project.completionRate, counts.total ? (counts.done / counts.total) * 100 : 0);
      const openLead = async () => {
        if (leadBusy) return;
        setLeadBusy(true);
        setLeadError('');
        try {
          await onOpenLead(project);
        } catch (error) {
          setLeadError(localizeError(error, t));
        } finally {
          setLeadBusy(false);
        }
      };
      const restartLead = async () => {
        if (restartBusy || readOnly) return;
        setRestartBusy(true);
        setRestartError('');
        try {
          await onStartLead(project);
        } catch (error) {
          setRestartError(localizeError(error, t));
        } finally {
          setRestartBusy(false);
        }
      };
      return h('article', { className: 'at-drawer-project' },
        h('button', {
          id: toggleId,
          type: 'button',
          className: 'at-drawer-project-toggle',
          'aria-expanded': expanded,
          'aria-controls': detailId,
          'aria-label': `${expanded ? translate(t, 'collapseProject') : translate(t, 'expandProject')}: ${project.name}`,
          onClick: onToggle,
        },
          h('span', { className: 'at-drawer-project-head' },
            h('span', { className: 'at-drawer-project-name' }, project.name),
            h('span', { className: 'at-drawer-project-chevron', 'aria-hidden': true }, h(Icon, { name: 'chevron', size: 14 })),
          ),
          h('span', { className: 'at-drawer-project-summary' },
            h(Badge, { tone: project.status === 'completed' ? 'success' : project.status === 'paused' ? 'warn' : '' }, projectStatusLabel(t, project.status)),
            h(ProjectMigrationBadge, { project, t }),
            h(Badge, null, importSourceLabel(t, project.importSource)),
            settings.drawer.showMetrics ? h(React.Fragment, null,
              h('span', null, `${counts.done}/${counts.total}`),
              h('span', null, `${translate(t, 'statsReview')} ${counts.review}`),
              h('span', null, `${translate(t, 'statsBlocked')} ${counts.blocked}`),
            ) : null,
          ),
        ),
        h(NativeStateWarning, { project, t, busy: restartBusy, onStartLead: restartLead, readOnly }),
        restartError ? h('p', { className: 'at-field-error', role: 'alert', style: { margin: '0 12px 12px' } }, restartError) : null,
        expanded ? h('div', { id: detailId, className: 'at-drawer-project-detail', role: 'region', 'aria-labelledby': toggleId },
          h('p', { className: 'at-drawer-project-goal' }, project.goal || '—'),
          h('div', { className: 'at-drawer-lead' },
            h('span', { className: 'at-drawer-lead-name' }, lead ? lead.name : translate(t, 'noLead')),
            h(Badge, { tone: lead && lead.live ? 'success' : '' }, lead && lead.live ? translate(t, 'leadLive') : translate(t, 'leadOffline')),
          ),
          h('div', { className: 'at-drawer-metrics' },
            h('span', null, translate(t, 'membersCount', { count: members.length })),
            settings.drawer.showMetrics ? h(React.Fragment, null,
              h('span', { className: 'at-drawer-metric' }, h('strong', null, counts.done), ` / ${counts.total} ${translate(t, 'taskCount')}`),
              h('span', { className: 'at-drawer-metric' }, `${translate(t, 'statsActive')} `, h('strong', null, counts.active)),
              h('span', { className: 'at-drawer-metric' }, `${translate(t, 'statsReview')} `, h('strong', null, counts.review)),
              h('span', { className: 'at-drawer-metric' }, `${translate(t, 'statsBlocked')} `, h('strong', null, counts.blocked)),
            ) : null,
          ),
          settings.drawer.showMetrics ? h(Progress, { value: percent, label: translate(t, 'progress') }) : null,
          h('div', { className: 'at-drawer-project-meta' },
            h('span', null, `${translate(t, 'updated')} ${formatTime(project.updatedAt, locale, t)}`),
          ),
          leadError ? h('p', { className: 'at-field-error', role: 'alert', style: { marginTop: '8px' } }, leadError) : null,
          h('div', { className: 'at-drawer-project-actions' },
            h(Button, { small: true, onClick: () => onOpenProject(project.id) }, translate(t, 'openProject')),
            h(Button, { small: true, icon: 'external', onClick: openLead, busy: leadBusy, disabled: !lead || !lead.sessionId }, translate(t, 'openLeadSession')),
          ),
        ) : null,
      );
    }

    function TeamDrawer({ open, page, onPageChange, onClose, onOpenExperts, onOpenTeamLibrary, controller, snapshot, t, locale }) {
      const panelRef = React.useRef(null);
      const settingsDraftOwner = React.useId();
      const [expandedId, setExpandedId] = React.useState(null);
      const [notice, setNotice] = React.useState(null);
      const [settingsDirty, setSettingsDirty] = React.useState(false);
      const [leaveIntent, setLeaveIntent] = React.useState(null);
      const autoExpandChecked = React.useRef(false);
      const rows = drawerProjects(snapshot, snapshot.settings, locale);
      const firstProjectId = rows.length ? String(rows[0].project.id) : null;

      React.useEffect(() => {
        if (!open) {
          autoExpandChecked.current = false;
          setExpandedId(null);
          setSettingsDirty(false);
          setLeaveIntent(null);
          return;
        }
        if (autoExpandChecked.current || !snapshot.loaded) return;
        autoExpandChecked.current = true;
        if (snapshot.settings.drawer.autoExpandFirst && firstProjectId) setExpandedId(firstProjectId);
      }, [open, snapshot.loaded, snapshot.settings.drawer.autoExpandFirst, firstProjectId]);

      React.useEffect(() => {
        if (page !== 'settings') {
          setSettingsDirty(false);
          setLeaveIntent(null);
        }
      }, [page]);

      React.useEffect(() => {
        if (!open) return undefined;
        const panel = panelRef.current;
        if (!panel) return undefined;
        const viewport = window.visualViewport;
        let frame = 0;
        const syncViewport = () => {
          frame = 0;
          const rootZoom = Number.parseFloat(window.getComputedStyle(document.documentElement).zoom) || 1;
          const width = (viewport?.width || window.innerWidth) / rootZoom;
          const height = (viewport?.height || window.innerHeight) / rootZoom;
          const left = (viewport?.offsetLeft || 0) / rootZoom;
          const bottom = Math.max(0, (window.innerHeight - (viewport?.height || window.innerHeight) - (viewport?.offsetTop || 0)) / rootZoom);
          panel.style.setProperty('--at-drawer-vv-width', `${width}px`);
          panel.style.setProperty('--at-drawer-vv-max-height', `${height * 0.82}px`);
          panel.style.setProperty('--at-drawer-vv-left', `${left}px`);
          panel.style.setProperty('--at-drawer-vv-bottom', `${bottom}px`);
        };
        const scheduleSync = () => {
          if (!frame) frame = window.requestAnimationFrame(syncViewport);
        };
        syncViewport();
        window.addEventListener('resize', scheduleSync);
        viewport?.addEventListener('resize', scheduleSync);
        viewport?.addEventListener('scroll', scheduleSync);
        const resizeObserver = new ResizeObserver(scheduleSync);
        resizeObserver.observe(document.documentElement);
        const mutationObserver = new MutationObserver(scheduleSync);
        mutationObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'class'] });
        return () => {
          window.cancelAnimationFrame(frame);
          window.removeEventListener('resize', scheduleSync);
          viewport?.removeEventListener('resize', scheduleSync);
          viewport?.removeEventListener('scroll', scheduleSync);
          resizeObserver.disconnect();
          mutationObserver.disconnect();
        };
      }, [open]);

      React.useEffect(() => {
        if (!open) return undefined;
        const previous = document.activeElement;
        const panel = panelRef.current;
        const removeOverlay = pushOverlay(panel);
        const frame = window.requestAnimationFrame(() => {
          const preferred = panel && focusableElements(panel).find(element => element.getAttribute('data-autofocus') === 'true');
          (preferred || panel)?.focus?.();
        });
        return () => {
          window.cancelAnimationFrame(frame);
          removeOverlay();
          if (previous && previous.isConnected && typeof previous.focus === 'function') previous.focus();
        };
      }, [open]);

      const requestLeave = React.useCallback(target => {
        if (page === 'settings' && settingsDirty) {
          setLeaveIntent(target);
          return;
        }
        if (target === 'back') onPageChange('teams');
        else onClose();
      }, [page, settingsDirty, onPageChange, onClose]);

      const onKeyDownCapture = React.useCallback(event => {
        const panel = panelRef.current;
        if (!isTopOverlay(panel)) return;
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          requestLeave('close');
          return;
        }
        if (event.key !== 'Tab') return;
        if (!panel) return;
        const items = focusableElements(panel);
        if (!items.length) {
          event.preventDefault();
          panel.focus();
          return;
        }
        const first = items[0];
        const last = items[items.length - 1];
        const active = document.activeElement;
        if (event.shiftKey && (active === first || !panel.contains(active))) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && (active === last || !panel.contains(active))) {
          event.preventDefault();
          first.focus();
        }
      }, [requestLeave]);

      React.useEffect(() => {
        if (!open) return undefined;
        document.addEventListener('keydown', onKeyDownCapture, true);
        return () => document.removeEventListener('keydown', onKeyDownCapture, true);
      }, [open, onKeyDownCapture]);

      if (!open) return null;
      const title = page === 'settings' ? translate(t, 'settingsTitle') : translate(t, 'teamsDrawerTitle');
      let content;
      if (page === 'settings') {
        content = h(TeamSettingsWorkspace, {
          controller,
          snapshot,
          t,
          locale,
          onCancel: () => onPageChange('teams'),
          onDirtyChange: setSettingsDirty,
          draftOwner: settingsDraftOwner,
        });
      } else if (!snapshot.loaded) {
        content = h('div', { className: 'at-loading', role: 'status' }, h(Spinner), translate(t, 'loadingTeams'));
      } else if (!snapshot.hasData) {
        content = h('div', { className: 'at-empty at-drawer-empty' },
          h('h3', { className: 'at-empty-title' }, translate(t, 'loadFailedTeams')),
          h('p', { className: 'at-empty-body' }, snapshot.error || translate(t, 'error_network')),
          h(Button, { icon: 'refresh', onClick: () => controller.refresh(true), busy: snapshot.refreshing }, translate(t, 'retry')),
        );
      } else if (!rows.length) {
        content = h('div', { className: 'at-empty at-drawer-empty' },
          h('h3', { className: 'at-empty-title' }, translate(t, 'noProjectsDrawer')),
          h('p', { className: 'at-empty-body' }, translate(t, 'noProjectsDrawerBody')),
            h(Button, { icon: 'plus', variant: 'primary', onClick: () => { controller.openCreateProject(); onClose(); } }, translate(t, 'openWorkbench')),
        );
      } else {
        content = h('div', { className: 'at-drawer-projects' }, rows.map(row => h(DrawerProjectCard, {
          key: row.project.id,
          row,
          expanded: expandedId === String(row.project.id),
          onToggle: () => {
            autoExpandChecked.current = true;
            setExpandedId(current => current === String(row.project.id) ? null : String(row.project.id));
          },
          settings: snapshot.settings,
          t,
          locale,
          onOpenProject: projectId => { controller.openProject(projectId); onClose(); },
          onOpenLead: async project => {
            await controller.openLeadSession(project);
            setNotice({ tone: 'success', message: translate(t, 'sessionOpened') });
          },
          onStartLead: async project => {
            await controller.startLead(project.id);
            setNotice({ tone: 'success', message: translate(t, 'leadStarted') });
          },
        })));
      }

      return h(React.Fragment, null,
        h('div', { className: 'at-drawer-backdrop', 'aria-hidden': true, onMouseDown: event => { if (event.target === event.currentTarget) requestLeave('close'); } }),
        h('section', {
          ref: panelRef,
          id: 'at-team-drawer',
          className: `at-drawer at-drawer-${snapshot.settings.drawer.density}${page === 'settings' ? ' at-drawer-wide' : ''}`,
          role: 'dialog',
          'aria-modal': true,
          'aria-labelledby': 'at-team-drawer-title',
          'aria-busy': snapshot.refreshing || !snapshot.loaded ? true : undefined,
          tabIndex: -1,
        },
          h('header', { className: 'at-drawer-header' },
            h('div', { className: 'at-drawer-heading' },
              h('h2', { className: 'at-drawer-title', id: 'at-team-drawer-title' }, title),
              page === 'teams' ? h('p', { className: 'at-drawer-count' }, translate(t, 'projectCount', { count: rows.length })) : null,
            ),
            h('div', { className: 'at-drawer-actions' },
              h('button', { type: 'button', className: 'at-icon-button', onClick: () => controller.refresh(false), disabled: snapshot.refreshing, 'aria-label': translate(t, 'refresh'), title: translate(t, 'refresh') }, h(Icon, { name: 'refresh', size: 16 })),
              page === 'teams' ? h('button', { type: 'button', className: 'at-icon-button', onClick: () => onPageChange('settings'), 'aria-label': translate(t, 'drawerSettings'), title: translate(t, 'drawerSettings') }, h(Icon, { name: 'settings', size: 16 }))
                : h('button', { type: 'button', className: 'at-icon-button', onClick: () => requestLeave('back'), 'aria-label': translate(t, 'teamsDrawerTitle'), title: translate(t, 'teamsDrawerTitle') }, h(Icon, { name: 'back', size: 16 })),
              h('button', { type: 'button', className: 'at-icon-button at-close-button', onClick: () => requestLeave('close'), 'aria-label': translate(t, 'close'), title: translate(t, 'close'), 'data-autofocus': 'true' }, '×'),
            ),
          ),
          h('div', { className: 'at-drawer-body' },
            page === 'teams' && onOpenTeamLibrary ? h('button', {
              type: 'button',
              className: 'at-drawer-expert-entry',
              onClick: onOpenTeamLibrary,
              'aria-label': translate(t, 'openTeamLibrary'),
            },
              h(Icon, { name: 'library', size: 18 }),
              h('span', { className: 'at-drawer-expert-entry-copy' },
                h('span', null, translate(t, 'teamLibraryTitle')),
                h('span', { className: 'at-drawer-expert-entry-hint' },
                  translate(t, 'teamLibraryCount', {
                    preset: Array.isArray(snapshot.presetTeams) ? snapshot.presetTeams.length : 0,
                    custom: Array.isArray(snapshot.customTeams) ? snapshot.customTeams.length : 0,
                  })),
              ),
              h(Icon, { name: 'chevron', size: 14 }),
            ) : null,
            page === 'teams' && onOpenExperts ? h('button', {
              type: 'button',
              className: 'at-drawer-expert-entry',
              onClick: onOpenExperts,
              'aria-label': translate(t, 'openExperts'),
            },
              h(Icon, { name: 'library', size: 18 }),
              h('span', { className: 'at-drawer-expert-entry-copy' },
                h('span', null, translate(t, 'expertsTitle')),
                h('span', { className: 'at-drawer-expert-entry-hint' }, translate(t, 'expertsCount', { count: Array.isArray(snapshot.experts) ? snapshot.experts.length : 0 })),
              ),
              h(Icon, { name: 'chevron', size: 14 }),
            ) : null,
            h(Notice, { notice, onDismiss: () => setNotice(null), dismissLabel: translate(t, 'dismiss') }),
            snapshot.error && snapshot.hasData ? h(Notice, { notice: { tone: 'error', message: snapshot.error }, onDismiss: () => controller.refresh(true), dismissLabel: translate(t, 'retry') }) : null,
            content,
          ),
          h('footer', { className: 'at-drawer-footer' },
            snapshot.settings.refreshIntervalMs === 0
              ? translate(t, 'refreshManual')
              : translate(t, 'refreshEvery', { seconds: snapshot.settings.refreshIntervalMs / 1000 }),
          ),
        ),
        leaveIntent ? h(ConfirmDialog, {
          title: translate(t, 'discardChangesTitle'),
          message: translate(t, 'discardChangesBody'),
          confirmLabel: translate(t, 'discardChanges'),
          cancelLabel: translate(t, 'continueEditing'),
          onClose: () => setLeaveIntent(null),
          onConfirm: () => {
            const target = leaveIntent;
            clearSettingsDraft(settingsDraftOwner);
            setSettingsDirty(false);
            setLeaveIntent(null);
            if (target === 'back') onPageChange('teams');
            else onClose();
          },
        }) : null,
      );
    }

    function SidebarTeamAction({ wide, useDocumentPortal, controller, t, localeService }) {
      useLocaleRevision(localeService);
      const activeLocaleTag = localeId(localeService);
      const [open, setOpen] = React.useState(false);
      const [expertOpen, setExpertOpen] = React.useState(false);
      const [libraryOpen, setLibraryOpen] = React.useState(false);
      const [page, setPage] = React.useState('teams');
      const snapshot = useTeamController(controller);
      const DocumentPortal = typeof useDocumentPortal === 'function' ? useDocumentPortal() : null;
      useTeamIntent(controller, snapshot.intentRevision, 'sidebar', intent => {
        if (intent.kind !== 'settings') return;
        setExpertOpen(false);
        setLibraryOpen(false);
        setPage('settings');
        setOpen(true);
      });
      const drawer = h(TeamDrawer, {
        open,
        page,
        onPageChange: setPage,
        onClose: () => setOpen(false),
        onOpenExperts: () => { setOpen(false); setExpertOpen(true); },
        onOpenTeamLibrary: () => { setOpen(false); setLibraryOpen(true); },
        controller,
        snapshot,
        t,
        locale: activeLocaleTag,
      });
      const expertPanel = h(ExpertLibraryPanel, {
        open: expertOpen,
        onClose: () => setExpertOpen(false),
        controller,
        snapshot,
        t,
        locale: activeLocaleTag,
      });
      const libraryPanel = h(TeamLibraryPanel, {
        open: libraryOpen,
        onClose: () => setLibraryOpen(false),
        controller,
        snapshot,
        t,
        locale: activeLocaleTag,
      });
      return h(React.Fragment, null,
        h('button', {
          type: 'button',
          className: 'at-sidebar-team-action',
          'aria-expanded': open,
          'aria-controls': 'at-team-drawer',
          'aria-label': translate(t, 'openTeams'),
          title: translate(t, 'teams'),
          onClick: () => { setExpertOpen(false); setLibraryOpen(false); setPage('teams'); setOpen(current => !current); },
        },
          h(Icon, { name: 'team', size: 16 }),
          wide ? h('span', { className: 'at-sidebar-team-action-label' }, translate(t, 'teams')) : null,
        ),
        open ? (DocumentPortal ? h(DocumentPortal, null, drawer) : drawer) : null,
        expertOpen ? (DocumentPortal ? h(DocumentPortal, null, expertPanel) : expertPanel) : null,
        libraryOpen ? (DocumentPortal ? h(DocumentPortal, null, libraryPanel) : libraryPanel) : null,
      );
    }

    function TeamSettingsWorkspace({ controller, snapshot, t, locale, onCancel, onDirtyChange, draftOwner }) {
      const [page, setPage] = React.useState('settings');
      const [discardConfirm, setDiscardConfirm] = React.useState(false);
      const [settingsDirty, setSettingsDirty] = React.useState(false);
      const idPrefix = React.useId();
      const draftOwnerId = draftOwner || idPrefix;
      const tabRefs = React.useRef({});
      const tabs = [
        ['settings', 'settingsTitle'],
        ['experts', 'settingsExpertsTab'],
        ['library', 'settingsTeamLibraryTab'],
      ];
      const selectTab = value => {
        if (tabs.some(([tab]) => tab === value)) setPage(value);
      };
      const onTabKeyDown = event => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const current = tabs.findIndex(([value]) => value === page);
        const next = event.key === 'Home' ? 0
          : event.key === 'End' ? tabs.length - 1
            : (current + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
        selectTab(tabs[next][0]);
        if (tabRefs.current[tabs[next][0]]) tabRefs.current[tabs[next][0]].focus();
      };
      const requestCancel = dirty => {
        if (dirty) setDiscardConfirm(true);
        else if (onCancel) onCancel();
      };
      const handleDirtyChange = React.useCallback(dirty => {
        setSettingsDirty(dirty);
        if (onDirtyChange) onDirtyChange(dirty);
      }, [onDirtyChange]);
      return h(React.Fragment, null, h('div', { className: 'at-team-settings' },
        settingsDirty ? h('p', { className: 'at-settings-status at-settings-dirty', role: 'status' }, translate(t, 'settingsUnsaved')) : null,
        h('nav', { className: 'at-team-settings-tabs', role: 'tablist', 'aria-label': translate(t, 'teams') },
          tabs.map(([value, key]) => h('button', {
            key: value,
            ref: element => { tabRefs.current[value] = element; },
            type: 'button',
            role: 'tab',
            id: `${idPrefix}-${value}-tab`,
            className: 'at-team-settings-tab',
            'aria-selected': page === value,
            'aria-controls': `${idPrefix}-${value}-panel`,
            tabIndex: page === value ? 0 : -1,
            onClick: () => selectTab(value),
            onKeyDown: onTabKeyDown,
          }, translate(t, key))),
        ),
        h('div', { role: 'tabpanel', id: `${idPrefix}-settings-panel`, 'aria-labelledby': `${idPrefix}-settings-tab`, hidden: page !== 'settings' },
          h(SettingsForm, { controller, snapshot, t, onCancel: requestCancel, onDirtyChange: handleDirtyChange, draftOwner: draftOwnerId }),
        ),
        h('div', { role: 'tabpanel', id: `${idPrefix}-experts-panel`, 'aria-labelledby': `${idPrefix}-experts-tab`, hidden: page !== 'experts' },
          h(ExpertLibrary, { controller, snapshot, t, locale, active: page === 'experts' }),
        ),
        h('div', { role: 'tabpanel', id: `${idPrefix}-library-panel`, 'aria-labelledby': `${idPrefix}-library-tab`, hidden: page !== 'library' },
          h(TeamLibrary, { controller, snapshot, t, locale }),
        ),
      ), discardConfirm ? h(ConfirmDialog, {
        title: translate(t, 'discardChangesTitle'),
        message: translate(t, 'discardChangesBody'),
        confirmLabel: translate(t, 'discardChanges'),
        cancelLabel: translate(t, 'continueEditing'),
        onClose: () => setDiscardConfirm(false),
        onConfirm: () => {
          clearSettingsDraft(draftOwnerId);
          setDiscardConfirm(false);
          if (onCancel) onCancel();
        },
      }) : null);
    }

    function TeamSettingsSection({ controller, t, close, localeService }) {
      useLocaleRevision(localeService);
      const localeTag = localeId(localeService);
      const snapshot = useTeamController(controller);
      return h(TeamSettingsWorkspace, { controller, snapshot, t, locale: localeTag, onCancel: close });
    }

    function CreateProjectDialog({ t, onClose, onSubmit, busy, teams = [], experts = [], initialTeamId = '' }) {
      const [submitting, setSubmitting] = React.useState(false);
      const [error, setError] = React.useState('');
      const [fieldErrors, setFieldErrors] = React.useState({});
      const [teamId, setTeamId] = React.useState(initialTeamId ? String(initialTeamId) : '');
      const [goal, setGoal] = React.useState('');
      const [leadName, setLeadName] = React.useState('');
      const goalAutoValue = React.useRef('');
      const leadAutoValue = React.useRef('');
      const pending = busy || submitting;
      const teamList = Array.isArray(teams) ? teams : [];
      const expertList = Array.isArray(experts) ? experts : [];
      const selectedTeam = teamList.find(team => String(team.id) === String(teamId)) || null;
      const previewMembers = selectedTeam && Array.isArray(selectedTeam.members)
        ? selectedTeam.members.map(member => resolveTeamMember(member, expertList)) : [];
      const selectTeam = value => {
        setTeamId(value);
        setFieldErrors(current => ({ ...current, goal: '' }));
        const team = teamList.find(item => String(item.id) === String(value));
        if (!team) return;
        if (!goal.trim() || goal === goalAutoValue.current) {
          const nextGoal = team.goal || '';
          goalAutoValue.current = nextGoal;
          setGoal(nextGoal);
        }
        if (!leadName.trim() || leadName === leadAutoValue.current) {
          const nextLeadName = suggestedLeadName(team, expertList);
          leadAutoValue.current = nextLeadName;
          setLeadName(nextLeadName);
        }
      };
      const submit = async event => {
        event.preventDefault();
        if (pending) return;
        const form = event.currentTarget;
        const values = new FormData(form);
        const name = String(values.get('name') || '').trim();
        const directory = String(values.get('directory') || '').trim();
        const normalizedGoal = goal.trim();
        if (!name || !normalizedGoal || !directory) {
          const message = translate(t, 'error_required');
          setError('');
          setFieldErrors({ name: !name ? message : '', goal: !normalizedGoal ? message : '', directory: !directory ? message : '' });
          return;
        }
        const normalizedLeadName = leadName.trim();
        setSubmitting(true);
        setError('');
        setFieldErrors({});
        try {
          const ok = await onSubmit({
            name,
            goal: normalizedGoal,
            directory,
            ...(normalizedLeadName ? { leadName: normalizedLeadName } : {}),
            ...(selectedTeam ? { teamId: selectedTeam.id } : {}),
          });
          if (ok) onClose();
        } catch (submitError) {
          setError(localizeError(submitError, t));
        } finally {
          setSubmitting(false);
        }
      };
      return h(Dialog, { title: translate(t, 'createProjectTitle'), closeLabel: translate(t, 'close'), onClose, busy: pending, className: 'at-apply-dialog' },
        h('form', { onSubmit: submit, noValidate: true },
          h('p', { className: 'at-hint', style: { marginBottom: '14px' } }, translate(t, 'createProjectHint')),
          h('div', { className: 'at-form-grid' },
            h(Field, { id: 'at-project-name', label: translate(t, 'name'), error: fieldErrors.name, full: true },
              h('input', { id: 'at-project-name', name: 'name', className: 'at-input', required: true, disabled: pending, 'data-autofocus': 'true', placeholder: translate(t, 'projectNamePlaceholder'), onChange: () => setFieldErrors(current => ({ ...current, name: '' })) }),
            ),
            h(Field, { id: 'at-project-team', label: translate(t, 'createProjectTeam'), hint: translate(t, 'createProjectTeamHint'), full: true },
              h('select', {
                id: 'at-project-team', className: 'at-select', value: teamId, disabled: pending,
                onChange: event => selectTeam(event.target.value),
              },
                h('option', { value: '' }, translate(t, 'createProjectTeamNone')),
                teamList.map(team => {
                  const complete = teamCompleteness(team, expertList).complete;
                  return h('option', { key: teamKey(team), value: team.id, disabled: !complete },
                    `${team.icon || '◆'} ${team.name} · ${translate(t, team.kind === 'preset' ? 'presetTeam' : 'customTeam')}${complete ? '' : `（${translate(t, 'teamIncomplete')}）`}`);
                }),
              ),
            ),
            h(Field, { id: 'at-project-goal', label: translate(t, 'projectGoal'), error: fieldErrors.goal, full: true },
              h('textarea', {
                id: 'at-project-goal', name: 'goal', className: 'at-textarea', required: true, disabled: pending,
                value: goal, placeholder: translate(t, 'projectGoalPlaceholder'),
                onChange: event => {
                  goalAutoValue.current = '';
                  setGoal(event.target.value);
                  setFieldErrors(current => ({ ...current, goal: '' }));
                },
              }),
            ),
            h(Field, { id: 'at-project-directory', label: translate(t, 'projectDirectory'), error: fieldErrors.directory, full: true },
              h('input', { id: 'at-project-directory', name: 'directory', className: 'at-input', required: true, disabled: pending, placeholder: translate(t, 'directoryPlaceholder'), spellCheck: false, onChange: () => setFieldErrors(current => ({ ...current, directory: '' })) }),
            ),
            h(Field, { id: 'at-project-lead', label: translate(t, 'leadName'), hint: translate(t, 'leadNameHint'), optional: translate(t, 'optional'), full: true },
              h('input', {
                id: 'at-project-lead', name: 'leadName', className: 'at-input', disabled: pending,
                value: leadName, placeholder: translate(t, 'leadNamePlaceholder'),
                onChange: event => { leadAutoValue.current = ''; setLeadName(event.target.value); },
              }),
            ),
          ),
          selectedTeam ? h('section', { className: 'at-create-team-preview', 'aria-labelledby': 'at-create-team-preview-title' },
            h('h3', { className: 'at-panel-title', id: 'at-create-team-preview-title' }, translate(t, 'createProjectMembersPreview')),
            h('p', { className: 'at-hint' }, translate(t, 'createProjectTeamMemberCount', { count: previewMembers.length })),
            previewMembers.length ? h('ul', { className: 'at-chip-list', style: { marginTop: '8px' } }, previewMembers.map((member, index) =>
              h('li', { className: 'at-chip', key: member.id || index },
                `${member.name || translate(t, 'teamMemberUnnamed')}${member.role ? ` · ${member.role}` : ''}${member.suggestedLead ? ` · ${translate(t, 'suggestedLead')}` : ''}`))) : null,
          ) : null,
          h('div', { className: 'at-dialog-footer' },
            h(FormError, { message: error, docked: true }),
            h('div', { className: 'at-form-actions' },
              h(Button, { onClick: onClose, disabled: pending }, translate(t, 'cancel')),
              h(Button, { type: 'submit', variant: 'primary', busy: pending }, pending ? translate(t, 'creating') : translate(t, 'create')),
            ),
          ),
        ),
      );
    }

    function ImportProjectsDialog({ t, onClose, onImport, onOpenProject, busy, workspaceService }) {
      const formId = React.useId();
      const [sourceTab, setSourceTab] = React.useState('workspace');
      const [candidates, setCandidates] = React.useState([]);
      const [candidatesLoading, setCandidatesLoading] = React.useState(true);
      const [candidatesAvailable, setCandidatesAvailable] = React.useState(true);
      const [candidatesError, setCandidatesError] = React.useState('');
      const [query, setQuery] = React.useState('');
      const debouncedQuery = useDebouncedValue(query, 180);
      const [filter, setFilter] = React.useState('all');
      const [selectedWorkspaces, setSelectedWorkspaces] = React.useState(() => new Set());
      const [localDirectories, setLocalDirectories] = React.useState([]);
      const [selectedDirectories, setSelectedDirectories] = React.useState(() => new Set());
      const [directoryInput, setDirectoryInput] = React.useState('');
      const [inspection, setInspection] = React.useState(null);
      const [inspecting, setInspecting] = React.useState(false);
      const [picking, setPicking] = React.useState(false);
      const [directoryError, setDirectoryError] = React.useState('');
      const [directoryNotice, setDirectoryNotice] = React.useState('');
      const [startLead, setStartLead] = React.useState(false);
      const [submitting, setSubmitting] = React.useState(false);
      const [error, setError] = React.useState('');
      const [result, setResult] = React.useState(null);
      const candidateRequestRef = React.useRef(null);
      const selectAllRef = React.useRef(null);
      const resultRef = React.useRef(null);
      const tabRefs = React.useRef({});
      const mountedRef = React.useRef(true);
      const submitLockRef = React.useRef(false);
      const pending = Boolean(busy) || submitting;
      const actionPending = pending || inspecting || picking;
      const canPickDirectory = Boolean(workspaceService && typeof workspaceService.pickDirectory === 'function');

      React.useEffect(() => {
        mountedRef.current = true;
        return () => { mountedRef.current = false; };
      }, []);

      const loadCandidates = React.useCallback(async () => {
        if (candidateRequestRef.current) candidateRequestRef.current.abort();
        const requestController = new AbortController();
        candidateRequestRef.current = requestController;
        setCandidatesLoading(true);
        setCandidatesError('');
        try {
          const data = await postAction('listImportCandidates', {}, t, requestController.signal);
          if (!mountedRef.current || requestController.signal.aborted) return;
          setCandidatesAvailable(Boolean(data && data.available !== false));
          setCandidates(normalizeImportCandidates(data));
        } catch (loadError) {
          if (!mountedRef.current || requestController.signal.aborted || loadError.name === 'AbortError') return;
          setCandidatesError(localizeError(loadError, t));
        } finally {
          if (candidateRequestRef.current === requestController) candidateRequestRef.current = null;
          if (mountedRef.current && !requestController.signal.aborted) setCandidatesLoading(false);
        }
      }, [t]);

      React.useEffect(() => {
        void loadCandidates();
        return () => {
          if (candidateRequestRef.current) candidateRequestRef.current.abort();
        };
      }, [loadCandidates]);

      React.useEffect(() => {
        if (result && resultRef.current && typeof resultRef.current.focus === 'function') resultRef.current.focus();
      }, [result]);

      const filteredCandidates = React.useMemo(() => filterImportCandidates(candidates, debouncedQuery, filter), [
        candidates, debouncedQuery, filter,
      ]);
      const visibleAvailable = filteredCandidates.filter(candidate => candidate.available);
      const selectedVisibleCount = visibleAvailable.filter(candidate => selectedWorkspaces.has(candidate.key)).length;
      const allVisibleSelected = visibleAvailable.length > 0 && selectedVisibleCount === visibleAvailable.length;
      const selectedWorkspaceItems = candidates.filter(candidate => candidate.available && selectedWorkspaces.has(candidate.key));
      const selectedLocalItems = localDirectories.filter(directory => directory.state === 'available' && selectedDirectories.has(directory.key));
      const selectedWorkspaceCount = selectedWorkspaceItems.length;
      const selectedLocalCount = selectedLocalItems.length;
      const selectedCount = selectedWorkspaceCount + selectedLocalCount;
      const selectionLimitReached = selectedCount >= IMPORT_SELECTION_LIMIT;

      React.useEffect(() => {
        if (selectAllRef.current) selectAllRef.current.indeterminate = selectedVisibleCount > 0 && !allVisibleSelected;
      }, [selectedVisibleCount, allVisibleSelected]);

      const candidateStatus = candidate => {
        if (candidate.importState === 'imported') return { label: translate(t, 'importStatusImported'), tone: 'success' };
        if (candidate.missingDir) return { label: translate(t, 'importStatusMissingDir'), tone: 'error' };
        if (candidate.importState === 'unavailable') return { label: translate(t, 'importStatusUnavailable'), tone: 'error' };
        return { label: translate(t, 'importStatusAvailable'), tone: 'brand' };
      };

      const directoryStatus = state => {
        if (state === 'imported') return { label: translate(t, 'importStatusImported'), tone: 'success' };
        if (state === 'unavailable') return { label: translate(t, 'importStatusUnavailable'), tone: 'error' };
        return { label: translate(t, 'importStatusAvailable'), tone: 'brand' };
      };

      const selectTab = tab => {
        if (actionPending || tab === sourceTab) return;
        setSourceTab(tab);
        setError('');
      };

      const onTabKeyDown = event => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const tabs = ['workspace', 'local'];
        const current = tabs.indexOf(sourceTab);
        const next = event.key === 'Home' ? 0
          : event.key === 'End' ? tabs.length - 1
            : (current + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
        selectTab(tabs[next]);
        if (tabRefs.current[tabs[next]]) tabRefs.current[tabs[next]].focus();
      };

      const toggleWorkspace = candidate => {
        if (actionPending || !candidate.available) return;
        if (!selectedWorkspaces.has(candidate.key) && selectionLimitReached) return;
        setSelectedWorkspaces(current => {
          const next = new Set(current);
          if (next.has(candidate.key)) next.delete(candidate.key); else next.add(candidate.key);
          return next;
        });
      };

      const toggleSelectAll = () => {
        if (actionPending || !visibleAvailable.length || (selectionLimitReached && !allVisibleSelected)) return;
        setSelectedWorkspaces(current => {
          const next = new Set(current);
          if (allVisibleSelected) {
            visibleAvailable.forEach(candidate => next.delete(candidate.key));
          } else {
            let remaining = Math.max(0, IMPORT_SELECTION_LIMIT - selectedCount);
            visibleAvailable.forEach(candidate => {
              if (remaining <= 0 || next.has(candidate.key)) return;
              next.add(candidate.key);
              remaining -= 1;
            });
          }
          return next;
        });
      };

      const directoryDuplicate = Boolean(importPathKey(directoryInput)) && localDirectories.some(directory =>
        importPathKey(directory.canonicalPath) === importPathKey(directoryInput)
        || importPathKey(directory.directory) === importPathKey(directoryInput));
      const inspectionDuplicate = Boolean(inspection) && localDirectories.some(directory =>
        importPathKey(directory.canonicalPath) === importPathKey(inspection.canonicalPath));
      const visibleDirectoryError = directoryError || (directoryDuplicate ? translate(t, 'importDirectoryDuplicate') : '');

      const inspectDirectory = async (rawPath, fromPicker = false) => {
        if (!fromPicker && actionPending) return;
        const directory = String(rawPath || '').trim();
        if (!directory) {
          setDirectoryError(translate(t, 'importDirectoryRequired'));
          return;
        }
        if (localDirectories.some(item => importPathKey(item.canonicalPath) === importPathKey(directory)
          || importPathKey(item.directory) === importPathKey(directory))) {
          setInspection(null);
          setDirectoryError(translate(t, 'importDirectoryDuplicate'));
          return;
        }
        setInspecting(true);
        setDirectoryError('');
        setDirectoryNotice('');
        setInspection(null);
        try {
          const data = await postAction('inspectDirectory', { directory }, t);
          if (!mountedRef.current) return;
          setInspection(normalizeDirectoryInspection(data));
        } catch (inspectError) {
          if (mountedRef.current) {
            let message = translate(t, 'importDirectoryInvalid');
            if (inspectError && inspectError.code === 'INVALID_ARGUMENT') {
              const reason = typeof inspectError.serverMessage === 'string' && inspectError.serverMessage.trim()
                ? inspectError.serverMessage.trim()
                : typeof inspectError.message === 'string' ? inspectError.message.trim() : '';
              if (reason && /[\u4e00-\u9fff]/.test(reason) && reason !== translate(t, 'error_invalid_argument')) message = `${message} ${reason}`;
            } else {
              message = localizeError(inspectError, t);
            }
            setDirectoryError(message);
          }
        } finally {
          if (mountedRef.current) setInspecting(false);
        }
      };

      const pickDirectory = async () => {
        if (!canPickDirectory || actionPending) return;
        setPicking(true);
        setDirectoryError('');
        setDirectoryNotice('');
        try {
          const picked = await workspaceService.pickDirectory();
          if (!mountedRef.current) return;
          if (typeof picked === 'string' && picked.trim()) {
            const directory = picked.trim();
            setDirectoryInput(directory);
            await inspectDirectory(directory, true);
          }
        } catch (pickError) {
          if (mountedRef.current) setDirectoryError(localizeError(pickError, t));
        } finally {
          if (mountedRef.current) setPicking(false);
        }
      };

      const addDirectory = () => {
        if (actionPending || !inspection || !inspection.available || inspectionDuplicate || selectionLimitReached) return;
        const key = importPathKey(inspection.canonicalPath);
        const directory = {
          key,
          directory: inspection.directory || inspection.canonicalPath,
          canonicalPath: inspection.canonicalPath,
          basename: inspection.basename,
          workspaceId: inspection.workspaceId,
          existingProjectId: inspection.existingProjectId,
          state: inspection.state,
        };
        setLocalDirectories(current => [...current, directory]);
        setSelectedDirectories(current => {
          const next = new Set(current);
          next.add(key);
          return next;
        });
        setDirectoryInput('');
        setInspection(null);
        setDirectoryError('');
        setDirectoryNotice(translate(t, 'importDirectoryAdded'));
      };

      const removeDirectory = key => {
        if (actionPending) return;
        setLocalDirectories(current => current.filter(directory => directory.key !== key));
        setSelectedDirectories(current => {
          const next = new Set(current);
          next.delete(key);
          return next;
        });
        if (inspection && importPathKey(inspection.canonicalPath) === key) setInspection(null);
      };

      const toggleDirectory = key => {
        if (actionPending) return;
        if (!selectedDirectories.has(key) && selectionLimitReached) return;
        setSelectedDirectories(current => {
          const next = new Set(current);
          if (next.has(key)) next.delete(key); else next.add(key);
          return next;
        });
      };

      const items = [
        ...selectedWorkspaceItems.map(candidate => ({
          source: 'workspace', workspaceId: candidate.workspaceId,
        })),
        ...selectedLocalItems.map(directory => ({
          source: 'local', directory: directory.canonicalPath,
        })),
      ];

      const submit = async event => {
        event.preventDefault();
        if (actionPending || submitLockRef.current) return;
        if (!items.length) {
          setError(translate(t, 'importNoSelection'));
          return;
        }
        submitLockRef.current = true;
        setSubmitting(true);
        setError('');
        try {
          const response = await onImport({ items, startLead });
          if (!mountedRef.current) return;
          setResult({ ...response, ...normalizeImportResults(response), items });
        } catch (importError) {
          if (mountedRef.current) setError(localizeError(importError, t));
        } finally {
          submitLockRef.current = false;
          if (mountedRef.current) setSubmitting(false);
        }
      };

      const resultSource = row => result && Array.isArray(result.items) ? result.items[row.index] : null;
      const resultName = row => {
        if (row.project && row.project.name) return row.project.name;
        const source = resultSource(row);
        if (source && source.source === 'workspace') {
          const candidate = candidates.find(item => item.workspaceId === source.workspaceId);
          return candidate ? candidate.name : source.workspaceId;
        }
        if (source && source.source === 'local') {
          const directory = localDirectories.find(item => importPathKey(item.canonicalPath) === importPathKey(source.directory));
          return directory ? directory.basename : importPathBasename(source.directory);
        }
        return row.existingProjectId ? `#${row.existingProjectId}` : `#${row.index + 1}`;
      };
      const resultPath = row => {
        if (row.project && row.project.directory) return row.project.directory;
        const source = resultSource(row);
        if (source && source.source === 'local') return source.directory;
        if (source && source.source === 'workspace') {
          const candidate = candidates.find(item => item.workspaceId === source.workspaceId);
          return candidate ? candidate.path : '';
        }
        return '';
      };
      const failureMessage = row => {
        const code = row.errorCode || (row.error && typeof row.error.code === 'string' ? row.error.code : '');
        if (code === 'NOT_FOUND') return translate(t, 'importWorkspaceNotFound');
        if (code && ERROR_CODE_KEYS[code]) return translate(t, ERROR_CODE_KEYS[code]);
        return translate(t, 'error_general');
      };
      const renderResultGroup = (title, rows, tone) => rows.length ? h('section', { className: 'at-import-result-group', key: title },
        h('h3', { className: 'at-import-result-title' }, `${title} (${rows.length})`),
        h('ul', { className: 'at-import-result-list' }, rows.map((row, index) => {
          const project = row.project || null;
          const targetProjectId = project && project.id !== undefined && project.id !== null ? project.id : row.existingProjectId;
          return h('li', { className: 'at-import-result-item', key: project && project.id !== undefined ? `${row.status}:${project.id}` : `${row.status}:${row.index}:${index}` },
            h('div', { className: 'at-import-result-copy' },
              h('div', { className: 'at-import-result-name' }, resultName(row)),
              resultPath(row) ? h('div', { className: 'at-import-result-detail' }, resultPath(row)) : null,
              row.status === 'failed' ? h('div', { className: 'at-import-result-detail at-import-result-error' }, failureMessage(row)) : null,
            ),
            h('div', { className: 'at-detail-actions' },
              h(Badge, { tone }, title),
              targetProjectId !== undefined && targetProjectId !== null
                ? h(Button, { small: true, onClick: () => onOpenProject(targetProjectId) }, translate(t, 'importOpenImportedProject'))
                : null,
            ),
          );
        })),
      ) : null;

      if (result) {
        const leadFailures = Array.isArray(result.leadFailures) ? result.leadFailures : [];
        return h(Dialog, {
          title: translate(t, 'importProjectTitle'), closeLabel: translate(t, 'close'), onClose, busy: pending,
          className: 'at-import-dialog', backdropClassName: 'at-import-dialog-backdrop',
        },
          h('div', { className: 'at-import-results', 'aria-live': 'polite' },
            h('h3', { ref: resultRef, tabIndex: -1, className: 'at-import-result-title', style: { fontSize: '16px' } }, translate(t, 'importResultsTitle')),
            h('p', { className: 'at-hint' },
              `${translate(t, 'importResultCreated')} ${result.createdCount} · ${translate(t, 'importResultExisting')} ${result.existingCount} · ${translate(t, 'importResultFailed')} ${result.failedCount}`),
            renderResultGroup(translate(t, 'importResultCreated'), result.created.map(project => ({ project, status: 'created', index: -1 })), 'success'),
            renderResultGroup(translate(t, 'importResultExisting'), result.existing, ''),
            renderResultGroup(translate(t, 'importResultFailed'), result.failed, 'error'),
            leadFailures.length ? h('div', { className: 'at-import-warning', role: 'alert' },
              h('p', null, translate(t, 'importLeadStartFailed')),
              h('p', null, translate(t, 'importLeadStartFailedHint')),
              leadFailures.map((failure, index) => h('p', { key: `${failure.projectId}:${index}` },
                `${failure.name || `#${failure.projectId}`}: ${failure.message || translate(t, 'error_general')}`)),
            ) : null,
            result.refreshed === false ? h('div', { className: 'at-import-warning', role: 'alert' },
              h('p', null, translate(t, 'actionSubmittedRefreshFailed')),
            ) : null,
          ),
          h('div', { className: 'at-form-actions at-import-footer' },
            h(Button, { variant: 'primary', onClick: onClose }, translate(t, 'importDone')),
          ),
        );
      }

      const filters = [
        ['all', 'importFilterAll'],
        ['available', 'importFilterAvailable'],
        ['imported', 'importFilterImported'],
        ['unavailable', 'importFilterUnavailable'],
      ];
      const workspacePanel = sourceTab === 'workspace';
      return h(Dialog, {
        title: translate(t, 'importProjectTitle'), closeLabel: translate(t, 'close'), onClose, busy: actionPending,
        className: 'at-import-dialog', backdropClassName: 'at-import-dialog-backdrop',
      },
        h('form', { onSubmit: submit, noValidate: true },
          h('p', { className: 'at-import-intro' }, translate(t, 'importProjectSubtitle')),
          h('div', { className: 'at-import-tabs', role: 'tablist', 'aria-label': translate(t, 'importProjects') },
            h('button', {
              ref: element => { tabRefs.current.workspace = element; },
              type: 'button', role: 'tab', id: `${formId}-workspace-tab`, className: 'at-import-tab',
              'aria-selected': workspacePanel, 'aria-controls': `${formId}-workspace-panel`, tabIndex: workspacePanel ? 0 : -1,
              disabled: actionPending, onClick: () => selectTab('workspace'), onKeyDown: onTabKeyDown,
            }, translate(t, 'importSourceWorkspaceRecommended')),
            h('button', {
              ref: element => { tabRefs.current.local = element; },
              type: 'button', role: 'tab', id: `${formId}-local-tab`, className: 'at-import-tab',
              'aria-selected': !workspacePanel, 'aria-controls': `${formId}-local-panel`, tabIndex: workspacePanel ? -1 : 0,
              disabled: actionPending, onClick: () => selectTab('local'), onKeyDown: onTabKeyDown,
            }, translate(t, 'importSourceLocal')),
          ),
          h('div', { className: 'at-import-selection-bar', role: 'status', 'aria-live': 'polite' },
            h('div', { className: 'at-import-selection-copy' },
              h('span', { className: 'at-import-selection-count' }, translate(t, 'importSelectedCount', { count: selectedCount })),
              h('span', { className: 'at-hint' }, translate(t, 'importSelectionSummary', { workspace: selectedWorkspaceCount, local: selectedLocalCount })),
              h('span', { className: 'at-hint' }, translate(t, 'importSelectionSummaryHint')),
            ),
            selectionLimitReached ? h('span', { className: 'at-import-selection-limit' }, translate(t, 'importSelectionLimitReached')) : null,
          ),
          workspacePanel ? h('div', { role: 'tabpanel', id: `${formId}-workspace-panel`, 'aria-labelledby': `${formId}-workspace-tab` },
            h('div', { className: 'at-import-toolbar' },
              h('div', { className: 'at-import-search' },
                h('span', { className: 'at-import-search-icon' }, h(Icon, { name: 'search', size: 15 })),
                h('input', {
                  type: 'search', className: 'at-input', value: query, disabled: actionPending,
                  placeholder: translate(t, 'importSearchWorkspaces'), 'aria-label': translate(t, 'importSearchWorkspaces'),
                  'data-autofocus': 'true', onChange: event => setQuery(event.target.value),
                }),
              ),
              h('div', { className: 'at-import-filter-row', 'aria-label': translate(t, 'importFilterAll') },
                filters.map(([value, key]) => h('button', {
                  type: 'button', key: value, className: 'at-import-filter', 'aria-pressed': filter === value,
                  disabled: actionPending, onClick: () => setFilter(value),
                }, translate(t, key))),
              ),
            ),
            h('div', { className: 'at-import-selection-bar' },
              h('label', { className: 'at-import-selection-toggle' },
                h('input', {
                  ref: selectAllRef, type: 'checkbox', checked: allVisibleSelected,
                  disabled: actionPending || !visibleAvailable.length || (selectionLimitReached && !allVisibleSelected), onChange: toggleSelectAll,
                }),
                translate(t, 'importSelectAllAvailable'),
              ),
            ),
            candidatesLoading ? h('div', { className: 'at-import-empty', role: 'status' }, h(Spinner), translate(t, 'importLoadingCandidates'))
              : candidatesError ? h('div', { className: 'at-import-empty', role: 'alert' },
                h('p', { className: 'at-import-empty-title' }, translate(t, 'importCandidatesLoadFailed')),
                h('p', { className: 'at-import-empty-body' }, candidatesError),
                h(Button, { icon: 'refresh', onClick: () => loadCandidates(), disabled: actionPending }, translate(t, 'importRescan')),
              )
                : !candidatesAvailable ? h('div', { className: 'at-import-empty', role: 'alert' },
                  h('p', { className: 'at-import-empty-title' }, translate(t, 'importWorkspaceServiceUnavailable')),
                  h('p', { className: 'at-import-empty-body' }, translate(t, 'importWorkspaceServiceUnavailableHint')),
                  h(Button, { icon: 'refresh', onClick: () => loadCandidates(), disabled: actionPending }, translate(t, 'importRescan')),
                )
                  : !candidates.length ? h('div', { className: 'at-import-empty' },
                  h('p', { className: 'at-import-empty-title' }, translate(t, 'importNoWorkspacesTitle')),
                  h('p', { className: 'at-import-empty-body' }, translate(t, 'importNoWorkspacesBody')),
                )
                  : !filteredCandidates.length ? h('div', { className: 'at-import-empty' },
                    h('p', { className: 'at-import-empty-title' }, translate(t, 'importNoResultsTitle')),
                    h('p', { className: 'at-import-empty-body' }, translate(t, 'importNoResultsBody')),
                  )
                    : h('div', { className: 'at-import-list' }, filteredCandidates.map((candidate, index) => {
                      const status = candidateStatus(candidate);
                      const checked = selectedWorkspaces.has(candidate.key);
                      return h('label', {
                        key: candidate.key,
                        className: `at-import-item${checked ? ' at-import-item-selected' : ''}${candidate.available ? '' : ' at-import-item-disabled'}`,
                      },
                        h('input', {
                          id: `${formId}-workspace-${index}`, type: 'checkbox', className: 'at-import-checkbox',
                          checked, disabled: actionPending || !candidate.available || (!checked && selectionLimitReached), onChange: () => toggleWorkspace(candidate),
                        }),
                        h('div', { className: 'at-import-item-copy' },
                          h('div', { className: 'at-import-item-head' },
                            h('span', { className: 'at-import-item-name' }, candidate.name),
                            h(Badge, { tone: status.tone }, status.label),
                          ),
                          h('div', { className: 'at-import-item-path' }, candidate.path || '—'),
                          h('div', { className: 'at-import-item-meta' },
                            h('span', null, translate(t, 'importWorkspaceSessions', { count: candidate.sessionCount })),
                            h('span', null, `${translate(t, 'importUpdatedAt')} ${formatTime(candidate.updatedAt, 'zh-CN', t)}`),
                            candidate.workspaceId ? h('span', null, `${translate(t, 'importWorkspaceId')}: ${candidate.workspaceId}`) : null,
                          ),
                        ),
                      );
                    })),
          ) : h('div', { role: 'tabpanel', id: `${formId}-local-panel`, 'aria-labelledby': `${formId}-local-tab` },
            h('div', { className: 'at-import-local-form' },
              h(Field, { id: `${formId}-directory`, label: translate(t, 'importLocalDirectory'), error: visibleDirectoryError, full: true },
                h('input', {
                  id: `${formId}-directory`, className: 'at-input', value: directoryInput, disabled: actionPending,
                  placeholder: translate(t, 'importAbsolutePathPlaceholder'), spellCheck: false, 'data-autofocus': 'true',
                  onChange: event => {
                    setDirectoryInput(event.target.value);
                    setDirectoryError('');
                    setDirectoryNotice('');
                    setInspection(null);
                  },
                }),
              ),
              h('div', { className: 'at-import-local-actions' },
                canPickDirectory ? h(Button, { icon: 'external', onClick: pickDirectory, busy: picking, disabled: actionPending },
                  picking ? translate(t, 'importPickingDirectory') : translate(t, 'importPickDirectory')) : null,
                h(Button, {
                  icon: 'search', onClick: () => inspectDirectory(directoryInput), busy: inspecting,
                  disabled: actionPending || directoryDuplicate || !directoryInput.trim(),
                }, inspecting ? translate(t, 'importInspectingDirectory') : translate(t, 'importInspectDirectory')),
                inspection ? h(Button, {
                  onClick: addDirectory, disabled: actionPending || !inspection.available || inspectionDuplicate || selectionLimitReached,
                }, translate(t, 'importAddDirectory')) : null,
              ),
              !canPickDirectory ? h('p', { className: 'at-hint' }, translate(t, 'importManualPathHint')) : null,
              directoryNotice ? h('p', { className: 'at-hint', role: 'status' }, directoryNotice) : null,
              inspection ? h('div', { className: 'at-import-inspection', 'aria-live': 'polite' },
                h('div', { className: 'at-meta-row' },
                  h('span', { className: 'at-meta-label' }, translate(t, 'importCanonicalPath')),
                  h('span', { className: 'at-meta-value at-import-item-path' }, inspection.canonicalPath || '—')),
                h('div', { className: 'at-meta-row' },
                  h('span', { className: 'at-meta-label' }, translate(t, 'importBasename')),
                  h('span', { className: 'at-meta-value' }, inspection.basename || '—')),
                h('div', { className: 'at-meta-row' },
                  h('span', { className: 'at-meta-label' }, translate(t, 'importDirectoryState')),
                  h('span', { className: 'at-meta-value' }, h(Badge, { tone: directoryStatus(inspection.state).tone }, directoryStatus(inspection.state).label)),
                ),
                inspection.reason ? h('div', { className: 'at-meta-row' },
                  h('span', { className: 'at-meta-label' }, translate(t, 'importInspectReason')),
                  h('span', { className: 'at-meta-value' }, inspection.reason),
                ) : null,
                inspectionDuplicate ? h('p', { className: 'at-field-error', role: 'alert' }, translate(t, 'importDirectoryDuplicate')) : null,
              ) : null,
            ),
            localDirectories.length ? h('div', { className: 'at-import-directory-list' }, localDirectories.map((directory, index) => {
              const status = directoryStatus(directory.state);
              const checked = selectedDirectories.has(directory.key);
              return h('div', {
                key: directory.key,
                className: `at-import-directory${checked ? ' at-import-directory-selected' : ''}`,
              },
                h('input', {
                  id: `${formId}-local-${index}`, type: 'checkbox', className: 'at-import-checkbox',
                  checked, disabled: actionPending || directory.state !== 'available' || (!checked && selectionLimitReached), onChange: () => toggleDirectory(directory.key),
                }),
                h('label', { className: 'at-import-item-copy', htmlFor: `${formId}-local-${index}` },
                  h('div', { className: 'at-import-item-head' },
                    h('span', { className: 'at-import-item-name' }, directory.basename || '—'),
                    h(Badge, { tone: status.tone }, status.label),
                  ),
                  h('div', { className: 'at-import-item-path' }, directory.canonicalPath),
                ),
                h('button', {
                  type: 'button', className: 'at-icon-button', disabled: actionPending,
                  'aria-label': `${translate(t, 'importRemoveDirectory')}: ${directory.basename || directory.canonicalPath}`,
                  onClick: () => removeDirectory(directory.key),
                }, '×'),
              );
            })) : h('div', { className: 'at-import-empty' },
              h('p', { className: 'at-import-empty-title' }, translate(t, 'importNoLocalDirectoriesTitle')),
              h('p', { className: 'at-import-empty-body' }, translate(t, 'importNoLocalDirectoriesBody')),
            ),
          ),
          h('label', { className: 'at-import-options' },
            h('input', {
              type: 'checkbox', checked: startLead, disabled: actionPending,
              onChange: event => setStartLead(event.target.checked),
            }),
            h('span', { className: 'at-import-options-copy' },
              h('span', { className: 'at-import-option-label' }, translate(t, 'importStartLeadAfterImport')),
              h('span', { className: 'at-import-option-hint' }, translate(t, 'importStartLeadAfterImportHint')),
            ),
          ),
          h('div', { className: 'at-dialog-footer at-import-footer' },
            h(FormError, { message: error, docked: true }),
            h('div', { className: 'at-form-actions' },
              h(Button, { onClick: onClose, disabled: actionPending }, translate(t, 'cancel')),
              h(Button, { type: 'submit', variant: 'primary', busy: pending, disabled: actionPending },
                submitting ? translate(t, 'importImporting') : translate(t, 'importStartImport')),
            ),
          ),
        ),
      );
    }

    function ProjectMigrationBadge({ project, t }) {
      const migration = projectDirectoryMigration(project);
      if (!migration) return null;
      if (isMigrationSourceProject(project)) return h(Badge, { tone: 'warn' }, translate(t, 'migrationBadgeSource'));
      if (migration.state === 'preparing') return h(Badge, { tone: 'warn' }, translate(t, 'migrationBadgePreparing'));
      if (!isMigrationCopyProject(project)) return null;
      const staging = migration.state === 'staging';
      return h(Badge, { tone: staging ? 'warn' : 'brand' }, translate(t, staging ? 'migrationBadgeStaging' : 'migrationBadgeCopy'));
    }

    function ProjectMigrationNotice({ project, data, t, onOpenProject }) {
      const migration = projectDirectoryMigration(project);
      if (!migration || migration.state === 'rolled-back') return null;
      const projects = Array.isArray(data && data.projects) ? data.projects : [];
      if (isMigrationSourceProject(project)) {
        const targetProjectId = project.migratedToProjectId ?? migration.targetProjectId;
        const target = projects.find(item => String(item.id) === String(targetProjectId));
        const targetLabel = target && target.name ? target.name : `#${targetProjectId ?? '—'}`;
        return h('div', { className: 'at-notice at-migration-notice', role: 'status' },
          h('div', { className: 'at-migration-notice-copy' },
            h('p', null, translate(t, 'migrationReadOnlyNotice', { target: targetLabel })),
            h('p', null, translate(t, 'migrationReadOnlyAction')),
          ),
          targetProjectId !== undefined && targetProjectId !== null && typeof onOpenProject === 'function'
            ? h(Button, { small: true, onClick: () => onOpenProject(targetProjectId) }, translate(t, 'migrationOpenCopy'))
            : null,
        );
      }
      if (isMigrationCopyProject(project)) {
        const sourceProjectId = migration.sourceProjectId;
        return h('div', { className: 'at-notice at-migration-notice', role: 'status' },
          h('div', { className: 'at-migration-notice-copy' },
            h('p', null, translate(t, 'migrationBadgeCopy')),
            h('p', null, translate(t, 'migrationCopyNotice')),
          ),
          typeof onOpenProject === 'function'
            ? h(Button, { small: true, onClick: () => onOpenProject(sourceProjectId) }, translate(t, 'migrationOpenSource'))
            : null,
        );
      }
      return null;
    }

    function ProjectMigrationDialog({ t, project, onClose, onMigrate, onRollback, onOpenProject, busy, workspaceService }) {
      const formId = React.useId();
      const descriptionId = `${formId}-description`;
      const [directoryInput, setDirectoryInput] = React.useState('');
      const [inspection, setInspection] = React.useState(null);
      const [inspectionError, setInspectionError] = React.useState('');
      const [actionError, setActionError] = React.useState('');
      const [phase, setPhase] = React.useState('select');
      const [acknowledged, setAcknowledged] = React.useState(false);
      const [migrationId, setMigrationId] = React.useState('');
      const [result, setResult] = React.useState(null);
      const [inspecting, setInspecting] = React.useState(false);
      const [picking, setPicking] = React.useState(false);
      const [submitting, setSubmitting] = React.useState(false);
      const [rollingBack, setRollingBack] = React.useState(false);
      const [confirmingRollback, setConfirmingRollback] = React.useState(false);
      const [rollbackComplete, setRollbackComplete] = React.useState(false);
      const mountedRef = React.useRef(true);
      const submitLockRef = React.useRef(false);
      const pending = Boolean(busy) || inspecting || picking || submitting || rollingBack;
      const canPickDirectory = Boolean(workspaceService && typeof workspaceService.pickDirectory === 'function');
      React.useEffect(() => {
        mountedRef.current = true;
        return () => { mountedRef.current = false; };
      }, []);

      const resetInspection = () => {
        setInspection(null);
        setInspectionError('');
        setActionError('');
        setAcknowledged(false);
        setMigrationId('');
      };

      const inspectDirectory = async (rawPath, fromPicker = false) => {
        if (!fromPicker && pending) return;
        const directory = String(rawPath || '').trim();
        if (!directory) {
          setInspectionError(translate(t, 'importDirectoryRequired'));
          return;
        }
        setInspecting(true);
        setInspectionError('');
        setActionError('');
        setInspection(null);
        setAcknowledged(false);
        setMigrationId('');
        try {
          const data = await postAction('inspectProjectMigration', { projectId: project.id, directory }, t);
          if (!mountedRef.current) return;
          const normalized = normalizeProjectMigrationInspection(data);
          setInspection(normalized);
          if (normalized.canonicalPath) setDirectoryInput(normalized.canonicalPath);
        } catch (inspectError) {
          if (mountedRef.current) setInspectionError(localizeMigrationError(inspectError, t));
        } finally {
          if (mountedRef.current) setInspecting(false);
        }
      };

      const pickDirectory = async () => {
        if (!canPickDirectory || pending) return;
        setPicking(true);
        setInspectionError('');
        setActionError('');
        try {
          const picked = await workspaceService.pickDirectory();
          if (!mountedRef.current) return;
          if (typeof picked === 'string' && picked.trim()) {
            const directory = picked.trim();
            setDirectoryInput(directory);
            await inspectDirectory(directory, true);
          }
        } catch (pickError) {
          if (mountedRef.current) setInspectionError(localizeError(pickError, t));
        } finally {
          if (mountedRef.current) setPicking(false);
        }
      };

      const targetDuplicate = Boolean(inspection && inspection.existingProjectId !== undefined && inspection.existingProjectId !== null
        && String(inspection.existingProjectId).trim() !== '');
      const preflightBlockers = inspection ? [
        ...inspection.blockers,
        ...(inspection.running ? [translate(t, 'migrationProjectRunning')] : []),
        ...(inspection.archived ? [translate(t, 'migrationProjectArchived')] : []),
        ...(targetDuplicate ? [translate(t, 'migrationTargetDuplicate')] : []),
      ] : [];
      const canContinue = Boolean(inspection && inspection.canonicalPath && !preflightBlockers.length);
      const continueToConfirm = () => {
        if (pending) return;
        if (!inspection) {
          setActionError(translate(t, 'migrationPreflightRequired'));
          return;
        }
        if (!canContinue) {
          setActionError(translate(t, 'migrationPreflightBlocked'));
          return;
        }
        if (!migrationId) setMigrationId(createProjectMigrationId());
        setActionError('');
        setPhase('confirm');
      };

      const startMigration = async () => {
        if (pending || submitLockRef.current || !inspection || !acknowledged) return;
        submitLockRef.current = true;
        setSubmitting(true);
        setActionError('');
        setPhase('running');
        try {
          const response = await onMigrate({
            projectId: project.id,
            directory: inspection.canonicalPath,
            migrationId,
            confirmTaskChanges: true,
          });
          if (!mountedRef.current) return;
          const normalized = normalizeProjectMigrationResult(response);
          if (normalized.targetProjectId === undefined || normalized.targetProjectId === null) {
            throw new Error(translate(t, 'error_invalid'));
          }
          setResult(normalized);
          setPhase('success');
        } catch (migrationError) {
          if (mountedRef.current) {
            setActionError(localizeMigrationError(migrationError, t));
            setPhase('confirm');
          }
        } finally {
          submitLockRef.current = false;
          if (mountedRef.current) setSubmitting(false);
        }
      };

      const requestRollback = () => {
        if (pending || !result || !result.rollbackAvailable || rollbackComplete) return;
        setActionError('');
        setConfirmingRollback(true);
      };

      const confirmRollback = async () => {
        if (rollingBack || submitLockRef.current) return;
        submitLockRef.current = true;
        setRollingBack(true);
        setActionError('');
        try {
          await onRollback({ projectId: result.targetProjectId, migrationId });
          if (!mountedRef.current) return;
          setRollbackComplete(true);
          setConfirmingRollback(false);
        } catch (rollbackError) {
          if (mountedRef.current) {
            setActionError(localizeMigrationError(rollbackError, t));
            setConfirmingRollback(false);
          }
        } finally {
          submitLockRef.current = false;
          if (mountedRef.current) setRollingBack(false);
        }
      };

      const summaryRow = (label, value) => h('div', { className: 'at-meta-row' },
        h('span', { className: 'at-meta-label' }, label),
        h('span', { className: 'at-meta-value' }, value));
      const renderMessages = (label, messages, emptyKey) => h('div', null,
        h('span', { className: 'at-meta-label' }, label),
        messages.length
          ? h('ul', { className: 'at-migration-list' }, messages.map((message, index) => h('li', { key: `${index}:${message}` }, message)))
          : h('span', { className: 'at-hint' }, translate(t, emptyKey)));

      let body;
      if (phase === 'running') {
        body = h('div', { className: 'at-migration-progress', id: descriptionId, role: 'status', 'aria-live': 'polite' },
          h('h3', { className: 'at-migration-result-title', tabIndex: -1, 'data-autofocus': 'true' }, translate(t, 'migrationMigrating')),
          h('div', { className: 'at-progress-indeterminate', role: 'progressbar', 'aria-label': translate(t, 'migrationMigrating') },
            h('div', { className: 'at-progress-bar' })),
          h('p', null, translate(t, 'migrationProgress')),
        );
      } else if (phase === 'success' && result) {
        const normalizedIds = result.normalizedTaskIds;
        body = h('div', { className: 'at-migration-result', id: descriptionId, 'aria-live': 'polite' },
          h('h3', { className: 'at-migration-result-title', tabIndex: -1, 'data-autofocus': 'true' }, translate(t, rollbackComplete ? 'migrationRolledBackTitle' : 'migrationSuccessTitle')),
          rollbackComplete ? h('p', { className: 'at-hint' }, translate(t, 'migrationRolledBackMessage')) : null,
          h('dl', { className: 'at-migration-summary' },
            summaryRow(translate(t, 'migrationSourceProjectId'), String(result.sourceProjectId ?? project.id)),
            summaryRow(translate(t, 'migrationTargetProjectId'), String(result.targetProjectId ?? '—')),
            summaryRow(translate(t, 'migrationMigrationId'), migrationId || '—'),
            summaryRow(translate(t, 'migrationTaskMapCount'), migrationMapCount(result.taskMap)),
            summaryRow(translate(t, 'migrationSessionMapCount'), migrationMapCount(result.sessionMap)),
            h('div', { className: 'at-meta-row' },
              h('span', { className: 'at-meta-label' }, translate(t, 'migrationNormalizedTaskIds')),
              h('span', { className: 'at-meta-value' }, normalizedIds.length
                ? h('span', { className: 'at-migration-id-list' }, normalizedIds.map(id => h('span', { className: 'at-chip', key: id }, id)))
                : translate(t, 'migrationResultNone'))),
            summaryRow(translate(t, 'migrationRollbackAvailable'),
              h(Badge, { tone: result.rollbackAvailable && !rollbackComplete ? 'success' : '' },
                translate(t, result.rollbackAvailable && !rollbackComplete ? 'migrationYes' : 'migrationNo'))),
          ),
          renderMessages(translate(t, 'migrationWarnings'), result.warnings, 'migrationNoWarnings'),
          h(FormError, { message: actionError }),
          h('div', { className: 'at-migration-result-actions' },
            rollbackComplete
              ? h(Button, { onClick: () => onOpenProject(project.id) }, translate(t, 'migrationOpenSource'))
              : h(Button, {
                variant: 'primary', disabled: result.targetProjectId === undefined || result.targetProjectId === null,
                onClick: () => onOpenProject(result.targetProjectId),
              }, translate(t, 'migrationOpenCopy')),
            !rollbackComplete && result.rollbackAvailable
              ? h(Button, { variant: 'danger', onClick: requestRollback, busy: rollingBack }, rollingBack ? translate(t, 'migrationRollingBack') : translate(t, 'migrationRollback'))
              : null,
            h(Button, { onClick: onClose, disabled: rollingBack }, translate(t, 'migrationDone')),
          ),
        );
      } else if (phase === 'confirm') {
        body = h('div', { className: 'at-migration-form', id: descriptionId },
          h('section', { 'aria-labelledby': `${formId}-confirm-title` },
            h('h3', { className: 'at-panel-title', id: `${formId}-confirm-title`, tabIndex: -1, 'data-autofocus': 'true' }, translate(t, 'migrationConfirmTitle')),
            h('p', { className: 'at-hint' }, translate(t, 'migrationConfirmHint')),
            h('dl', { className: 'at-migration-summary', style: { marginTop: '12px' } },
              summaryRow(translate(t, 'migrationSourceDirectory'), project.directory || '—'),
              summaryRow(translate(t, 'migrationTargetDirectory'), inspection.canonicalPath),
              summaryRow(translate(t, 'migrationTaskCount'), inspection.taskCount),
            ),
          ),
          preflightBlockers.length ? h('div', { className: 'at-migration-blockers', role: 'alert' },
            h('p', null, translate(t, 'migrationBlockers')),
            preflightBlockers.map((message, index) => h('p', { key: `${index}:${message}` }, message)),
          ) : null,
          h('section', { className: 'at-migration-risk', 'aria-labelledby': `${formId}-risk-title` },
            h('h4', { className: 'at-migration-risk-title', id: `${formId}-risk-title` }, translate(t, 'migrationConfirmRiskTitle')),
            h('ul', { className: 'at-migration-risk-list' }, [
              'migrationConfirmNoFiles',
              'migrationConfirmProjects',
              'migrationConfirmTaskIds',
              'migrationConfirmTaskStates',
              'migrationConfirmContext',
            ].map(key => h('li', { key }, translate(t, key))))),
          h('label', { className: 'at-check-item at-migration-acknowledge' },
            h('input', {
              type: 'checkbox', checked: acknowledged, disabled: pending || !canContinue,
              onChange: event => {
                setAcknowledged(event.target.checked);
                setActionError('');
              },
            }),
            h('span', null, translate(t, 'migrationConfirmAcknowledge'))),
          h(FormError, { message: actionError }),
          h('div', { className: 'at-form-actions' },
            h(Button, { onClick: () => { resetInspection(); setPhase('select'); }, disabled: pending }, translate(t, 'migrationBackEdit')),
            h(Button, {
              variant: 'primary', onClick: startMigration, busy: submitting,
              disabled: pending || !canContinue || !acknowledged,
            }, submitting ? translate(t, 'migrationMigrating') : translate(t, 'migrationStart')),
          ),
        );
      } else {
        body = h('div', { className: 'at-migration-form', id: descriptionId },
          h('p', { className: 'at-hint' }, translate(t, 'migrationSubtitle')),
          h('div', { className: 'at-migration-source' },
            h('span', { className: 'at-meta-label' }, translate(t, 'migrationSourceDirectory')),
            h('p', { className: 'at-directory' }, project.directory || '—'),
          ),
          h(Field, { id: `${formId}-directory`, label: translate(t, 'migrationTargetDirectory'), error: inspectionError, full: true },
            h('input', {
              id: `${formId}-directory`, className: 'at-input', value: directoryInput, disabled: pending,
              placeholder: translate(t, 'importAbsolutePathPlaceholder'), spellCheck: false, 'data-autofocus': 'true',
              onChange: event => {
                setDirectoryInput(event.target.value);
                resetInspection();
              },
            }),
          ),
          h('div', { className: 'at-import-local-actions' },
            canPickDirectory ? h(Button, { icon: 'external', onClick: pickDirectory, busy: picking, disabled: pending },
              picking ? translate(t, 'importPickingDirectory') : translate(t, 'importPickDirectory')) : null,
            h(Button, {
              icon: 'search', onClick: () => inspectDirectory(directoryInput), busy: inspecting,
              disabled: pending || !directoryInput.trim(),
            }, inspecting ? translate(t, 'importInspectingDirectory') : translate(t, 'importInspectDirectory')),
          ),
          !canPickDirectory ? h('p', { className: 'at-hint' }, translate(t, 'importManualPathHint')) : null,
          inspection ? h('section', { 'aria-labelledby': `${formId}-preflight-title` },
            h('h3', { className: 'at-panel-title', id: `${formId}-preflight-title`, style: { marginTop: '18px' } }, translate(t, 'migrationPreflightTitle')),
            h('dl', { className: 'at-migration-summary' },
              summaryRow(translate(t, 'importCanonicalPath'), inspection.canonicalPath || '—'),
              summaryRow(translate(t, 'importWorkspaceId'), inspection.workspaceId || '—'),
              summaryRow(translate(t, 'migrationExistingProject'), targetDuplicate ? String(inspection.existingProjectId) : translate(t, 'migrationNo')),
              summaryRow(translate(t, 'migrationRunningState'), translate(t, inspection.running ? 'migrationRunning' : 'migrationNotRunning')),
              summaryRow(translate(t, 'migrationArchivedState'), translate(t, inspection.archived ? 'migrationYes' : 'migrationNo')),
              summaryRow(translate(t, 'migrationTaskCount'), inspection.taskCount),
            ),
            renderMessages(translate(t, 'migrationWarnings'), inspection.warnings, 'migrationNoWarnings'),
            preflightBlockers.length ? h('div', { className: 'at-migration-blockers', role: 'alert', style: { marginTop: '10px' } },
              h('p', null, translate(t, 'migrationBlockers')),
              preflightBlockers.map((message, index) => h('p', { key: `${index}:${message}` }, message)),
            ) : null,
          ) : null,
          h(FormError, { message: actionError }),
          h('div', { className: 'at-form-actions' },
            h(Button, { onClick: onClose, disabled: pending }, translate(t, 'cancel')),
            h(Button, { variant: 'primary', onClick: continueToConfirm, disabled: pending || !canContinue }, translate(t, 'migrationContinue')),
          ),
        );
      }

      return h(React.Fragment, null,
        h(Dialog, {
          title: translate(t, 'migrationTitle'), closeLabel: translate(t, 'close'), onClose, busy: pending,
          className: 'at-migration-dialog', backdropClassName: 'at-migration-dialog-backdrop', focusKey: phase, describedBy: descriptionId,
        }, body),
        confirmingRollback ? h(ConfirmDialog, {
          title: translate(t, 'migrationRollbackConfirmTitle'),
          message: translate(t, 'migrationRollbackConfirmMessage'),
          confirmLabel: translate(t, 'migrationRollbackConfirm'),
          cancelLabel: translate(t, 'cancel'),
          busy: rollingBack,
          onClose: () => { if (!rollingBack) setConfirmingRollback(false); },
          onConfirm: confirmRollback,
        }) : null,
      );
    }

    function AddMemberDialog({ t, project, experts = [], onClose, onSubmit, busy }) {
      const formId = React.useId();
      const [submitting, setSubmitting] = React.useState(false);
      const [error, setError] = React.useState('');
      const [fieldError, setFieldError] = React.useState('');
      const [source, setSource] = React.useState('manual');
      const [expertQuery, setExpertQuery] = React.useState('');
      const debouncedExpertQuery = useDebouncedValue(expertQuery, 180);
      const [expertDivision, setExpertDivision] = React.useState('all');
      const [expertSlug, setExpertSlug] = React.useState('');
      const expertSearchRef = React.useRef(null);
      const pending = busy || submitting;
      const expertList = expertsForMemberSource(experts, source);
      const filteredExperts = React.useMemo(() => filterExperts(expertList, {
        query: debouncedExpertQuery,
        division: expertDivision,
      }), [expertList, debouncedExpertQuery, expertDivision]);
      const selectedExpert = expertList.find(expert => expert.slug === expertSlug) || null;
      const expertOptions = selectedExpert && !filteredExperts.some(expert => expert.slug === selectedExpert.slug)
        ? [selectedExpert, ...filteredExperts]
        : filteredExperts;

      React.useEffect(() => {
        if ((source === 'expert' || source === 'custom') && expertSearchRef.current) expertSearchRef.current.focus();
      }, [source]);

      const submit = async event => {
        event.preventDefault();
        if (pending) return;
        let payload;
        if (source === 'expert' || source === 'custom') {
          if (!selectedExpert || selectedExpert.conflict || source === 'custom' && !selectedExpert.enabled) {
            setError('');
            setFieldError(translate(t, selectedExpert ? 'expertConflict' : 'error_required'));
            return;
          }
          payload = addMemberExpertPayload(project.id, source, selectedExpert);
          if (!payload) {
            setError('');
            setFieldError(translate(t, 'error_required'));
            return;
          }
        } else {
          const values = new FormData(event.currentTarget);
          const name = String(values.get('name') || '').trim();
          if (!name) {
            setError('');
            setFieldError(translate(t, 'error_required'));
            return;
          }
          const role = String(values.get('role') || '').trim();
          const skills = String(values.get('skills') || '').split(/[,，]/).map(value => value.trim()).filter(Boolean);
          const persona = String(values.get('persona') || '').trim();
          payload = { projectId: project.id, name, ...(persona ? { persona } : {}), ...(role ? { role } : {}), ...(skills.length ? { skills } : {}) };
        }
        setSubmitting(true);
        setError('');
        setFieldError('');
        try {
          const ok = await onSubmit(payload);
          if (ok) onClose();
        } catch (submitError) {
          setError(localizeError(submitError, t));
        } finally {
          setSubmitting(false);
        }
      };
      return h(Dialog, { title: translate(t, 'addMemberTitle'), closeLabel: translate(t, 'close'), onClose, busy: pending },
        h('form', { onSubmit: submit, noValidate: true },
          h('div', { className: 'at-form-grid' },
            h('fieldset', { className: 'at-field at-field-full', style: { border: 0, margin: 0, padding: 0 } },
              h('legend', { className: 'at-label' }, translate(t, 'memberSource')),
              h('div', { className: 'at-source-options' },
                h('label', { className: `at-source-option${source === 'manual' ? ' at-source-option-selected' : ''}` },
                  h('input', {
                    type: 'radio', name: `${formId}-source`, value: 'manual', checked: source === 'manual', disabled: pending,
                    onChange: () => { setSource('manual'); setError(''); setFieldError(''); },
                  }),
                  translate(t, 'memberSourceManual'),
                ),
                h('label', { className: `at-source-option${source === 'expert' ? ' at-source-option-selected' : ''}` },
                  h('input', {
                    type: 'radio', name: `${formId}-source`, value: 'expert', checked: source === 'expert', disabled: pending,
                    onChange: () => { setSource('expert'); setExpertSlug(''); setError(''); setFieldError(''); },
                  }),
                  translate(t, 'memberSourceExpert'),
                ),
                h('label', { className: `at-source-option${source === 'custom' ? ' at-source-option-selected' : ''}` },
                  h('input', {
                    type: 'radio', name: `${formId}-source`, value: 'custom', checked: source === 'custom', disabled: pending,
                    onChange: () => { setSource('custom'); setExpertSlug(''); setError(''); setFieldError(''); },
                  }),
                  translate(t, 'memberSourceCustomExpert'),
                ),
              ),
            ),
            source === 'manual' ? h(React.Fragment, null,
              h(Field, { id: 'at-member-name', label: translate(t, 'name'), error: fieldError, full: true },
                h('input', { id: 'at-member-name', name: 'name', className: 'at-input', required: true, disabled: pending, 'data-autofocus': 'true', placeholder: translate(t, 'memberNamePlaceholder'), onChange: () => setFieldError('') }),
              ),
              h(Field, { id: 'at-member-role', label: translate(t, 'role'), optional: translate(t, 'optional') },
                h('input', { id: 'at-member-role', name: 'role', className: 'at-input', disabled: pending, placeholder: translate(t, 'rolePlaceholder') }),
              ),
              h(Field, { id: 'at-member-skills', label: translate(t, 'skills'), hint: translate(t, 'skillsHint'), optional: translate(t, 'optional') },
                h('input', { id: 'at-member-skills', name: 'skills', className: 'at-input', disabled: pending, placeholder: translate(t, 'skillsPlaceholder') }),
              ),
              h(Field, { id: `${formId}-persona`, label: translate(t, 'customExpertPersona'), hint: translate(t, 'customExpertPersonaHint'), optional: translate(t, 'optional'), full: true },
                h('textarea', {
                  id: `${formId}-persona`, name: 'persona', className: 'at-textarea', disabled: pending,
                  placeholder: translate(t, 'customExpertPersonaHint'),
                }),
              ),
            ) : h(React.Fragment, null,
              h(Field, { id: `${formId}-expert-search`, label: translate(t, 'expertSearchLabel'), full: true },
                h('input', {
                  id: `${formId}-expert-search`,
                  ref: expertSearchRef,
                  type: 'search',
                  className: 'at-input',
                  value: expertQuery,
                  disabled: pending || !expertList.length,
                  placeholder: translate(t, 'expertPickerPlaceholder'),
                  onChange: event => setExpertQuery(event.target.value),
                }),
              ),
              h(Field, { id: `${formId}-expert-division`, label: translate(t, 'expertDivision'), full: true },
                h('select', {
                  id: `${formId}-expert-division`,
                  className: 'at-select',
                  value: expertDivision,
                  disabled: pending || !expertList.length,
                  onChange: event => setExpertDivision(event.target.value),
                },
                  h('option', { value: 'all' }, translate(t, 'allExpertDivisions')),
                  EXPERT_DIVISIONS.map(item => h('option', { key: item.value, value: item.value }, item.label)),
                ),
              ),
              h(Field, { id: `${formId}-expert-select`, label: translate(t, 'expertSelectLabel'), error: fieldError, full: true },
                h('select', {
                  id: `${formId}-expert-select`,
                  className: 'at-select',
                  value: expertSlug,
                  required: true,
                  disabled: pending || !expertOptions.length,
                  'aria-invalid': fieldError ? true : undefined,
                  onChange: event => { setExpertSlug(event.target.value); setFieldError(''); },
                },
                  h('option', { value: '' }, translate(t, 'selectExpert')),
                  expertOptions.map(expert => h('option', { key: expert.slug, value: expert.slug, disabled: expert.conflict || source === 'custom' && !expert.enabled },
                    `${expertEmoji(expert)} ${expertDisplayName(expert)} · ${expertDivisionLabel(expert.division, expert.divisionZh)}${expert.nameEn ? ` · ${expert.nameEn}` : ''}`)),
                ),
              ),
              !expertList.length ? h('p', { className: 'at-hint at-field-full' }, translate(t, source === 'custom' ? 'noCustomExpertsAvailable' : 'noExpertsAvailable'))
                : !expertOptions.length ? h('p', { className: 'at-hint at-field-full' }, translate(t, 'noExpertResultsBody')) : null,
              selectedExpert ? h('div', { className: 'at-member-expert-preview at-field-full' },
                h('span', { className: 'at-expert-avatar', 'aria-hidden': true }, expertEmoji(selectedExpert)),
                h('div', { style: { minWidth: 0 } },
                  h('div', { className: 'at-member-name' }, translate(t, 'selectedExpert')),
                  h('div', { className: 'at-expert-name' }, expertDisplayName(selectedExpert)),
                  selectedExpert.nameEn ? h('div', { className: 'at-expert-name-en' }, selectedExpert.nameEn) : null,
                  h('div', { className: 'at-expert-badges' },
                    h(Badge, { tone: 'brand' }, expertDivisionLabel(selectedExpert.division, selectedExpert.divisionZh)),
                    h(Badge, { tone: selectedExpert.enabled ? 'success' : '' }, translate(t, isLocalCustomExpert(selectedExpert)
                      ? selectedExpert.enabled ? 'expertStatusEnabled' : 'expertStatusDisabled'
                      : selectedExpert.enabled ? 'expertEnabled' : 'expertDisabled')),
                    selectedExpert.conflict ? h(Badge, { tone: 'error' }, translate(t, 'expertConflict')) : null,
                  ),
                  !selectedExpert.enabled ? h('p', { className: 'at-hint', style: { marginTop: '6px' } },
                    translate(t, isLocalCustomExpert(selectedExpert) ? 'customExpertDisabledHint' : 'expertDisabledHint')) : null,
                ),
              ) : null,
            ),
          ),
          h('div', { className: 'at-dialog-footer' },
            h(FormError, { message: error, docked: true }),
            h('div', { className: 'at-form-actions' },
              h(Button, { onClick: onClose, disabled: pending }, translate(t, 'cancel')),
              h(Button, { type: 'submit', variant: 'primary', busy: pending }, pending ? translate(t, 'adding') : translate(t, 'addMember')),
            ),
          ),
        ),
      );
    }

    function CreateTaskDialog({ t, project, tasks, onClose, onSubmit, busy }) {
      const [submitting, setSubmitting] = React.useState(false);
      const [error, setError] = React.useState('');
      const [fieldError, setFieldError] = React.useState('');
      const [dependsOn, setDependsOn] = React.useState([]);
      const [taskType, setTaskType] = React.useState('text');
      const pending = busy || submitting;
      const candidates = tasks.filter(task => task.id !== undefined && task.id !== null && task.status !== 'done');
      const toggleDependency = id => setDependsOn(current => current.includes(id)
        ? current.filter(value => value !== id)
        : [...current, id]);
      const submit = async event => {
        event.preventDefault();
        if (pending) return;
        const values = new FormData(event.currentTarget);
        const title = String(values.get('title') || '').trim();
        if (!title) {
          setError('');
          setFieldError(translate(t, 'error_required'));
          return;
        }
        const description = String(values.get('description') || '').trim();
        const acceptance = String(values.get('acceptance') || '').split(/\r?\n/).map(value => value.trim()).filter(Boolean);
        const writeScopes = String(values.get('writeScopes') || '').split(/\r?\n/).map(value => value.trim()).filter(Boolean);
        const assigneeMemberId = String(values.get('assigneeMemberId') || '').trim();
        setSubmitting(true);
        setError('');
        setFieldError('');
        try {
          const ok = await onSubmit({
            projectId: project.id,
            title,
            ...(description ? { description } : {}),
            taskType: normalizeTaskType(values.get('taskType')),
            priority: String(values.get('priority') || 'medium'),
            ...(assigneeMemberId ? { assigneeMemberId } : {}),
            ...(dependsOn.length ? { dependsOn } : {}),
            ...(acceptance.length ? { acceptance } : {}),
            ...(writeScopes.length ? { writeScopes } : {}),
          });
          if (ok) onClose();
        } catch (submitError) {
          setError(localizeError(submitError, t));
        } finally {
          setSubmitting(false);
        }
      };
      return h(Dialog, { title: translate(t, 'createTaskTitle'), closeLabel: translate(t, 'close'), onClose, busy: pending },
        h('form', { onSubmit: submit, noValidate: true },
          h(FormError, { message: error }),
          h('div', { className: 'at-form-grid' },
            h(Field, { id: 'at-task-title', label: translate(t, 'title'), error: fieldError, full: true },
              h('input', { id: 'at-task-title', name: 'title', className: 'at-input', required: true, disabled: pending, 'data-autofocus': 'true', placeholder: translate(t, 'taskTitlePlaceholder'), onChange: () => setFieldError('') }),
            ),
            h(Field, { id: 'at-task-description', label: translate(t, 'description'), optional: translate(t, 'optional'), full: true },
              h('textarea', { id: 'at-task-description', name: 'description', className: 'at-textarea', disabled: pending, placeholder: translate(t, 'taskDescriptionPlaceholder') }),
            ),
            h(Field, {
              id: 'at-task-type', label: translate(t, 'taskType'), full: true,
              hint: isMediaTaskType(taskType) ? translate(t, 'taskTypeMediaHint') : undefined,
            },
              h('select', {
                id: 'at-task-type', name: 'taskType', className: 'at-select', value: taskType, disabled: pending,
                onChange: event => setTaskType(normalizeTaskType(event.target.value)),
              },
                TASK_TYPES.map(type => h('option', { key: type, value: type }, taskTypeLabel(t, type))),
              ),
            ),
            h(Field, { id: 'at-task-priority', label: translate(t, 'priority') },
              h('select', { id: 'at-task-priority', name: 'priority', className: 'at-select', disabled: pending, defaultValue: 'medium' },
                PRIORITIES.map(priority => h('option', { key: priority, value: priority }, priorityLabel(t, priority))),
              ),
            ),
            h(Field, { id: 'at-task-assignee', label: translate(t, 'assignee'), optional: translate(t, 'optional') },
              h('select', { id: 'at-task-assignee', name: 'assigneeMemberId', className: 'at-select', disabled: pending, defaultValue: '' },
                h('option', { value: '' }, translate(t, 'assigneeLeadManaged')),
                (project.members || []).map(member => h('option', { key: member.id, value: member.id }, member.name)),
              ),
            ),
            h(Field, { id: 'at-task-acceptance', label: translate(t, 'acceptance'), hint: translate(t, 'acceptanceHint'), optional: translate(t, 'optional'), full: true },
              h('textarea', { id: 'at-task-acceptance', name: 'acceptance', className: 'at-textarea', disabled: pending, placeholder: translate(t, 'acceptancePlaceholder') }),
            ),
            h(Field, { id: 'at-task-write-scopes', label: translate(t, 'writeScopes'), hint: translate(t, 'writeScopesHint'), optional: translate(t, 'optional'), full: true },
              h('textarea', {
                id: 'at-task-write-scopes', name: 'writeScopes', className: 'at-textarea', disabled: pending,
                placeholder: translate(t, 'writeScopesPlaceholder'), spellCheck: false,
              }),
            ),
            h('fieldset', { className: 'at-field at-field-full', style: { border: 0, margin: 0, padding: 0 } },
              h('legend', { className: 'at-label' }, translate(t, 'dependencies')),
              h('p', { className: 'at-hint', style: { marginBottom: '8px' } }, translate(t, 'dependenciesHint')),
              candidates.length ? h('div', { className: 'at-checklist' }, candidates.map(task => h('label', { key: `${task.projectId}:${task.id}`, className: 'at-check-item' },
                h('input', {
                  type: 'checkbox', checked: dependsOn.includes(task.id), disabled: pending,
                  onChange: () => toggleDependency(task.id),
                }),
                h('span', null, task.title, ' ', h(Badge, { tone: statusTone(task.status) }, statusLabel(t, task.status))),
              ))) : h('p', { className: 'at-hint' }, translate(t, 'noTasks')),
            ),
          ),
          h('div', { className: 'at-form-actions' },
            h(Button, { onClick: onClose, disabled: pending }, translate(t, 'cancel')),
            h(Button, { type: 'submit', variant: 'primary', busy: pending }, pending ? translate(t, 'creating') : translate(t, 'create')),
          ),
        ),
      );
    }

    function Progress({ value, label }) {
      const percent = Math.max(0, Math.min(100, Math.round(value || 0)));
      return h('div', null,
        h('div', { className: 'at-progress-label' }, h('span', null, label), h('span', null, `${percent}%`)),
        h('div', { className: 'at-progress', role: 'progressbar', 'aria-label': label, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': percent },
          h('div', { className: 'at-progress-bar', style: { width: `${percent}%` } }),
        ),
      );
    }

    function StatCard({ label, value }) {
      return h('div', { className: 'at-stat' },
        h('p', { className: 'at-stat-label' }, label),
        h('p', { className: 'at-stat-value' }, value),
      );
    }

    function UsageFilters({ range, basis, onRangeChange, onBasisChange, t }) {
      const idPrefix = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
      return h('div', { className: 'at-usage-filters' },
        h('label', { className: 'at-usage-filter', htmlFor: `${idPrefix}-range` },
          translate(t, 'usageRangeLabel'),
          h('select', {
            id: `${idPrefix}-range`,
            className: 'at-select',
            value: range,
            onChange: event => onRangeChange(event.target.value),
          }, USAGE_RANGES.map(item => h('option', { key: item.id, value: item.id }, translate(t, item.labelKey)))),
        ),
        h('label', { className: 'at-usage-filter', htmlFor: `${idPrefix}-basis` },
          translate(t, 'usageBasisLabel'),
          h('select', {
            id: `${idPrefix}-basis`,
            className: 'at-select',
            value: basis,
            onChange: event => onBasisChange(event.target.value),
          }, USAGE_BASES.map(item => h('option', { key: item.id, value: item.id }, translate(t, item.labelKey)))),
        ),
      );
    }

    function UsageMeta({ data, range, basis, t, locale }) {
      const rangeItem = USAGE_RANGES.find(item => item.id === range) || USAGE_RANGES[3];
      const basisItem = USAGE_BASES.find(item => item.id === basis) || USAGE_BASES[2];
      return h('div', { className: 'at-usage-meta' },
        h('span', null, `${translate(t, 'usageRangeLabel')}: ${translate(t, rangeItem.labelKey)} · ${translate(t, basisItem.labelKey)}`),
        data && data.generatedAt ? h('span', null, translate(t, 'usageGeneratedAt', { time: formatTime(data.generatedAt, locale, t) })) : null,
      );
    }

    function UsageNotice({ data, basis, t }) {
      if (!data || usageAvailability(data) === 'unavailable') return null;
      const coverage = usageCoverage(data);
      const unassigned = usageUnassigned(data);
      const notices = [];
      if (usageAvailability(data) === 'partial') {
        const details = [];
        if (coverage.percent !== null) details.push(translate(t, 'usageCoverage', { percent: formatUsagePercent(coverage.percent) }));
        if (coverage.total > 0) details.push(translate(t, 'usageCoverageDetail', { covered: formatUsageNumber(coverage.mapped), total: formatUsageNumber(coverage.total) }));
        const issues = [];
        if (coverage.unmapped > 0) issues.push(translate(t, 'usageUnmappedSessions', { count: formatUsageNumber(coverage.unmapped) }));
        if (coverage.missingLogs > 0) issues.push(translate(t, 'usageMissingLogs', { count: formatUsageNumber(coverage.missingLogs) }));
        if (coverage.unpricedCalls > 0) issues.push(translate(t, 'usageUnpricedCalls', { count: formatUsageNumber(coverage.unpricedCalls) }));
        if (coverage.missingCny > 0) issues.push(translate(t, 'usageMissingCny', { count: formatUsageNumber(coverage.missingCny) }));
        if (coverage.ambiguous > 0) issues.push(translate(t, 'usageAmbiguousSessions', { count: formatUsageNumber(coverage.ambiguous) }));
        if (issues.length) details.push(issues.join(' · '));
        if (unassigned.sessionCount > 0 || unassigned.totals.calls > 0 || unassigned.totals.totalTokens > 0) {
          details.push(translate(t, 'usageUnassigned', {
            tokens: formatUsageNumber(unassigned.totals.totalTokens),
            cost: formatUsageCost(usageCost(unassigned.totals, basis)),
            calls: formatUsageNumber(unassigned.totals.calls),
          }));
        }
        notices.push(h('div', { className: 'at-usage-notice', role: 'status', key: 'partial' },
          h('strong', null, translate(t, 'usagePartialTitle')),
          h('p', null, translate(t, 'usagePartial')),
          details.length ? h('p', null, details.join('；')) : null,
        ));
      }
      if (usageCostUnknown(data, basis)) {
        notices.push(h('div', { className: 'at-usage-notice', role: 'status', key: 'unknown-cost' },
          h('strong', null, translate(t, 'usageCostUnknown')),
          h('p', null, translate(t, 'usageCostUnknownHint')),
        ));
      }
      return notices.length ? h(React.Fragment, null, notices) : null;
    }

    function UsageState({ kind, message, onRetry, t }) {
      if (kind === 'loading') {
        return h('div', { className: 'at-usage-state', role: 'status', 'aria-live': 'polite' },
          h('span', { className: 'at-spinner', 'aria-hidden': true }),
          h('p', { className: 'at-usage-state-body' }, translate(t, 'usageLoading')),
        );
      }
      if (kind === 'error') {
        return h('div', { className: 'at-usage-state at-usage-state-error', role: 'alert' },
          h('p', { className: 'at-usage-state-title' }, translate(t, 'usageLoadFailed')),
          message ? h('p', { className: 'at-usage-state-body' }, message) : null,
          h(Button, { onClick: onRetry }, translate(t, 'retry')),
        );
      }
      if (kind === 'unavailable') {
        return h('div', { className: 'at-usage-state at-usage-state-warn', role: 'status' },
          h('p', { className: 'at-usage-state-title' }, translate(t, 'usageUnavailableTitle')),
          h('p', { className: 'at-usage-state-body' }, translate(t, 'usageUnavailable')),
          h(Button, { onClick: onRetry }, translate(t, 'retry')),
        );
      }
      return h('div', { className: 'at-usage-state', role: 'status' },
        h('p', { className: 'at-usage-state-title' }, translate(t, 'usageEmptyTitle')),
        h('p', { className: 'at-usage-state-body' }, translate(t, 'usageEmptyBody')),
      );
    }

    function UsageKpiCards({ totals, basis, t }) {
      const cards = [
        [translate(t, 'usageTotalTokens'), formatUsageNumber(totals.totalTokens)],
        [translate(t, 'usageCost'), formatUsageCost(usageCost(totals, basis))],
        [translate(t, 'usageRequests'), formatUsageNumber(totals.calls)],
        [translate(t, 'usageCacheHitRate'), formatUsagePercent(usageCacheHitRate(totals))],
      ];
      return h('div', { className: 'at-usage-kpis' }, cards.map(([label, value]) => h(StatCard, { key: label, label, value })));
    }

    function UsageProjectRanking({ projects, basis, t, onOpenProject }) {
      const rows = (Array.isArray(projects) ? projects : []).map((item, index) => {
        const row = usageRecord(item);
        return {
          id: String(row.projectId || row.id || `project-${index + 1}`),
          name: row.name || row.projectName || String(row.projectId || row.id || index + 1),
          totals: usageTotals(row),
          modelCount: Array.isArray(row.models) ? row.models.length : usageNumber(row.modelCount),
        };
      }).sort((left, right) => right.totals.totalTokens - left.totals.totalTokens);
      if (!rows.length) return h(UsageState, { kind: 'empty', t });
      const maxTokens = Math.max(...rows.map(row => row.totals.totalTokens), 1);
      return h('section', { className: 'at-usage-panel', 'aria-labelledby': 'at-usage-project-ranking-title' },
        h('div', { className: 'at-usage-head' },
          h('div', { className: 'at-usage-heading' },
            h('h3', { className: 'at-usage-title', id: 'at-usage-project-ranking-title' }, translate(t, 'usageProjectRanking')),
            h('p', { className: 'at-usage-hint' }, translate(t, 'usageProjectRankingHint')),
          ),
        ),
        h('div', { className: 'at-usage-table-wrap', tabIndex: 0, role: 'region', 'aria-label': translate(t, 'usageProjectRanking') },
          h('table', { className: 'at-usage-table' },
            h('thead', null, h('tr', null,
              h('th', { scope: 'col' }, translate(t, 'usageRank')),
              h('th', { scope: 'col' }, translate(t, 'usageProject')),
              h('th', { scope: 'col', className: 'at-usage-number' }, translate(t, 'usageTotalTokens')),
              h('th', { scope: 'col', className: 'at-usage-number' }, translate(t, 'usageCost')),
              h('th', { scope: 'col', className: 'at-usage-number' }, translate(t, 'usageModelCount')),
            )),
            h('tbody', null, rows.map((row, index) => h('tr', { key: row.id },
              h('td', null, index + 1),
              h('td', null, h('div', { className: 'at-usage-ranking-name' },
                typeof onOpenProject === 'function'
                  ? h('button', { type: 'button', className: 'at-link-button', onClick: () => onOpenProject(row.id) }, row.name)
                  : h('span', null, row.name),
                h('span', { className: 'at-usage-ranking-bar', 'aria-hidden': true },
                  h('span', { style: { width: `${Math.max(0, (row.totals.totalTokens / maxTokens) * 100)}%` } }),
                ),
              )),
              h('td', { className: 'at-usage-number' }, formatUsageNumber(row.totals.totalTokens)),
              h('td', { className: 'at-usage-number' }, formatUsageCost(usageCost(row.totals, basis))),
              h('td', { className: 'at-usage-number' }, formatUsageNumber(row.modelCount)),
            ))),
          ),
        ),
      );
    }

    function UsageTrendChart({ trend, basis, t, locale }) {
      const descriptionId = React.useId();
      const rows = usageTrendRows(trend);
      if (!rows.length) return h('p', { className: 'at-hint' }, translate(t, 'usageTrendEmpty'));
      const maxTokens = Math.max(...rows.map(row => row.totals.totalTokens), 1);
      const costValues = rows.map(row => usageCost(row.totals, basis));
      const knownCosts = costValues.filter(value => value !== null);
      const maxCost = Math.max(...knownCosts.map(value => usageNumber(value)), 0);
      const points = rows.map((row, index) => {
        const cost = costValues[index];
        if (cost === null) return null;
        const x = rows.length === 1 ? 50 : (index / (rows.length - 1)) * 100;
        const y = maxCost > 0 ? 96 - (usageNumber(cost) / maxCost) * 88 : 96;
        return { x, y };
      }).filter(Boolean);
      return h('div', { className: 'at-usage-trend-chart' },
        h('p', { className: 'at-usage-hint', id: descriptionId }, translate(t, 'usageTrendHint')),
        h('div', {
          className: 'at-usage-trend-plot',
          role: 'img',
          'aria-label': translate(t, 'usageTrendTitle'),
          'aria-describedby': descriptionId,
        },
          rows.map((row, index) => h('div', { className: 'at-usage-trend-column', key: row.id, title: `${row.label}: ${formatUsageNumber(row.totals.totalTokens)} Token · ${formatUsageCost(costValues[index])}` },
            h('span', {
              className: 'at-usage-trend-bar',
              style: { height: `${Math.max(0, (row.totals.totalTokens / maxTokens) * 100)}%` },
            }),
          )),
          points.length ? h('svg', {
            className: 'at-usage-trend-line',
            viewBox: '0 0 100 100',
            preserveAspectRatio: 'none',
            'aria-hidden': true,
          },
            h('polyline', { points: points.map(point => `${point.x},${point.y}`).join(' ') }),
            points.map((point, index) => h('circle', { key: index, cx: point.x, cy: point.y, r: 1.4 })),
          ) : null,
        ),
        h('div', { className: 'at-usage-trend-labels', 'aria-hidden': true }, rows.map(row => h('span', { key: row.id, title: row.label }, row.label))),
        h('div', { className: 'at-usage-legend' },
          h('span', { className: 'at-usage-legend-item at-usage-color-0' }, h('span', { className: 'at-usage-legend-dot', 'aria-hidden': true }), translate(t, 'usageTrendTokens')),
          h('span', { className: 'at-usage-legend-item at-usage-color-2' }, h('span', { className: 'at-usage-legend-dot', 'aria-hidden': true }), translate(t, 'usageTrendCost')),
        ),
        h('ul', { className: 'at-usage-sr-only' }, rows.map((row, index) => h('li', { key: row.id },
          `${row.label}: ${formatUsageNumber(row.totals.totalTokens)} Token, ${formatUsageCost(costValues[index])}`,
        ))),
      );
    }

    function UsageModelShare({ models, t }) {
      const rows = usageModelRows(models).sort((left, right) => right.totals.totalTokens - left.totals.totalTokens);
      if (!rows.length) return h('p', { className: 'at-hint' }, translate(t, 'usageModelsEmpty'));
      const total = rows.reduce((sum, row) => sum + row.totals.totalTokens, 0);
      return h('div', null,
        h('p', { className: 'at-usage-hint' }, translate(t, 'usageModelsHint')),
        h('div', { className: 'at-usage-model-bar', role: 'img', 'aria-label': translate(t, 'usageModelsTitle') },
          rows.map((row, index) => h('span', {
            key: row.id,
            className: `at-usage-model-segment at-usage-color-${index % 6}`,
            style: { width: `${total > 0 ? (row.totals.totalTokens / total) * 100 : 0}%` },
            title: `${row.name}: ${formatUsageNumber(row.totals.totalTokens)} Token`,
          })),
        ),
        h('div', { className: 'at-usage-legend' }, rows.map((row, index) => h('span', { className: `at-usage-legend-item at-usage-color-${index % 6}`, key: row.id },
          h('span', { className: 'at-usage-legend-dot', 'aria-hidden': true }),
          `${row.name} · ${formatUsageNumber(row.totals.totalTokens)} Token · ${formatUsagePercent(total > 0 ? (row.totals.totalTokens / total) * 100 : 0)}`,
        ))),
      );
    }

    function UsageMemberDetails({ projectId, memberId, params, fallbackModels, fallbackTasks, basis, t, locale }) {
      const resource = useUsageResource({
        path: '/usage/member',
        params: { projectId, memberId, ...params },
        t,
      });
      if (resource.loading) return h(UsageState, { kind: 'loading', t });
      if (resource.error) return h(UsageState, { kind: 'error', message: resource.error, onRetry: resource.retry, t });
      const data = resource.data || {};
      const models = usageModelRows(data.models);
      const tasks = usageTaskRows(data.tasks);
      const modelRows = models.length ? models : usageModelRows(fallbackModels);
      const taskRows = tasks.length ? tasks : usageTaskRows(fallbackTasks);
      if (!modelRows.length && !taskRows.length) return h('p', { className: 'at-hint' }, translate(t, 'usageMemberDetailsEmpty'));
      return h('div', { className: 'at-usage-member-details' },
        h('section', null,
          h('h4', { className: 'at-usage-subtitle' }, translate(t, 'usageModel')),
          modelRows.length ? h('ul', { className: 'at-usage-inline-list' }, modelRows.map(model => h('li', { className: 'at-usage-inline-item', key: model.id },
            h('span', null, model.name),
            h('span', null, `${formatUsageNumber(model.totals.totalTokens)} Token · ${formatUsageCost(usageCost(model.totals, basis))}`),
          ))) : h('p', { className: 'at-hint' }, translate(t, 'usageModelsEmpty')),
        ),
        h('section', null,
          h('h4', { className: 'at-usage-subtitle' }, translate(t, 'usageTasksTitle')),
          taskRows.length ? h('ul', { className: 'at-usage-inline-list' }, taskRows.map(task => h('li', { className: 'at-usage-inline-item', key: task.id },
            h('span', null, task.title, ' · ', statusLabel(t, task.status)),
            h('span', null, `${formatUsageNumber(task.totals.totalTokens)} Token · ${formatUsageCost(usageCost(task.totals, basis))} · ${formatTime(task.lastActivityAt, locale, t)}`),
          ))) : h('p', { className: 'at-hint' }, translate(t, 'usageTasksEmpty')),
        ),
      );
    }

    function UsageMembersTable({ members, projectId, params, basis, t, locale }) {
      const [filter, setFilter] = React.useState('');
      const [expanded, setExpanded] = React.useState(() => new Set());
      const rows = usageMemberRows(members).sort((left, right) => right.totals.totalTokens - left.totals.totalTokens);
      const query = filter.trim().toLocaleLowerCase();
      const visible = rows.filter(row => !query || `${row.name} ${row.role}`.toLocaleLowerCase().includes(query));
      const toggle = id => setExpanded(current => {
        const next = new Set(current);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
      return h('section', { className: 'at-usage-panel', 'aria-labelledby': 'at-usage-members-title' },
        h('div', { className: 'at-usage-head' },
          h('div', { className: 'at-usage-heading' },
            h('h3', { className: 'at-usage-title', id: 'at-usage-members-title' }, translate(t, 'usageMembersTitle')),
            h('p', { className: 'at-usage-hint' }, translate(t, 'usageMembersHint')),
          ),
        ),
        h('div', { className: 'at-usage-filter-row' },
          h('label', { className: 'at-usage-search' },
            translate(t, 'usageMemberFilter'),
            h('input', {
              className: 'at-input',
              type: 'search',
              value: filter,
              placeholder: translate(t, 'usageMemberFilterPlaceholder'),
              onChange: event => setFilter(event.target.value),
            }),
          ),
          h('span', { className: 'at-hint' }, `${visible.length} / ${rows.length}`),
        ),
        !rows.length ? h('p', { className: 'at-hint' }, translate(t, 'usageMembersEmpty'))
          : !visible.length ? h('p', { className: 'at-hint' }, translate(t, 'usageEmptyBody'))
            : h('div', { className: 'at-usage-table-wrap', tabIndex: 0, role: 'region', 'aria-label': translate(t, 'usageMembersTitle') },
              h('table', { className: 'at-usage-table' },
                h('thead', null, h('tr', null,
                  h('th', { scope: 'col' }, translate(t, 'usageMember')),
                  h('th', { scope: 'col' }, translate(t, 'usageRole')),
                  h('th', { scope: 'col' }, translate(t, 'usageModel')),
                  h('th', { scope: 'col', className: 'at-usage-number' }, translate(t, 'usageInput')),
                  h('th', { scope: 'col', className: 'at-usage-number' }, translate(t, 'usageOutput')),
                  h('th', { scope: 'col', className: 'at-usage-number' }, translate(t, 'usageCacheRead')),
                  h('th', { scope: 'col', className: 'at-usage-number' }, translate(t, 'usageCacheWrite')),
                  h('th', { scope: 'col', className: 'at-usage-number' }, translate(t, 'usageTotalTokens')),
                  h('th', { scope: 'col', className: 'at-usage-number' }, translate(t, 'usageCost')),
                  h('th', { scope: 'col', className: 'at-usage-number' }, translate(t, 'usageRelatedTasks')),
                  h('th', { scope: 'col' }, translate(t, 'usageLastActivity')),
                  h('th', { scope: 'col', className: 'at-usage-actions' }, translate(t, 'usageDetails')),
                )),
                h('tbody', null, visible.map(row => {
                  const isExpanded = expanded.has(row.id);
                  const detailId = `at-usage-member-${row.id.replace(/[^a-zA-Z0-9_-]/g, '-')}-details`;
                  const modelSummary = usageModelSummary(row.models, t);
                  return h(React.Fragment, { key: row.id },
                    h('tr', null,
                      h('td', null, h('div', { className: 'at-usage-member-name' }, row.name)),
                      h('td', null, row.role || '—'),
                      h('td', { title: modelSummary.title }, modelSummary.label),
                      h('td', { className: 'at-usage-number' }, formatUsageNumber(row.totals.input)),
                      h('td', { className: 'at-usage-number' }, formatUsageNumber(row.totals.output)),
                      h('td', { className: 'at-usage-number' }, formatUsageNumber(row.totals.cacheRead)),
                      h('td', { className: 'at-usage-number' }, formatUsageNumber(row.totals.cacheWrite)),
                      h('td', { className: 'at-usage-number' }, formatUsageNumber(row.totals.totalTokens)),
                      h('td', { className: 'at-usage-number' }, formatUsageCost(usageCost(row.totals, basis))),
                      h('td', { className: 'at-usage-number' }, formatUsageNumber(row.taskCount)),
                      h('td', null, formatTime(row.lastActivityAt, locale, t)),
                      h('td', { className: 'at-usage-actions' }, h('button', {
                        type: 'button',
                        className: 'at-usage-member-toggle',
                        'aria-expanded': isExpanded,
                        'aria-controls': detailId,
                        'aria-label': translate(t, isExpanded ? 'usageCollapseMember' : 'usageExpandMember', { name: row.name }),
                        onClick: () => toggle(row.id),
                      }, isExpanded ? '−' : '+')),
                    ),
                    isExpanded ? h('tr', { key: `${row.id}-details` },
                      h('td', { className: 'at-usage-member-detail-cell', colSpan: 12, id: detailId },
                        h(UsageMemberDetails, {
                          projectId,
                          memberId: row.id,
                          params,
                          fallbackModels: row.models,
                          fallbackTasks: row.tasks,
                          basis,
                          t,
                          locale,
                        }),
                      ),
                    ) : null,
                  );
                })),
              ),
            ),
      );
    }

    function UsageTasksTable({ tasks, projectId, basis, t, locale, onOpenTask }) {
      const rows = usageTaskRows(tasks).sort((left, right) => right.totals.totalTokens - left.totals.totalTokens);
      if (!rows.length) return h('section', { className: 'at-usage-panel' },
        h('h3', { className: 'at-usage-title' }, translate(t, 'usageTasksTitle')),
        h('p', { className: 'at-hint' }, translate(t, 'usageTasksEmpty')),
      );
      return h('section', { className: 'at-usage-panel', 'aria-labelledby': 'at-usage-tasks-title' },
        h('div', { className: 'at-usage-head' },
          h('div', { className: 'at-usage-heading' },
            h('h3', { className: 'at-usage-title', id: 'at-usage-tasks-title' }, translate(t, 'usageTasksTitle')),
            h('p', { className: 'at-usage-hint' }, translate(t, 'usageTasksHint')),
          ),
        ),
        h('div', { className: 'at-usage-table-wrap', tabIndex: 0, role: 'region', 'aria-label': translate(t, 'usageTasksTitle') },
          h('table', { className: 'at-usage-table' },
            h('thead', null, h('tr', null,
              h('th', { scope: 'col' }, translate(t, 'usageTask')),
              h('th', { scope: 'col' }, translate(t, 'usageStatus')),
              h('th', { scope: 'col' }, translate(t, 'usageOwner')),
              h('th', { scope: 'col', className: 'at-usage-number' }, translate(t, 'usageTotalTokens')),
              h('th', { scope: 'col', className: 'at-usage-number' }, translate(t, 'usageCost')),
              h('th', { scope: 'col' }, translate(t, 'usageModel')),
              h('th', { scope: 'col', className: 'at-usage-number' }, translate(t, 'usageSessionCount')),
              h('th', { scope: 'col' }, translate(t, 'usageLastActivity')),
            )),
            h('tbody', null, rows.map(task => {
              const modelSummary = usageModelSummary(task.models, t);
              return h('tr', { key: task.id },
                h('td', null, typeof onOpenTask === 'function'
                  ? h('button', { type: 'button', className: 'at-link-button', onClick: () => onOpenTask(projectId, task.id) }, task.title)
                  : task.title),
                h('td', null, h(Badge, { tone: statusTone(task.status) }, statusLabel(t, task.status))),
                h('td', null, task.owner || translate(t, 'unassigned')),
                h('td', { className: 'at-usage-number' }, formatUsageNumber(task.totals.totalTokens)),
                h('td', { className: 'at-usage-number' }, formatUsageCost(usageCost(task.totals, basis))),
                h('td', { title: modelSummary.title }, modelSummary.label),
                h('td', { className: 'at-usage-number' }, formatUsageNumber(task.sessionCount)),
                h('td', null, formatTime(task.lastActivityAt, locale, t)),
              );
            })),
          ),
        ),
      );
    }

    function UsageSessionsTable({ sessions, basis, t, locale }) {
      const rows = usageSessionRows(sessions);
      if (!rows.length) return h('section', { className: 'at-usage-panel' },
        h('h3', { className: 'at-usage-title' }, translate(t, 'usageSessionsTitle')),
        h('p', { className: 'at-hint' }, translate(t, 'usageSessionsEmpty')),
      );
      return h('section', { className: 'at-usage-panel', 'aria-labelledby': 'at-usage-sessions-title' },
        h('div', { className: 'at-usage-head' },
          h('div', { className: 'at-usage-heading' },
            h('h3', { className: 'at-usage-title', id: 'at-usage-sessions-title' }, translate(t, 'usageSessionsTitle')),
            h('p', { className: 'at-usage-hint' }, translate(t, 'usageSessionsHint')),
          ),
        ),
        h('div', { className: 'at-usage-table-wrap', tabIndex: 0, role: 'region', 'aria-label': translate(t, 'usageSessionsTitle') },
          h('table', { className: 'at-usage-table' },
            h('thead', null, h('tr', null,
              h('th', { scope: 'col' }, translate(t, 'usageSession')),
              h('th', { scope: 'col' }, translate(t, 'usageMember')),
              h('th', { scope: 'col' }, translate(t, 'usageTask')),
              h('th', { scope: 'col' }, translate(t, 'usageActivityType')),
              h('th', { scope: 'col' }, translate(t, 'usageModel')),
              h('th', { scope: 'col', className: 'at-usage-number' }, translate(t, 'usageTotalTokens')),
              h('th', { scope: 'col', className: 'at-usage-number' }, translate(t, 'usageCost')),
            )),
            h('tbody', null, rows.map(session => {
              const modelSummary = usageModelSummary(session.models, t);
              return h('tr', { key: session.id },
                h('td', null, h('span', { title: session.id }, session.title)),
                h('td', null, session.memberName || session.memberId || '—'),
                h('td', null, session.taskTitle || session.taskId || '—'),
                h('td', null, session.activityKind || '—'),
                h('td', { title: modelSummary.title }, modelSummary.label),
                h('td', { className: 'at-usage-number' }, formatUsageNumber(session.totals.totalTokens)),
                h('td', { className: 'at-usage-number' }, formatUsageCost(usageCost(session.totals, basis))),
              );
            })),
          ),
        ),
      );
    }

    function UsageActivitiesList({ data, t, locale }) {
      const rows = usageActivityRows(data);
      if (!rows.length) return h('section', { className: 'at-usage-panel' },
        h('h3', { className: 'at-usage-title' }, translate(t, 'usageActivitiesTitle')),
        h('p', { className: 'at-hint' }, translate(t, 'usageActivitiesEmpty')),
      );
      return h('section', { className: 'at-usage-panel', 'aria-labelledby': 'at-usage-activities-title' },
        h('h3', { className: 'at-usage-title', id: 'at-usage-activities-title' }, translate(t, 'usageActivitiesTitle')),
        h('ol', { className: 'at-usage-activity-list' }, rows.map(row => h('li', { className: 'at-usage-activity', key: row.id },
          h('span', { className: 'at-usage-activity-time' }, formatTime(row.at, locale, t)),
          h('div', null,
            h('div', { className: 'at-usage-activity-head' },
              row.type ? h('span', null, row.type) : null,
              row.actor ? h('span', null, row.actor) : null,
              row.sessionId ? h('span', { className: 'at-hint' }, row.sessionId) : null,
            ),
            h('div', { className: 'at-usage-activity-detail' }, row.description || translate(t, 'usageNoDescription')),
          ),
        ))),
      );
    }

    function UsageOverviewSection({ t, locale, onOpenProject }) {
      const [range, setRange] = React.useState('all');
      const [basis, setBasis] = React.useState('total');
      const titleId = React.useId();
      const params = usageRangeParams(range, basis);
      const resource = useUsageResource({ path: '/usage/summary', params, t });
      const data = resource.data;
      const totals = usageTotals(data && data.totals);
      return h('section', { className: 'at-usage', 'aria-labelledby': titleId, 'aria-busy': resource.loading ? true : undefined },
        h('div', { className: 'at-usage-head' },
          h('div', { className: 'at-usage-heading' },
            h('h2', { className: 'at-usage-title', id: titleId }, translate(t, 'usageSectionTitle')),
            h('p', { className: 'at-usage-hint' }, translate(t, 'usageSectionHint')),
          ),
          h(UsageFilters, { range, basis, onRangeChange: setRange, onBasisChange: setBasis, t }),
        ),
        resource.loading ? h(UsageState, { kind: 'loading', t })
          : resource.error ? h(UsageState, { kind: 'error', message: resource.error, onRetry: resource.retry, t })
            : !data ? h(UsageState, { kind: 'error', onRetry: resource.retry, t })
              : usageAvailability(data) === 'unavailable' ? h(UsageState, { kind: 'unavailable', onRetry: resource.retry, t })
                : h(React.Fragment, null,
                  h(UsageMeta, { data, range, basis, t, locale }),
                  h(UsageNotice, { data, basis, t }),
                  usageHasData(data) ? h(React.Fragment, null,
                    h(UsageKpiCards, { totals, basis, t }),
                    h(UsageProjectRanking, { projects: data.projects, basis, t, onOpenProject }),
                  ) : h(UsageState, { kind: 'empty', t }),
                ),
      );
    }

    function ProjectUsagePanel({ projectId, active, t, locale, onOpenTask }) {
      const [range, setRange] = React.useState('all');
      const [basis, setBasis] = React.useState('total');
      const titleId = React.useId();
      const params = usageRangeParams(range, basis);
      const resource = useUsageResource({ path: '/usage/project', params: { projectId, ...params }, active, t });
      if (!active) return null;
      const data = resource.data;
      const totals = usageTotals(data && data.totals);
      return h('section', { className: 'at-usage', 'aria-labelledby': titleId, 'aria-busy': resource.loading ? true : undefined },
        h('div', { className: 'at-usage-head' },
          h('div', { className: 'at-usage-heading' },
            h('h2', { className: 'at-usage-title', id: titleId }, translate(t, 'usageSectionTitle')),
            h('p', { className: 'at-usage-hint' }, translate(t, 'usageSectionHint')),
          ),
          h(UsageFilters, { range, basis, onRangeChange: setRange, onBasisChange: setBasis, t }),
        ),
        resource.loading ? h(UsageState, { kind: 'loading', t })
          : resource.error ? h(UsageState, { kind: 'error', message: resource.error, onRetry: resource.retry, t })
            : !data ? h(UsageState, { kind: 'error', onRetry: resource.retry, t })
              : usageAvailability(data) === 'unavailable' ? h(UsageState, { kind: 'unavailable', onRetry: resource.retry, t })
                : h(React.Fragment, null,
                  h(UsageMeta, { data, range, basis, t, locale }),
                  h(UsageNotice, { data, basis, t }),
                  usageHasData(data) ? h(React.Fragment, null,
                    h(UsageKpiCards, { totals, basis, t }),
                    h('section', { className: 'at-usage-panel' },
                      h('h3', { className: 'at-usage-title' }, translate(t, 'usageTrendTitle')),
                      h(UsageTrendChart, { trend: data.trend, basis, t, locale }),
                    ),
                    h('section', { className: 'at-usage-panel' },
                      h('h3', { className: 'at-usage-title' }, translate(t, 'usageModelsTitle')),
                      h(UsageModelShare, { models: data.models, t }),
                    ),
                    h(UsageMembersTable, { members: data.members, projectId, params, basis, t, locale }),
                    h(UsageTasksTable, { tasks: data.tasks, projectId, basis, t, locale, onOpenTask }),
                    h(UsageSessionsTable, { sessions: data.sessions, basis, t, locale }),
                    h(UsageActivitiesList, { data, t, locale }),
                  ) : h(UsageState, { kind: 'empty', t }),
                ),
      );
    }

    function Overview({ data, t, locale, onCreateProject, onImportProjects, onOpenProject, onStartLead, onDeleteProject, busy }) {
      const stats = data.overview || {};
      const projects = data.projects;
      const cards = [
        [translate(t, 'statsProjects'), stats.projects ?? projects.length],
        [translate(t, 'statsTotal'), stats.totalTasks ?? data.tasks.length],
        [translate(t, 'statsActive'), stats.activeTasks ?? 0],
        [translate(t, 'statsReview'), stats.reviewTasks ?? 0],
        [translate(t, 'statsBlocked'), stats.blockedTasks ?? 0],
        [translate(t, 'statsDone'), stats.doneTasks ?? 0],
        [translate(t, 'statsCompletion'), `${completionPercent(stats.completionRate, 0)}%`],
      ];
      return h(React.Fragment, null,
        h('div', { className: 'at-stats' }, cards.map(([label, value]) => h(StatCard, { key: label, label, value }))),
        h(UsageOverviewSection, { t, locale, onOpenProject }),
        h('div', { className: 'at-section-head' },
          h('h2', { className: 'at-section-title' }, translate(t, 'projects')),
          h(Button, { icon: 'plus', variant: 'primary', onClick: onCreateProject, busy }, translate(t, 'createProjectTitle')),
        ),
        projects.length ? h('div', { className: 'at-projects' }, projects.map(project => {
          const projectTasks = tasksForProject(data, project);
          const counts = taskStats(projectTasks);
          const percent = completionPercent(project.completionRate, counts.total ? (counts.done / counts.total) * 100 : 0);
          const members = Array.isArray(project.members) ? project.members : [];
          const lead = project.lead || null;
          const readOnly = isProjectReadOnly(project);
          const deleteEligibility = projectDeleteEligibility(project, projectTasks);
          const deleteHintId = `at-project-delete-${String(project.id).replace(/[^a-zA-Z0-9_-]/g, '-')}-hint`;
          return h('article', { className: 'at-project-card', key: project.id },
            h('div', { className: 'at-project-card-head' },
              h('h3', { className: 'at-project-name' }, h('button', {
                type: 'button', className: 'at-link-button', onClick: () => onOpenProject(project.id),
                'aria-label': `${translate(t, 'openProject')}: ${project.name}`,
              }, project.name)),
              h(Badge, { tone: project.status === 'completed' ? 'success' : project.status === 'paused' ? 'warn' : '' }, projectStatusLabel(t, project.status)),
              h(ProjectMigrationBadge, { project, t }),
            ),
            h(NativeStateWarning, { project, t, busy, onStartLead, readOnly }),
            h(ProjectMigrationNotice, { project, data, t, onOpenProject }),
            h('p', { className: 'at-project-goal' }, project.goal || '—'),
            h(Progress, { value: percent, label: translate(t, 'progress') }),
            h('div', { className: 'at-project-meta' },
              h('div', { className: 'at-meta-row' }, h('span', { className: 'at-meta-label' }, translate(t, 'leadName')),
                h('span', { className: 'at-meta-value' }, lead ? lead.name : translate(t, 'noLead'))),
              h('div', { className: 'at-meta-row' }, h('span', { className: 'at-meta-label' }, translate(t, 'members')),
                h('span', { className: 'at-meta-value' }, members.length)),
              h('div', { className: 'at-meta-row' }, h('span', { className: 'at-meta-label' }, translate(t, 'projectTeam')),
                h('span', { className: 'at-meta-value' }, teamDisplayName(project, allTeams(data)) || translate(t, 'noTeam'))),
              h('div', { className: 'at-meta-row' }, h('span', { className: 'at-meta-label' }, translate(t, 'taskCount')),
                h('span', { className: 'at-meta-value' }, `${counts.done} / ${counts.total}`)),
              h('div', { className: 'at-meta-row' }, h('span', { className: 'at-meta-label' }, translate(t, 'importSourceLabel')),
                h('span', { className: 'at-meta-value' }, h(Badge, null, importSourceLabel(t, project.importSource)))),
            ),
            h('div', { className: 'at-project-footer' },
              h('span', { className: 'at-hint' }, `${translate(t, 'updated')} ${formatTime(project.updatedAt, locale, t)}`),
              h('div', { className: 'at-project-footer-actions' },
                h(Button, { small: true, onClick: () => onOpenProject(project.id) }, translate(t, 'openProject')),
                h(Button, {
                  small: true, variant: 'danger', onClick: () => onDeleteProject(project),
                  disabled: Boolean(busy) || !deleteEligibility.allowed,
                  title: deleteEligibility.allowed ? undefined : translate(t, deleteEligibility.reasonKey),
                  'aria-describedby': deleteEligibility.allowed ? undefined : deleteHintId,
                }, translate(t, 'projectDelete')),
              ),
            ),
            !deleteEligibility.allowed ? h('p', { className: 'at-project-delete-hint', id: deleteHintId }, translate(t, deleteEligibility.reasonKey)) : null,
          );
        })) : h('div', { className: 'at-empty' },
          h('h3', { className: 'at-empty-title' }, translate(t, 'emptyTitle')),
          h('p', { className: 'at-empty-body' }, translate(t, 'emptyBody')),
          h('div', { className: 'at-empty-actions' },
            h(Button, { icon: 'plus', variant: 'primary', onClick: onCreateProject, busy }, translate(t, 'createFirstProject')),
            h(Button, { icon: 'external', onClick: onImportProjects, disabled: Boolean(busy) }, translate(t, 'importExistingProject')),
          ),
        ),
      );
    }

    function TaskCard({ task, t, locale, onOpen }) {
      const criteria = Array.isArray(task.acceptance) ? task.acceptance : [];
      const done = criteria.filter(item => item && item.done).length;
      const dependencies = Array.isArray(task.dependsOn) ? task.dependsOn : [];
      const assignee = task.ownerName || task.assigneeName || task.assigneeMemberName
        || (typeof task.assignee === 'string' ? task.assignee : translate(t, 'assigneeLeadManaged'));
      const routeSummary = modelRouteSummary(t, task.modelRoute);
      return h('article', { className: 'at-task-card' },
        h('button', {
          type: 'button', className: 'at-task-card-button', onClick: () => onOpen(task.projectId, task.id),
          'aria-label': `${translate(t, 'taskDetails')}: ${task.title}`,
        },
          h('span', { className: 'at-task-card-top' },
            h('span', { className: 'at-task-title' }, task.title),
            h('span', { className: 'at-task-card-badges' },
              h(Badge, { tone: 'brand' }, taskTypeLabel(t, task.taskType)),
              h(Badge, { tone: priorityTone(task.priority) }, priorityLabel(t, task.priority)),
            ),
          ),
          h('span', { className: 'at-task-meta' },
            h('span', { className: 'at-task-meta-row' }, h('span', null, translate(t, 'assignee')), h('span', { className: 'at-task-meta-value' }, assignee)),
            h('span', { className: 'at-task-meta-row' }, h('span', null, translate(t, 'dependencies')), h('span', { className: 'at-task-meta-value' }, dependencies.length)),
            h('span', { className: 'at-task-meta-row' }, h('span', null, translate(t, 'doneOf')), h('span', { className: 'at-task-meta-value' }, criteria.length ? `${done} / ${criteria.length}` : translate(t, 'acceptanceNotSet'))),
            h('span', { className: 'at-task-meta-row' }, h('span', null, translate(t, 'reviewStatus')), h('span', { className: 'at-task-meta-value' }, reviewStatusLabel(t, task.reviewStatus))),
            routeSummary ? h('span', { className: 'at-task-meta-row' },
              h('span', null, translate(t, 'modelRoute')),
              h('span', {
                className: `at-task-meta-value${routeSummary.tone === 'error' ? ' at-route-value-error' : routeSummary.tone === 'success' ? ' at-route-value-success' : ''}`,
              }, routeSummary.label),
            ) : null,
          ),
          h('span', { className: 'at-task-time' }, `${translate(t, 'updated')} ${formatTime(task.updatedAt, locale, t)}`),
        ),
      );
    }

    function ModelRoutePanel({ task, t }) {
      const route = task.modelRoute && typeof task.modelRoute === 'object' ? task.modelRoute : null;
      const unavailable = Boolean(route && route.status === 'unavailable');
      const row = (label, value) => h('div', { className: 'at-meta-row' },
        h('span', { className: 'at-meta-label' }, label),
        h('span', { className: 'at-meta-value' }, value),
      );
      return h('section', {
        className: `at-panel at-route-panel${unavailable ? ' at-route-panel-error' : ''}`,
        'aria-labelledby': 'at-model-route-title',
      },
        h('h3', { className: 'at-panel-title', id: 'at-model-route-title' }, translate(t, 'modelRoute')),
        h('div', { className: 'at-route-status' },
          h('span', { className: 'at-meta-label' }, translate(t, 'modelRouteStatus')),
          h(Badge, { tone: modelRouteStatusTone(route) }, taskModelRouteStatusLabel(t, route)),
        ),
        unavailable ? h('p', { className: 'at-route-error' },
          h('strong', null, translate(t, 'modelRouteUnavailable')),
          ' ',
          translate(t, 'modelRouteUnavailableHint'),
        ) : null,
        route ? h('div', { className: 'at-route-meta' },
          row(translate(t, 'taskType'), taskTypeLabel(t, task.taskType)),
          row(translate(t, 'modelRouteExecutor'), modelRouteExecutorLabel(t, route.executor)),
          row(translate(t, 'modelRouteProvider'), routeValue(route.provider)),
          row(translate(t, 'modelRouteModel'), routeValue(route.model)),
          route.executor === 'tool' || route.toolName ? row(translate(t, 'modelRouteToolName'), routeValue(route.toolName)) : null,
          row(translate(t, 'modelRouteReason'), routeValue(route.reason)),
          row(translate(t, 'modelRouteClassificationSource'), routeValue(route.classificationSource)),
        ) : h('p', { className: 'at-hint' }, translate(t, 'modelRouteNone')),
      );
    }

    function EmptyTasksGuide({ project, t, busy, onStartLead, onOpenLead }) {
      const lead = project.lead || null;
      const readOnly = isProjectReadOnly(project);
      return h('div', { className: 'at-empty', style: { minHeight: '180px' } },
        h('h3', { className: 'at-empty-title' }, translate(t, 'noTasksGuideTitle')),
        h('p', { className: 'at-empty-body' }, translate(t, 'noTasksGuideBody')),
        h('div', { className: 'at-detail-actions' },
          h(Button, {
            icon: 'play', variant: 'primary', onClick: onStartLead,
            busy: busy === `startLead:${project.id}`, disabled: readOnly || Boolean(busy) && busy !== `startLead:${project.id}`,
          }, busy === `startLead:${project.id}` ? translate(t, 'starting') : translate(t, 'startLead')),
          lead && lead.sessionId ? h(Button, { icon: 'external', onClick: onOpenLead, disabled: Boolean(busy) }, translate(t, 'openLeadSession')) : null,
        ),
      );
    }

    function Kanban({ project, tasks, t, locale, onOpenTask, onStartLead, onOpenLead, busy }) {
      const columns = [...TASK_STATUSES, 'other'];
      return h('section', { 'aria-label': translate(t, 'tasks') },
        h('div', { className: 'at-section-head' },
          h('h2', { className: 'at-section-title' }, translate(t, 'tasks')),
        ),
        tasks.length === 0 ? h(EmptyTasksGuide, { project, t, busy, onStartLead, onOpenLead })
          : h('div', { className: 'at-board-wrap', tabIndex: 0, role: 'region', 'aria-label': translate(t, 'tasks') },
            h('div', { className: 'at-board' }, columns.map(status => {
              const columnTasks = tasks.filter(task => status === 'other'
                ? !TASK_STATUSES.includes(task.status)
                : task.status === status);
              return h('section', { className: 'at-column', key: status, 'aria-label': statusLabel(t, status) },
                h('div', { className: 'at-column-head' },
                  h('span', { className: 'at-column-title' }, statusLabel(t, status)),
                  h('span', { className: 'at-column-count' }, columnTasks.length),
                ),
                h('div', { className: 'at-column-body' },
                  columnTasks.length ? columnTasks.map(task => h(TaskCard, { key: `${task.projectId}:${task.id}`, task, t, locale, onOpen: onOpenTask }))
                    : h('p', { className: 'at-column-empty' }, translate(t, 'noTasks')),
                ),
              );
            })),
          ),
      );
    }

    function TimelineGraph({ item, timeline, first, last }) {
      const { task, row, activeEdges, sourceEdges, targetEdges, dependencies } = item;
      const status = TASK_STATUSES.includes(task.status) ? task.status : 'other';
      const glyphs = {
        done: '✓', review: '◉', blocked: '!', in_progress: '▶', ready: '○', backlog: '·', other: '•',
      };
      const trunkClasses = [
        'at-timeline-trunk',
        first ? 'at-timeline-trunk-first' : '',
        last ? 'at-timeline-trunk-last' : '',
        first && last ? 'at-timeline-trunk-only' : '',
      ].filter(Boolean).join(' ');
      return h('span', {
        className: 'at-timeline-graph',
        style: { width: `${timeline.gutterWidth}px` },
        'aria-hidden': true,
        'data-edge-count': activeEdges.length,
      },
        h('span', { className: trunkClasses }),
        activeEdges.map(edge => h('span', {
          key: `lane-${edge.id}`,
          className: `at-timeline-lane at-timeline-lane-${row === edge.from ? 'source' : row === edge.to ? 'target' : 'middle'}${edge.blocked ? ' at-timeline-lane-blocked' : ''}`,
          style: { left: `${timeline.laneX(edge.lane)}px` },
          'data-dependency-edge': edge.id,
        })),
        sourceEdges.map(edge => h('span', {
          key: `source-${edge.id}`,
          className: `at-timeline-branch${edge.blocked ? ' at-timeline-branch-blocked' : ''}`,
          style: { left: '30px', width: `${Math.max(2, timeline.laneX(edge.lane) - 30)}px` },
        })),
        targetEdges.map(edge => h('span', {
          key: `target-${edge.id}`,
          className: `at-timeline-branch${edge.blocked ? ' at-timeline-branch-blocked' : ''}`,
          style: { left: '30px', width: `${Math.max(2, timeline.laneX(edge.lane) - 30)}px` },
        })),
        sourceEdges.map(edge => h('span', {
          key: `dot-${edge.id}`,
          className: `at-timeline-branch-dot${edge.blocked ? ' at-timeline-branch-dot-blocked' : ''}`,
          style: { left: `${timeline.laneX(edge.lane)}px` },
        })),
        dependencies.length > 0 ? h('span', { className: 'at-timeline-mobile-branch' }) : null,
        h('span', { className: `at-timeline-node at-timeline-node-${status}` }, glyphs[status]),
      );
    }

    function TimelineTaskNode({ item, timeline, first, last, t, locale, onOpenTask }) {
      const { task, row, dependencies } = item;
      const criteria = Array.isArray(task.acceptance) ? task.acceptance : [];
      const done = criteria.filter(item => item && item.done).length;
      const acceptancePercent = criteria.length ? Math.round((done / criteria.length) * 100) : 0;
      const assignee = task.ownerName || task.assigneeName || task.assigneeMemberName
        || (typeof task.assignee === 'string' ? task.assignee : translate(t, 'assigneeLeadManaged'));
      const blocked = task.status === 'blocked';
      const metaItem = (key, label, value) => h('span', { className: 'at-timeline-meta-item', key },
        h('span', null, label),
        h('span', { className: 'at-timeline-meta-value' }, value));
      return h('li', { className: 'at-timeline-row', key: `${task.projectId}:${task.id}` },
        h('button', {
          type: 'button',
          className: 'at-timeline-item',
          onClick: () => onOpenTask(task.projectId, task.id),
          'aria-label': translate(t, 'timelineOpenTask', { title: task.title || task.id }),
          'data-task-id': String(task.id),
          'data-short-task-id': timelineTaskId(task),
          'data-status': task.status,
          'data-order': row,
          'data-lane-count': timeline.laneCount,
          'data-dependencies': dependencies.join(','),
        },
          h(TimelineGraph, { item, timeline, first, last }),
          h('span', { className: `at-timeline-card${blocked ? ' at-timeline-card-blocked' : ''}` },
            h('span', { className: 'at-timeline-card-head' },
              h('span', { className: 'at-timeline-copy' },
                h('span', { className: 'at-timeline-title-row' },
                  h('span', { className: 'at-timeline-title' }, task.title || '—'),
                  h('span', { className: 'at-timeline-id', title: String(task.id) }, `#${timelineTaskId(task)}`),
                ),
              ),
              h('span', { className: 'at-timeline-badges' },
                h(Badge, { tone: timelineStatusTone(task.status) }, statusLabel(t, task.status)),
                blocked ? h(Badge, { tone: 'error' }, `⛔ ${translate(t, 'timelineBlockedMarker')}`) : null,
              ),
            ),
            h('span', { className: 'at-timeline-meta' },
              metaItem('assignee', translate(t, 'assignee'), assignee),
              metaItem('created', translate(t, 'created'), formatTime(task.createdAt, locale, t)),
              metaItem('updated', translate(t, 'updated'), formatTime(task.updatedAt, locale, t)),
              metaItem('acceptance', translate(t, 'doneOf'), criteria.length ? `${done} / ${criteria.length}` : translate(t, 'acceptanceNotSet')),
              metaItem('dependencies', translate(t, 'dependencies'), dependencies.length),
            ),
            h('span', { className: 'at-timeline-card-foot' },
              h('span', { className: 'at-timeline-acceptance' },
                h('span', { className: 'at-timeline-progress', 'aria-hidden': true },
                  h('span', { className: 'at-timeline-progress-bar', style: { width: `${acceptancePercent}%` } }),
                ),
                h('span', null, criteria.length
                  ? translate(t, 'timelineAcceptanceProgress', { done, total: criteria.length })
                  : translate(t, 'acceptanceNotSet')),
              ),
              h('span', { className: 'at-timeline-open' }, `${translate(t, 'taskDetails')} →`),
            ),
          ),
        ),
      );
    }

    function TaskTimeline({ project, tasks, t, locale, onOpenTask, onStartLead, onOpenLead, busy }) {
      const counts = taskStats(tasks);
      const timeline = buildTaskTimeline(tasks);
      const statusCounts = Object.fromEntries(TASK_STATUSES.map(status => [
        status,
        tasks.filter(task => task.status === status).length,
      ]));
      const bottleneck = TASK_STATUSES
        .filter(status => status !== 'done')
        .map(status => ({ status, count: statusCounts[status] }))
        .reduce((current, item) => item.count > current.count ? item : current, { status: 'backlog', count: 0 });
      const summaryItems = [['statsTotal', counts.total], ...TASK_STATUSES.map(status => [`status_${status}`, statusCounts[status]])];
      const hint = counts.blocked > 0
        ? translate(t, 'timelineBottleneckBlocked', { count: counts.blocked })
        : bottleneck.count > 0
          ? translate(t, 'timelineBottleneckStage', { stage: statusLabel(t, bottleneck.status), count: bottleneck.count })
          : translate(t, 'timelineHealthy');
      return h('section', { className: 'at-timeline', 'aria-label': translate(t, 'timelineAriaLabel') },
        h('div', { className: 'at-timeline-summary' },
          h('h3', { className: 'at-panel-title' }, translate(t, 'timelineSummary')),
          h('div', { className: 'at-timeline-metrics' }, summaryItems.map(([key, value]) =>
            h('span', { className: 'at-timeline-metric', key }, translate(t, key), h('strong', null, value)))),
          h('p', {
            className: `at-timeline-hint${counts.blocked > 0 ? ' at-timeline-hint-warn' : ' at-timeline-hint-ok'}`,
            role: 'status',
          }, hint),
          h('div', { className: 'at-timeline-legend', 'aria-label': translate(t, 'timelineLegend') },
            TASK_STATUSES.map(status => h('span', { className: 'at-timeline-legend-item', key: status },
              h('span', { className: `at-timeline-legend-dot at-timeline-legend-${status}`, 'aria-hidden': true }),
              statusLabel(t, status),
            ))),
        ),
        h('p', { className: 'at-timeline-order-hint' }, translate(t, 'timelineOrderHint')),
        timeline.items.length === 0 ? h(EmptyTasksGuide, { project, t, busy, onStartLead, onOpenLead })
          : h('div', {
            className: 'at-timeline-scroll', tabIndex: 0, role: 'region',
            'aria-label': translate(t, 'timelineAriaLabel'), 'data-lane-count': timeline.laneCount,
          },
            h('ol', {
              className: 'at-timeline-list',
              style: { '--at-timeline-min-width': `${Math.max(520, timeline.gutterWidth + 420)}px` },
            }, timeline.items.map((item, index) => h(TimelineTaskNode, {
              key: `${item.task.projectId}:${item.task.id}`,
              item,
              timeline,
              first: index === 0,
              last: index === timeline.items.length - 1,
              t,
              locale,
              onOpenTask,
            }))),
          ),
      );
    }

    function ProjectMembers({ project, data, t, busy, onAddMember, onApplyTeam, onOpenMemberSession, readOnly = false }) {
      const members = Array.isArray(project.members) ? project.members : [];
      const testingMembers = members.filter(member => isTestingAcceptanceMember(member, findMemberExpert(member, data.experts || [])));
      const testingMemberNames = testingMembers
        .map(member => (typeof member.name === 'string' && member.name.trim()) || translate(t, 'teamMemberUnnamed'))
        .join('、');
      const runningMembers = members.filter(member => memberRuntime(member).status === 'running').length;
      return h('section', { className: 'at-panel', 'aria-label': translate(t, 'members') },
        h('div', { className: 'at-section-head at-members-head' },
          h('div', { className: 'at-members-heading' },
            h('h3', { className: 'at-panel-title', style: { margin: 0 } }, `${translate(t, 'members')} (${members.length})`),
            h('span', { className: 'at-members-summary' }, translate(t, 'memberRuntimeSummary', { running: runningMembers, total: members.length })),
          ),
          h('div', { className: 'at-detail-actions' },
            h(Button, { icon: 'team', small: true, onClick: onApplyTeam, disabled: readOnly || Boolean(busy) }, translate(t, 'applyTeam')),
            h(Button, { icon: 'plus', small: true, onClick: onAddMember, disabled: readOnly || Boolean(busy) }, translate(t, 'addMember')),
          ),
        ),
        h('p', { className: 'at-members-testing' }, testingMembers.length
          ? translate(t, 'testingAcceptanceMembers', { names: testingMemberNames })
          : translate(t, 'testingAcceptanceEmpty')),
        members.length ? h('div', { className: 'at-members' }, members.map(member => {
          const expert = findMemberExpert(member, data.experts || []);
          const emoji = memberExpertEmoji(member, expert);
          const division = memberExpertDivisionLabel(member, expert);
          const runtime = memberRuntime(member);
          const testingAcceptance = isTestingAcceptanceMember(member, expert);
          const sessionId = memberSessionId(member);
          const sessionBusyKey = `openMemberSession:${member.id}`;
          return h('article', { className: 'at-member', key: member.id },
            h('span', { className: `at-avatar${emoji ? ' at-avatar-expert' : ''}`, 'aria-hidden': true }, emoji || initials(member.name)),
            h('div', { className: 'at-member-copy' },
              h('div', { className: 'at-member-heading' },
                h('div', { className: 'at-member-name' }, member.name),
                h(Badge, { tone: runtime.tone }, translate(t, runtime.labelKey)),
              ),
              division || testingAcceptance || sessionId ? h('div', { className: 'at-member-detail at-member-detail-badges' },
                division ? h(Badge, { tone: 'brand' }, division) : null,
                testingAcceptance ? h(Badge, { tone: 'success' }, translate(t, 'testingAcceptance')) : null,
                sessionId ? h(Badge, { tone: 'brand' }, translate(t, 'memberSessionIndependent')) : null,
              ) : null,
              member.role ? h('div', { className: 'at-member-detail' }, member.role) : null,
              Array.isArray(member.skills) && member.skills.length ? h('div', { className: 'at-member-detail' }, member.skills.join(' · ')) : null,
              h(MemberDocPath, { docPath: member.docPath, t }),
              runtime.currentTaskTitle
                ? h('div', { className: 'at-member-task' }, translate(t, 'currentTask', { title: runtime.currentTaskTitle }))
                : h('div', { className: 'at-member-task' }, translate(t, 'currentNoTask')),
              h(MemberPersonaPreview, { persona: member.personaSnapshot, t }),
              sessionId && typeof onOpenMemberSession === 'function' ? h('div', { className: 'at-member-actions' },
                h(Button, {
                  small: true, icon: 'external', onClick: () => onOpenMemberSession(member),
                  busy: busy === sessionBusyKey,
                  disabled: Boolean(busy) && busy !== sessionBusyKey,
                }, busy === sessionBusyKey ? translate(t, 'openingMemberSession') : translate(t, 'openMemberSession')),
              ) : null,
            ),
          );
        })) : h('p', { className: 'at-hint' }, translate(t, 'noMembers')),
      );
    }

    function MemberPersonaPreview({ persona, t }) {
      const text = typeof persona === 'string' ? persona.trim() : '';
      if (!text) return null;
      return h('details', { className: 'at-member-persona' },
        h('summary', null, translate(t, 'customExpertPersona')),
        h('pre', { tabIndex: 0 }, text),
      );
    }

    function ProjectModelDefaultsPanel({ project, t, busy = false, disabled = false, onUpdateModelDefaults }) {
      const idPrefix = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
      const projectDefaults = normalizeModelDefaults(project.modelDefaults);
      const projectSignature = JSON.stringify(projectDefaults);
      const [draft, setDraft] = React.useState(projectDefaults);
      const [baseline, setBaseline] = React.useState(projectSignature);
      const [saving, setSaving] = React.useState(false);
      const [modelDefaultsValid, setModelDefaultsValid] = React.useState(true);
      const [error, setError] = React.useState('');
      const [saved, setSaved] = React.useState(false);
      const savingRef = React.useRef(false);
      const dirtyRef = React.useRef(false);
      const baselineRef = React.useRef(projectSignature);
      const mountedRef = React.useRef(true);
      const dirty = JSON.stringify(draft) !== baseline;
      dirtyRef.current = dirty;
      savingRef.current = saving;

      React.useEffect(() => {
        mountedRef.current = true;
        return () => { mountedRef.current = false; };
      }, []);

      React.useEffect(() => {
        if (savingRef.current || projectSignature === baselineRef.current || dirtyRef.current) return;
        const next = normalizeModelDefaults(project.modelDefaults);
        baselineRef.current = projectSignature;
        setBaseline(projectSignature);
        setDraft(next);
        setError('');
        setSaved(false);
      }, [project.id, projectSignature]);

      const save = async () => {
        if (savingRef.current || busy || disabled || typeof onUpdateModelDefaults !== 'function') return;
        if (!modelDefaultsValid) {
          setError(translate(t, 'modelDefaultsSelectionUnavailable'));
          return;
        }
        const normalized = normalizeModelDefaults(draft);
        const nextSignature = JSON.stringify(normalized);
        savingRef.current = true;
        setSaving(true);
        setError('');
        setSaved(false);
        try {
          await onUpdateModelDefaults(normalized);
          if (!mountedRef.current) return;
          baselineRef.current = nextSignature;
          setBaseline(nextSignature);
          setDraft(normalized);
          setSaved(true);
        } catch (saveError) {
          if (mountedRef.current) setError(`${translate(t, 'modelDefaultsSaveFailed')} ${localizeError(saveError, t)}`);
        } finally {
          savingRef.current = false;
          if (mountedRef.current) setSaving(false);
        }
      };

      const pending = saving || Boolean(busy);
      return h('section', { className: 'at-panel at-model-defaults-panel', 'aria-labelledby': `${idPrefix}-title` },
        h('h3', { className: 'at-panel-title', id: `${idPrefix}-title` }, translate(t, 'teamModelDefaults')),
        h('p', { className: 'at-hint' }, translate(t, 'modelDefaultsTaskOverrideHint')),
        h(TeamModelDefaultsFields, {
          idPrefix,
          value: draft,
          onChange: next => {
            setDraft(next);
            setError('');
            setSaved(false);
          },
          onValidityChange: setModelDefaultsValid,
          disabled: pending || disabled,
          t,
        }),
        h('div', { className: 'at-model-defaults-footer' },
          saved ? h('p', { className: 'at-model-defaults-message at-model-defaults-message-success', role: 'status' }, translate(t, 'modelDefaultsSaved')) : null,
          error ? h('p', { className: 'at-model-defaults-message at-model-defaults-message-error', role: 'alert' }, error) : null,
          h(Button, {
            variant: 'primary',
            busy: pending,
            disabled: pending || disabled || !modelDefaultsValid,
            onClick: save,
          }, saving ? translate(t, 'saving') : translate(t, 'save')),
        ),
      );
    }

    function ProjectDetail({ project, data, t, locale, busy, onBack, onStartLead, onOpenLead, onOpenMemberSession, onOpenDshProject, onOpenProject, onMigrateDirectory, onDeleteProject, onAddMember, onApplyTeam, onCreateTask, onOpenTask, onToggleAutoAdvance, onUpdateModelDefaults }) {
      const projectStatsTitleId = React.useId();
      const autoAdvanceId = React.useId();
      const tabIdPrefix = React.useId();
      const deleteHintId = React.useId();
      const tabRefs = React.useRef([]);
      const [tabState, setTabState] = React.useState(() => ({
        projectId: project.id,
        tabId: readProjectTab(project.id),
      }));
      const autoAdvanceEnabled = project.autoAdvance === true;
      const [autoAdvance, setAutoAdvance] = React.useState(autoAdvanceEnabled);
      const [autoAdvanceError, setAutoAdvanceError] = React.useState('');
      const autoAdvanceBusy = busy === `updateProject:${project.id}`;
      const autoAdvancePendingRef = React.useRef(false);
      const autoAdvanceMountedRef = React.useRef(true);
      const latestAutoAdvanceRef = React.useRef(autoAdvanceEnabled);
      latestAutoAdvanceRef.current = autoAdvanceEnabled;
      React.useEffect(() => {
        setTabState(current => current.projectId === project.id
          ? current
          : { projectId: project.id, tabId: readProjectTab(project.id) });
      }, [project.id]);
      const activeTab = tabState.projectId === project.id && isProjectDetailTab(tabState.tabId)
        ? tabState.tabId
        : readProjectTab(project.id);
      const selectTab = (tabId, focusIndex) => {
        if (!isProjectDetailTab(tabId)) return;
        setTabState({ projectId: project.id, tabId });
        writeProjectTab(project.id, tabId);
        if (Number.isInteger(focusIndex)) tabRefs.current[focusIndex]?.focus();
      };
      const handleTabKeyDown = (event, index) => {
        let nextIndex = null;
        if (event.key === 'ArrowRight') nextIndex = (index + 1) % PROJECT_DETAIL_TABS.length;
        else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + PROJECT_DETAIL_TABS.length) % PROJECT_DETAIL_TABS.length;
        else if (event.key === 'Home') nextIndex = 0;
        else if (event.key === 'End') nextIndex = PROJECT_DETAIL_TABS.length - 1;
        if (nextIndex === null) return;
        event.preventDefault();
        selectTab(PROJECT_DETAIL_TABS[nextIndex].id, nextIndex);
      };
      React.useEffect(() => {
        autoAdvanceMountedRef.current = true;
        return () => { autoAdvanceMountedRef.current = false; };
      }, []);
      React.useEffect(() => {
        if (autoAdvancePendingRef.current) return;
        setAutoAdvance(autoAdvanceEnabled);
        setAutoAdvanceError('');
      }, [project.id, autoAdvanceEnabled]);
      const toggleAutoAdvance = async value => {
        if (autoAdvancePendingRef.current || autoAdvanceBusy) return;
        autoAdvancePendingRef.current = true;
        setAutoAdvanceError('');
        setAutoAdvance(value);
        try {
          await onToggleAutoAdvance(value);
        } catch (toggleError) {
          if (autoAdvanceMountedRef.current) {
            setAutoAdvance(latestAutoAdvanceRef.current);
            setAutoAdvanceError(`${translate(t, 'autoAdvanceUpdateFailed')} ${localizeError(toggleError, t)}`);
          }
        } finally {
          autoAdvancePendingRef.current = false;
        }
      };
      const tasks = tasksForProject(data, project);
      const members = Array.isArray(project.members) ? project.members : [];
      const lead = project.lead || null;
      const counts = taskStats(tasks);
      const readOnly = isProjectReadOnly(project);
      const deleteEligibility = projectDeleteEligibility(project, tasks);
      const percent = completionPercent(project.completionRate, counts.total ? (counts.done / counts.total) * 100 : 0);
      const statCards = [
        [translate(t, 'statsTotal'), counts.total],
        [translate(t, 'statsActive'), counts.active],
        [translate(t, 'statsReview'), counts.review],
        [translate(t, 'statsBlocked'), counts.blocked],
        [translate(t, 'statsDone'), counts.done],
        [translate(t, 'statsCompletion'), `${percent}%`],
        [translate(t, 'members'), members.length],
      ];
      const workspaceId = projectWorkspaceId(project);
      return h(React.Fragment, null,
        h(Button, { className: 'at-back', icon: 'back', onClick: onBack }, translate(t, 'backOverview')),
        h('div', { className: 'at-detail-header' },
          h('div', null,
            h('p', { className: 'at-eyebrow' }, translate(t, 'projectDetails')),
            h('h2', { className: 'at-detail-title' }, project.name),
            h('div', { className: 'at-detail-badges' },
              h(Badge, { tone: project.status === 'completed' ? 'success' : '' }, projectStatusLabel(t, project.status)),
              h(ProjectMigrationBadge, { project, t }),
              h(Badge, { tone: autoAdvance ? 'brand' : 'warn' }, translate(t, autoAdvance ? 'autoAdvanceOn' : 'autoAdvanceOff')),
              h(Badge, null, `${counts.done} / ${counts.total} ${translate(t, 'taskCount')}`),
              h(Badge, null, importSourceLabel(t, project.importSource)),
              teamDisplayName(project, allTeams(data)) ? h(Badge, { tone: 'brand' },
                `${translate(t, 'projectTeam')}: ${teamDisplayName(project, allTeams(data))}`) : null,
            ),
          ),
          h('div', { className: 'at-detail-actions' },
            workspaceId ? h(Button, {
              icon: 'external', onClick: onOpenDshProject,
              busy: busy === `openDshProject:${project.id}`,
              disabled: Boolean(busy) && busy !== `openDshProject:${project.id}`,
            }, busy === `openDshProject:${project.id}` ? translate(t, 'importOpeningDshProject') : translate(t, 'importOpenDshProject')) : null,
            h(Button, {
              small: true, variant: 'danger', onClick: () => onDeleteProject(project),
              disabled: Boolean(busy) || !deleteEligibility.allowed,
              title: deleteEligibility.allowed ? undefined : translate(t, deleteEligibility.reasonKey),
              'aria-describedby': deleteEligibility.allowed ? undefined : deleteHintId,
            }, translate(t, 'projectDelete')),
          ),
        ),
        !deleteEligibility.allowed ? h('p', { className: 'at-project-delete-hint at-detail-delete-hint', id: deleteHintId }, translate(t, deleteEligibility.reasonKey)) : null,
        h(ProjectMigrationNotice, { project, data, t, onOpenProject }),
        h(NativeStateWarning, { project, t, busy, onStartLead, readOnly }),
        h(ManualIntervention, { t, hintKey: 'manualProjectHint', kind: 'project' },
          h('div', { className: 'at-manual-actions' },
            h(Button, { icon: 'plus', onClick: onCreateTask, disabled: readOnly || Boolean(busy) }, translate(t, 'newTask')),
          ),
        ),
        h('div', { className: 'at-project-tabs', role: 'tablist', 'aria-label': translate(t, 'projectTabsLabel') },
          PROJECT_DETAIL_TABS.map((tab, index) => h('button', {
            key: tab.id,
            ref: node => { tabRefs.current[index] = node; },
            type: 'button',
            role: 'tab',
            id: `${tabIdPrefix}-tab-${tab.id}`,
            className: 'at-project-tab',
            'aria-selected': activeTab === tab.id,
            'aria-controls': `${tabIdPrefix}-panel-${tab.id}`,
            tabIndex: activeTab === tab.id ? 0 : -1,
            onClick: () => selectTab(tab.id),
            onKeyDown: event => handleTabKeyDown(event, index),
          }, translate(t, tab.labelKey))),
        ),
        h('div', { className: 'at-project-tabpanels' }, PROJECT_DETAIL_TABS.map(tab => h('div', {
          key: tab.id,
          role: 'tabpanel',
          id: `${tabIdPrefix}-panel-${tab.id}`,
          className: 'at-project-tabpanel',
          'aria-labelledby': `${tabIdPrefix}-tab-${tab.id}`,
          hidden: activeTab !== tab.id,
          tabIndex: 0,
        },
          tab.id === 'overview' ? h(React.Fragment, null,
            h(ProjectReportCard, { project, t, locale, hasTasks: counts.total > 0 }),
            h('section', { className: 'at-panel at-project-stats', 'aria-labelledby': projectStatsTitleId },
              h('h3', { className: 'at-panel-title', id: projectStatsTitleId }, translate(t, 'projectStats')),
              h('div', { className: 'at-stats' }, statCards.map(([label, value]) => h(StatCard, { key: label, label, value }))),
              h(Progress, { value: percent, label: translate(t, 'progress') }),
            ),
            h(ProjectModelDefaultsPanel, {
              project,
              t,
              busy: busy === `updateModelDefaults:${project.id}`,
              disabled: readOnly || Boolean(busy),
              onUpdateModelDefaults,
            }),
            h('div', { className: 'at-project-summary' },
              h('section', { className: 'at-panel' },
                h('h3', { className: 'at-panel-title' }, translate(t, 'projectGoal')),
                h('p', { className: 'at-description' }, project.goal || '—'),
                h('div', { className: 'at-project-directory-head' },
                  h('h3', { className: 'at-panel-title' }, translate(t, 'projectDirectory')),
                  h(Button, {
                    small: true, icon: 'external', onClick: onMigrateDirectory,
                    disabled: readOnly || Boolean(busy),
                  }, translate(t, 'projectMigrateDirectory')),
                ),
                h('p', { className: 'at-directory' }, project.directory || '—'),
                h('p', { className: 'at-project-directory-hint' }, translate(t, 'projectDirectoryMigrationHint')),
                h('h3', { className: 'at-panel-title', style: { marginTop: '18px' } }, translate(t, 'projectTeam')),
                h('p', { className: 'at-description' }, teamDisplayName(project, allTeams(data)) || translate(t, 'noTeam')),
              ),
              h('section', { className: 'at-panel' },
                h('h3', { className: 'at-panel-title' }, translate(t, 'leadName')),
                lead ? h(React.Fragment, null,
                  h('div', { className: 'at-lead-row' },
                    h('span', { className: 'at-lead-name' }, lead.name),
                    h(Badge, { tone: lead.live ? 'success' : '' }, lead.live ? translate(t, 'leadLive') : translate(t, 'leadOffline')),
                  ),
                  h('div', { className: 'at-lead-actions' },
                    h(Button, { small: true, icon: 'play', onClick: onStartLead, busy: busy === `startLead:${project.id}`, disabled: readOnly || Boolean(busy) && busy !== `startLead:${project.id}` }, busy === `startLead:${project.id}` ? translate(t, 'starting') : translate(t, 'startLead')),
                    lead.sessionId ? h(Button, { small: true, icon: 'external', onClick: onOpenLead, disabled: Boolean(busy) }, translate(t, 'openLeadSession')) : null,
                  ),
                ) : h(React.Fragment, null,
                  h('p', { className: 'at-description' }, translate(t, 'noLead')),
                  h('div', { className: 'at-lead-actions' },
                    h(Button, { small: true, icon: 'play', variant: 'primary', onClick: onStartLead, busy: busy === `startLead:${project.id}`, disabled: readOnly || Boolean(busy) && busy !== `startLead:${project.id}` }, busy === `startLead:${project.id}` ? translate(t, 'starting') : translate(t, 'startLead')),
                  ),
                ),
              ),
              h('section', { className: 'at-panel at-auto-advance-panel', 'aria-label': translate(t, 'autoAdvanceLabel') },
                h(SettingSwitch, {
                  id: autoAdvanceId,
                  label: translate(t, 'autoAdvanceLabel'),
                  hint: translate(t, 'autoAdvanceHint'),
                  status: autoAdvanceBusy ? translate(t, 'autoAdvanceSaving') : undefined,
                  checked: autoAdvance,
                  onChange: toggleAutoAdvance,
                  disabled: readOnly || Boolean(busy),
                  busy: autoAdvanceBusy,
                }),
                autoAdvanceError ? h('p', { className: 'at-settings-error', id: `${autoAdvanceId}-error`, role: 'alert' }, autoAdvanceError) : null,
              ),
            ),
          )
          : tab.id === 'pipeline' ? h(TaskTimeline, { project, tasks, t, locale, onOpenTask, onStartLead, onOpenLead, busy })
            : tab.id === 'board' ? h(Kanban, { project, tasks, t, locale, onOpenTask, onStartLead, onOpenLead, busy })
              : tab.id === 'usage' ? h(ProjectUsagePanel, { projectId: project.id, active: activeTab === 'usage', t, locale, onOpenTask })
                : h(ProjectMembers, { project, data, t, busy, onAddMember, onApplyTeam, onOpenMemberSession, readOnly }),
        ))),
      );
    }

    function makeDraft(task) {
      return {
        title: task.title || '',
        description: task.description || '',
        taskType: normalizeTaskType(task.taskType),
        priority: task.priority || 'medium',
        assigneeMemberId: task.assigneeMemberId || '',
        writeScopes: Array.isArray(task.writeScopes) ? task.writeScopes.join('\n') : '',
      };
    }

    function TaskDetail({ task, project, tasks, data, t, locale, busy, onBack, onAction, onOpenTask, onOpenTaskSession, onOpenProject }) {
      const [draft, setDraft] = React.useState(() => makeDraft(task));
      const [baseRevision, setBaseRevision] = React.useState(task.revision);
      const [conflictState, setConflictState] = React.useState(false);
      const [selected, setSelected] = React.useState(() => new Set(
        (Array.isArray(task.acceptance) ? task.acceptance : []).filter(item => item && item.done).map(item => item.id),
      ));
      const [evidence, setEvidence] = React.useState('');
      const [feedback, setFeedback] = React.useState('');
      const [reviewError, setReviewError] = React.useState('');
      const dirty = draft.title !== (task.title || '')
        || draft.description !== (task.description || '')
        || draft.taskType !== normalizeTaskType(task.taskType)
        || draft.priority !== (task.priority || 'medium')
        || draft.assigneeMemberId !== (task.assigneeMemberId || '')
        || draft.writeScopes !== (Array.isArray(task.writeScopes) ? task.writeScopes.join('\n') : '');
      const conflict = conflictState || (dirty && task.revision !== baseRevision);

      React.useEffect(() => {
        if (task.revision === baseRevision) return;
        if (dirty) {
          setConflictState(true);
          return;
        }
        setBaseRevision(task.revision);
        setDraft(makeDraft(task));
        setConflictState(false);
      }, [task.revision]);

      React.useEffect(() => {
        setDraft(makeDraft(task));
        setBaseRevision(task.revision);
        setConflictState(false);
        setSelected(new Set((Array.isArray(task.acceptance) ? task.acceptance : []).filter(item => item && item.done).map(item => item.id)));
        setEvidence('');
        setFeedback('');
        setReviewError('');
      }, [task.projectId, task.id]);

      const update = (name, value) => setDraft(current => ({ ...current, [name]: value }));
      const members = project && Array.isArray(project.members) ? project.members : [];
      const assigneeName = memberId => {
        const member = members.find(item => String(item.id) === String(memberId));
        return member ? member.name : translate(t, 'assigneeLeadManaged');
      };
      const criteria = Array.isArray(task.acceptance) ? task.acceptance : [];
      const dependencyTasks = (Array.isArray(task.dependsOn) ? task.dependsOn : [])
        .map(id => tasks.find(item => item.projectId === project.id && String(item.id) === String(id))).filter(Boolean);
      const evidenceItems = Array.isArray(task.evidence) ? task.evidence : [];
      const activity = Array.isArray(task.activity) ? task.activity : [];
      const taskSession = taskSessionId(task);
      const taskSessionBusyKey = `openTaskSession:${task.id}`;
      const taskSessionTitle = typeof task.workSessionTitle === 'string' && task.workSessionTitle.trim()
        ? task.workSessionTitle.trim()
        : '—';
      const readOnly = isProjectReadOnly(project);
      const pending = Boolean(busy) || conflict || readOnly;
      const toggleCriterion = id => setSelected(current => {
        const next = new Set(current);
        if (next.has(id)) next.delete(id); else next.add(id);
        return next;
      });
      const act = (action, extra) => readOnly ? Promise.resolve() : onAction(action, extra).catch(() => {});
      const loadLatest = () => {
        setDraft(makeDraft(task));
        setBaseRevision(task.revision);
        setConflictState(false);
        setSelected(new Set((Array.isArray(task.acceptance) ? task.acceptance : []).filter(item => item && item.done).map(item => item.id)));
        setEvidence('');
        setFeedback('');
        setReviewError('');
      };
      const submitForReview = () => {
        setReviewError('');
        const allCriteriaSelected = criteria.every(item => item.done || selected.has(item.id));
        if (criteria.length && !allCriteriaSelected) {
          setReviewError(translate(t, 'submitCriteriaRequired'));
          return;
        }
        if (!evidence.trim()) {
          setReviewError(translate(t, 'submitEvidenceRequired'));
          return;
        }
        act('submitTask', {
          projectId: project.id,
          taskId: task.id,
          expectedRevision: task.revision,
          evidence: evidence.trim(),
          criteriaIds: criteria.map(item => item.id),
        });
      };

      return h(React.Fragment, null,
        h(Button, { className: 'at-back', icon: 'back', onClick: onBack }, translate(t, 'backProject')),
        h('div', { className: 'at-detail-header' },
          h('div', { style: { minWidth: 0 } },
            h('p', { className: 'at-eyebrow' }, translate(t, 'taskDetails')),
            h('h2', { className: 'at-detail-title' }, task.title),
            h('div', { style: { display: 'flex', gap: '7px', marginTop: '9px', flexWrap: 'wrap' } },
              h(Badge, { tone: statusTone(task.status) }, statusLabel(t, task.status)),
              h(Badge, { tone: 'brand' }, taskTypeLabel(t, task.taskType)),
              h(Badge, { tone: priorityTone(task.priority) }, priorityLabel(t, task.priority)),
              h(Badge, { tone: reviewStatusTone(task.reviewStatus) }, reviewStatusLabel(t, task.reviewStatus)),
              task.ownerName ? h(Badge, null, task.ownerName) : null,
            ),
          ),
        ),
        h(ProjectMigrationNotice, { project, data, t, onOpenProject }),
        taskSession ? h('section', { className: 'at-panel at-task-session', 'aria-label': translate(t, 'taskSessionLabel', { title: taskSessionTitle }) },
          h('div', { className: 'at-task-session-copy' },
            h('p', { className: 'at-task-session-title' }, translate(t, 'taskSessionLabel', { title: taskSessionTitle })),
          ),
          typeof onOpenTaskSession === 'function' ? h(Button, {
            small: true, icon: 'external',
            onClick: () => onOpenTaskSession(task),
            busy: busy === taskSessionBusyKey,
            disabled: Boolean(busy) && busy !== taskSessionBusyKey,
          }, busy === taskSessionBusyKey ? translate(t, 'openingTaskSession') : translate(t, 'openTaskSession')) : null,
        ) : null,
        h(ManualIntervention, { t, hintKey: readOnly ? 'migrationReadOnlyTaskHint' : 'manualTaskHint', kind: 'task' },
          conflict ? h('div', { className: 'at-conflict', role: 'alert' },
            h('div', null,
              h('p', { className: 'at-conflict-title' }, translate(t, 'draftConflictTitle')),
              h('p', { className: 'at-conflict-body' }, translate(t, 'draftConflictBody')),
            ),
            h(Button, { onClick: loadLatest, disabled: Boolean(busy) }, translate(t, 'loadLatest')),
          ) : null,
          dirty ? h('p', { className: 'at-hint' }, translate(t, 'saveBeforeDispatch')) : null,
          h('section', { className: 'at-manual-section' },
            h('h3', { className: 'at-manual-section-title' }, translate(t, 'edit')),
            h('div', { className: 'at-form-grid' },
              h(Field, {
                id: 'at-edit-task-type', label: translate(t, 'taskType'), full: true,
                hint: isMediaTaskType(draft.taskType) ? translate(t, 'taskTypeMediaHint') : undefined,
              },
                h('select', {
                  id: 'at-edit-task-type', className: 'at-select', value: draft.taskType, disabled: pending,
                  onChange: event => update('taskType', normalizeTaskType(event.target.value)),
                },
                  TASK_TYPES.map(type => h('option', { key: type, value: type }, taskTypeLabel(t, type))),
                ),
              ),
              h(Field, { id: 'at-edit-priority', label: translate(t, 'priority'), full: true },
                h('select', { id: 'at-edit-priority', className: 'at-select', value: draft.priority, disabled: pending, onChange: event => update('priority', event.target.value) },
                  PRIORITIES.map(priority => h('option', { key: priority, value: priority }, priorityLabel(t, priority))),
                ),
              ),
              h(Field, { id: 'at-edit-assignee', label: translate(t, 'assignee'), full: true },
                h('select', { id: 'at-edit-assignee', className: 'at-select', value: draft.assigneeMemberId, disabled: pending, onChange: event => update('assigneeMemberId', event.target.value) },
                  h('option', { value: '' }, translate(t, 'assigneeLeadManaged')),
                  members.map(member => h('option', { key: member.id, value: member.id }, member.name)),
                ),
              ),
              h(Field, { id: 'at-edit-write-scopes', label: translate(t, 'writeScopes'), hint: translate(t, 'writeScopesHint'), optional: translate(t, 'optional'), full: true },
                h('textarea', {
                  id: 'at-edit-write-scopes', className: 'at-textarea', value: draft.writeScopes, disabled: pending,
                  onChange: event => update('writeScopes', event.target.value),
                  placeholder: translate(t, 'writeScopesPlaceholder'), spellCheck: false,
                }),
              ),
            ),
            h('div', { className: 'at-form-actions' },
              h(Button, {
                variant: 'primary', busy: busy === `updateTask:${project.id}:${task.id}`, disabled: pending || !dirty,
                onClick: () => act('updateTask', {
                  projectId: project.id,
                  taskId: task.id,
                  expectedRevision: baseRevision,
                  ...draft,
                  taskType: normalizeTaskType(draft.taskType),
                  writeScopes: draft.writeScopes.split(/\r?\n/).map(value => value.trim()).filter(Boolean),
                }),
              }, busy === `updateTask:${project.id}:${task.id}` ? translate(t, 'saving') : translate(t, 'save')),
              task.status === 'ready' && !dirty ? h(Button, {
                icon: 'play', busy: busy === `dispatchTask:${project.id}:${task.id}`, disabled: pending,
                onClick: () => act('dispatchTask', { projectId: project.id, taskId: task.id, expectedRevision: task.revision }),
              }, busy === `dispatchTask:${project.id}:${task.id}` ? translate(t, 'dispatching') : translate(t, 'dispatch')) : null,
            ),
          ),
          task.status === 'in_progress' ? h('section', { className: 'at-manual-section' },
            h('h3', { className: 'at-manual-section-title' }, translate(t, 'submit')),
            h('p', { className: 'at-hint' }, translate(t, 'criteriaSelection')),
            criteria.length ? h('div', { className: 'at-checklist', style: { marginTop: '10px' } }, criteria.map((criterion, index) => h('label', {
              key: criterion.id || index,
              className: `at-check-item${criterion.done ? ' at-check-item-done' : ''}`,
            },
              h('input', {
                type: 'checkbox', checked: criterion.done || selected.has(criterion.id), disabled: pending,
                onChange: () => toggleCriterion(criterion.id),
              }),
              h('span', null, criterion.text),
            ))) : null,
            h(FormError, { message: reviewError, id: 'at-submit-error' }),
            h('div', { className: 'at-field', style: { marginTop: '10px' } },
              h('label', { className: 'at-label', htmlFor: 'at-submit-evidence' }, translate(t, 'submitEvidence')),
              h('textarea', {
                id: 'at-submit-evidence', className: 'at-textarea', value: evidence, disabled: pending,
                onChange: event => setEvidence(event.target.value), placeholder: translate(t, 'evidencePlaceholder'),
                'aria-describedby': reviewError ? 'at-submit-error' : undefined,
                'aria-invalid': reviewError ? true : undefined,
              }),
            ),
            h('div', { className: 'at-form-actions' },
              h(Button, {
                variant: 'primary', busy: busy === `submitTask:${project.id}:${task.id}`, disabled: pending || dirty, onClick: submitForReview,
              }, busy === `submitTask:${project.id}:${task.id}` ? translate(t, 'submitting') : translate(t, 'submit')),
            ),
          ) : null,
          task.status === 'review' && task.reviewStatus === 'pending' ? h('section', { className: 'at-manual-section' },
            h('h3', { className: 'at-manual-section-title' }, translate(t, 'reviewStatus')),
            h('div', { className: 'at-field' },
              h('label', { className: 'at-label', htmlFor: 'at-review-feedback' }, translate(t, 'feedback')),
              h('textarea', {
                id: 'at-review-feedback', className: 'at-textarea', value: feedback, disabled: pending,
                onChange: event => setFeedback(event.target.value), placeholder: translate(t, 'feedbackPlaceholder'),
              }),
            ),
            h('div', { className: 'at-form-actions' },
              h(Button, {
                variant: 'danger', busy: busy === `reviewTask:${project.id}:${task.id}:return`, disabled: pending || dirty,
                onClick: () => act('reviewTask', { projectId: project.id, taskId: task.id, expectedRevision: task.revision, decision: 'return', ...(feedback.trim() ? { feedback: feedback.trim() } : {}) }),
              }, busy === `reviewTask:${project.id}:${task.id}:return` ? translate(t, 'returning') : translate(t, 'return')),
              h(Button, {
                variant: 'primary', busy: busy === `reviewTask:${project.id}:${task.id}:approve`, disabled: pending || dirty,
                onClick: () => act('reviewTask', { projectId: project.id, taskId: task.id, expectedRevision: task.revision, decision: 'approve', ...(feedback.trim() ? { feedback: feedback.trim() } : {}) }),
              }, busy === `reviewTask:${project.id}:${task.id}:approve` ? translate(t, 'approving') : translate(t, 'approve')),
            ),
          ) : null,
        ),
        h('div', { className: 'at-detail-grid' },
          h('div', null,
            h('section', { className: 'at-panel' },
              h('h3', { className: 'at-panel-title' }, translate(t, 'description')),
              h('p', { className: 'at-description' }, task.description || '—'),
            ),
            h('section', { className: 'at-panel' },
              h('h3', { className: 'at-panel-title' }, translate(t, 'acceptance')),
              criteria.length ? h('ul', { className: 'at-checklist at-checklist-readonly' }, criteria.map((criterion, index) => h('li', {
                key: criterion.id || index,
                className: `at-check-item${criterion.done ? ' at-check-item-done' : ''}`,
              },
                h('span', {
                  className: `at-criterion-marker${criterion.done ? ' at-criterion-marker-done' : ''}`,
                  'aria-label': translate(t, criterion.done ? 'criterionDone' : 'criterionPending'),
                }, criterion.done ? '✓' : '○'),
                h('span', null, criterion.text),
              ))) : h('p', { className: 'at-hint' }, translate(t, 'acceptanceEmpty')),
            ),
            h('section', { className: 'at-panel' },
              h('h3', { className: 'at-panel-title' }, translate(t, 'evidence')),
              evidenceItems.length ? h('ul', { className: 'at-evidence' }, evidenceItems.map((item, index) => h('li', { className: 'at-evidence-item', key: item.id || index },
                h('div', { className: 'at-activity-head' },
                  h('span', null, item.type || '—'),
                  h('span', null, formatTime(item.createdAt, locale, t)),
                ),
                h('div', { className: 'at-evidence-value' }, item.value),
              ))) : h('p', { className: 'at-hint' }, translate(t, 'noEvidence')),
            ),
            h('section', { className: 'at-panel' },
              h('h3', { className: 'at-panel-title' }, translate(t, 'feedback')),
              task.feedback ? h('div', { className: 'at-feedback' }, task.feedback) : h('p', { className: 'at-hint' }, translate(t, 'noFeedback')),
            ),
          ),
          h('div', null,
            h('section', { className: 'at-panel' },
              h('h3', { className: 'at-panel-title' }, translate(t, 'taskAttributes')),
              h('div', { className: 'at-form-grid' },
                h('div', { className: 'at-field at-field-full' },
                  h('span', { className: 'at-label' }, translate(t, 'status')),
                  h(Badge, { tone: statusTone(task.status) }, statusLabel(t, task.status)),
                ),
                h('div', { className: 'at-field at-field-full' },
                  h('span', { className: 'at-label' }, translate(t, 'taskType')),
                  h(Badge, { tone: 'brand' }, taskTypeLabel(t, task.taskType)),
                ),
                h('div', { className: 'at-field at-field-full' },
                  h('span', { className: 'at-label' }, translate(t, 'priority')),
                  h(Badge, { tone: priorityTone(task.priority) }, priorityLabel(t, task.priority)),
                ),
                h('div', { className: 'at-field at-field-full' },
                  h('span', { className: 'at-label' }, translate(t, 'assignee')),
                  h('span', { className: 'at-readonly-value' }, assigneeName(task.assigneeMemberId)),
                ),
                h('div', { className: 'at-field at-field-full' },
                  h('span', { className: 'at-label' }, translate(t, 'writeScopes')),
                  h('p', { className: 'at-description' }, Array.isArray(task.writeScopes) && task.writeScopes.length ? task.writeScopes.join('\n') : '—'),
                ),
              ),
            ),
            h(ModelRoutePanel, { task, t }),
            h('section', { className: 'at-panel' },
              h('h3', { className: 'at-panel-title' }, translate(t, 'dependencies')),
              dependencyTasks.length ? h('ul', { className: 'at-chip-list' }, dependencyTasks.map(dependency => h('li', { key: `${dependency.projectId}:${dependency.id}` },
                h('button', { type: 'button', className: 'at-link-button', onClick: () => onOpenTask(project.id, dependency.id) }, dependency.title),
              ))) : h('p', { className: 'at-hint' }, '—'),
              h('div', { className: 'at-meta', style: { margin: '14px 0 0', display: 'grid' } },
                h('span', null, `${translate(t, 'assignee')}: ${assigneeName(task.assigneeMemberId)}`),
                h('span', null, `${translate(t, 'created')} ${formatTime(task.createdAt, locale, t)}`),
                h('span', null, `${translate(t, 'updated')} ${formatTime(task.updatedAt, locale, t)}`),
              ),
            ),
            h('section', { className: 'at-panel' },
              h('h3', { className: 'at-panel-title' }, translate(t, 'activity')),
              activity.length ? h('ol', { className: 'at-timeline' }, activity.map((item, index) => h('li', { className: 'at-activity', key: item.id || index },
                h('div', { className: 'at-activity-head' },
                  h('span', { className: 'at-activity-actor' }, item.actor || '—'),
                  h('span', null, item.kind || '—'),
                  h('time', { dateTime: item.at }, formatTime(item.at, locale, t)),
                ),
                h('div', { className: 'at-activity-message' }, item.message || '—'),
              ))) : h('p', { className: 'at-hint' }, translate(t, 'noActivity')),
            ),
          ),
        ),
      );
    }

    function Workbench({ ctx, controller, t: initialT, locale: initialLocale, ensureLocale }) {
      const locale = safeService(ctx, 'locale') || initialLocale;
      const t = React.useMemo(() => bindLocale(locale, initialT), [locale, initialT]);
      const localeTag = localeId(locale);
      useLocaleRevision(locale);
      const snapshot = useTeamController(controller);
      const data = React.useMemo(() => ({
        overview: snapshot.overview,
        projects: snapshot.projects,
        tasks: snapshot.tasks,
        experts: snapshotExperts(snapshot),
        presetTeams: snapshot.presetTeams,
        customTeams: snapshot.customTeams,
      }), [snapshot.overview, snapshot.projects, snapshot.tasks, snapshot.experts, snapshot.customExperts, snapshot.presetTeams, snapshot.customTeams]);
      const { loaded, hasData, refreshing, error, lastUpdated, settings } = snapshot;
      const [notice, setNotice] = React.useState(null);
      const [view, setView] = React.useState({ kind: 'overview' });
      const [dialog, setDialog] = React.useState(null);
      const [deleteError, setDeleteError] = React.useState('');
      const [busy, setBusy] = React.useState(null);
      const mountedRef = React.useRef(true);
      const busyRef = React.useRef(false);
      const mainRef = React.useRef(null);

      const refresh = React.useCallback((force = false) => controller.refresh(force), [controller]);

      React.useEffect(() => {
        mountedRef.current = true;
        return () => {
          mountedRef.current = false;
        };
      }, []);

      React.useEffect(() => {
        const pending = controller.takeIntent('workbench');
        const intent = pending || (snapshot.intentRevision === 0 ? readNavigationFallback() : null);
        if (!intent) return;
        if (intent.kind === 'project' && intent.projectId !== undefined && intent.projectId !== null) {
          setView({ kind: 'project', projectId: intent.projectId });
        } else if (intent.kind === 'create') {
          setDialog({ kind: 'project' });
        }
      }, [controller, snapshot.intentRevision]);

      React.useEffect(() => {
        if (!mainRef.current || view.kind === 'overview') return undefined;
        const frame = window.requestAnimationFrame(() => {
          if (mainRef.current) mainRef.current.focus({ preventScroll: true });
          if (mainRef.current && mainRef.current.scrollIntoView) mainRef.current.scrollIntoView({ block: 'start' });
        });
        return () => window.cancelAnimationFrame(frame);
      }, [view.kind, view.projectId, view.taskId]);

      const runAction = React.useCallback(async (action, payload, successKey, busyKey) => {
        const activeLocale = ensureLocale ? ensureLocale() : null;
        const actionT = bindLocale(activeLocale || locale, t);
        const projectId = payload && payload.projectId;
        const targetProject = projectId === undefined || projectId === null
          ? null
          : controller.getSnapshot().projects.find(item => String(item.id) === String(projectId));
        const deleteMigratedSource = action === 'deleteProject' && isMigrationSourceProject(targetProject);
        if (isProjectReadOnly(targetProject) && !deleteMigratedSource) {
          const readOnlyError = new Error(translate(actionT, 'migrationReadOnlyAction'));
          if (mountedRef.current) setNotice({ tone: 'error', message: readOnlyError.message });
          throw readOnlyError;
        }
        if (busyRef.current) throw new Error(translate(actionT, 'error_invalid'));
        busyRef.current = true;
        setBusy(busyKey || action);
        setNotice(null);
        try {
          const result = await postAction(action, payload, actionT);
          const refreshed = await refresh(true);
          if (!refreshed) {
            if (mountedRef.current) setNotice({ tone: 'error', message: translate(actionT, 'actionSubmittedRefreshFailed') });
            return result;
          }
          if (mountedRef.current && successKey) {
            const warnings = action === 'deleteProject' ? reportTextList(result && result.warnings) : [];
            const message = warnings.length
              ? `${translate(actionT, successKey)} ${translate(actionT, 'projectDeleteWarnings', { warnings: warnings.join('; ') })}`
              : translate(actionT, successKey);
            setNotice({ tone: 'success', message });
          }
          return result;
        } catch (actionError) {
          const message = action === 'migrateProjectDirectory' || action === 'rollbackProjectMigration'
            ? localizeMigrationError(actionError, actionT)
            : localizeError(actionError, actionT);
          if (mountedRef.current) setNotice({ tone: 'error', message });
          throw actionError;
        } finally {
          busyRef.current = false;
          if (mountedRef.current) setBusy(null);
        }
      }, [controller, ensureLocale, locale, refresh, t]);

      const openProject = projectId => setView({ kind: 'project', projectId });
      const openDeleteProject = project => {
        setDeleteError('');
        setDialog({ kind: 'deleteProject', projectId: project.id });
      };
      const deleteProject = async project => {
        const projectId = project.id;
        const result = await runAction(
          'deleteProject',
          { projectId, confirm: true },
          'projectDeleted',
          `deleteProject:${projectId}`,
        );
        if (mountedRef.current) {
          setView(current => {
            if (current.projectId === undefined || current.projectId === null
              || String(current.projectId) !== String(projectId)) return current;
            const stillPresent = controller.getSnapshot().projects.some(item => String(item.id) === String(projectId));
            return (result && result.deleted === true) || !stillPresent ? { kind: 'overview' } : current;
          });
        }
        return result;
      };
      const confirmDeleteProject = async () => {
        if (!dialogProject || busyRef.current) return;
        const latestSnapshot = controller.getSnapshot();
        const latestProject = latestSnapshot.projects.find(item => String(item.id) === String(dialogProject.id));
        const eligibility = projectDeleteEligibility(latestProject, latestProject ? tasksForProject(latestSnapshot, latestProject) : []);
        if (!latestProject || !eligibility.allowed) {
          if (mountedRef.current) setDeleteError(translate(t, eligibility.reasonKey || 'projectDeleteBlockedNotMigrated'));
          return;
        }
        try {
          await deleteProject(latestProject);
          if (mountedRef.current) {
            setDeleteError('');
            setDialog(null);
          }
        } catch (deleteActionError) {
          if (mountedRef.current) setDeleteError(localizeError(deleteActionError, t));
        }
      };
      const startLead = project => runAction(
        'startLead',
        { projectId: project.id },
        'leadStarted',
        `startLead:${project.id}`,
      ).catch(() => {});
      const openTask = (projectId, taskId) => {
        const task = data.tasks.find(item => item.projectId === projectId && item.id === taskId);
        if (!task) {
          setNotice({ tone: 'error', message: translate(t, 'notFoundBody') });
          return;
        }
        setView({ kind: 'task', taskId, projectId: task.projectId });
      };
      const backToProject = () => {
        if (view.kind === 'task') setView({ kind: 'project', projectId: view.projectId });
      };
      const openLeadSession = async project => {
        const actionT = bindLocale(ensureLocale ? ensureLocale() : null, t);
        try {
          await controller.openLeadSession(project);
          if (mountedRef.current) setNotice({ tone: 'success', message: translate(actionT, 'sessionOpened') });
        } catch (sessionError) {
          if (mountedRef.current) setNotice({ tone: 'error', message: translate(actionT, 'error_openSession') });
        }
      };
      const openMemberSession = async member => {
        const actionT = bindLocale(ensureLocale ? ensureLocale() : null, t);
        if (busyRef.current) return;
        const memberId = member && member.id !== undefined && member.id !== null ? member.id : 'unknown';
        busyRef.current = true;
        setBusy(`openMemberSession:${memberId}`);
        setNotice(null);
        try {
          await controller.openMemberSession(member);
          if (mountedRef.current) setNotice({ tone: 'success', message: translate(actionT, 'memberSessionOpened') });
        } catch (sessionError) {
          if (mountedRef.current) setNotice({ tone: 'error', message: translate(actionT, 'error_openMemberSession') });
        } finally {
          busyRef.current = false;
          if (mountedRef.current) setBusy(null);
        }
      };
      const openTaskSession = async task => {
        const actionT = bindLocale(ensureLocale ? ensureLocale() : null, t);
        if (!taskSessionId(task)) {
          if (mountedRef.current) setNotice({ tone: 'error', message: translate(actionT, 'error_openTaskSession') });
          return;
        }
        if (busyRef.current) return;
        const taskId = task && task.id !== undefined && task.id !== null ? task.id : 'unknown';
        busyRef.current = true;
        setBusy(`openTaskSession:${taskId}`);
        setNotice(null);
        try {
          await controller.openTaskSession(task);
          if (mountedRef.current) setNotice({ tone: 'success', message: translate(actionT, 'taskSessionOpened') });
        } catch (sessionError) {
          if (mountedRef.current) setNotice({ tone: 'error', message: translate(actionT, 'error_openTaskSession') });
        } finally {
          busyRef.current = false;
          if (mountedRef.current) setBusy(null);
        }
      };
      const openDshProject = async project => {
        const actionT = bindLocale(ensureLocale ? ensureLocale() : null, t);
        const workspaceId = projectWorkspaceId(project);
        const workspace = resolveUiWorkspace(ctx);
        if (!workspaceId || !workspace || typeof workspace.openWorkspace !== 'function') {
          if (mountedRef.current) setNotice({ tone: 'error', message: translate(actionT, 'importErrorOpenDshProject') });
          return;
        }
        if (busyRef.current) return;
        busyRef.current = true;
        setBusy(`openDshProject:${project.id}`);
        setNotice(null);
        try {
          const opened = workspace.openWorkspace(workspaceId);
          if (opened && typeof opened.then === 'function') await opened;
          if (mountedRef.current) setNotice({ tone: 'success', message: translate(actionT, 'importDshProjectOpened') });
        } catch (openError) {
          if (mountedRef.current) setNotice({ tone: 'error', message: translate(actionT, 'importErrorOpenDshProject') });
        } finally {
          busyRef.current = false;
          if (mountedRef.current) setBusy(null);
        }
      };

      const currentProject = view.kind === 'overview' ? null : data.projects.find(project => project.id === view.projectId);
      const currentTask = view.kind === 'task'
        ? data.tasks.find(task => task.projectId === view.projectId && task.id === view.taskId)
        : null;
      const dialogProject = dialog && (dialog.kind === 'task' || dialog.kind === 'member' || dialog.kind === 'applyTeam' || dialog.kind === 'migration' || dialog.kind === 'deleteProject')
        ? data.projects.find(project => String(project.id) === String(dialog.projectId))
        : null;

      const createProject = async payload => {
        const project = await runAction('createProject', payload, null, 'createProject');
        if (!project || project.id === undefined || project.id === null) {
          throw new Error(translate(t, 'error_invalid'));
        }
        try {
          await runAction('startLead', { projectId: project.id }, null, `startLead:${project.id}`);
          setNotice({ tone: 'success', message: translate(t, 'projectCreatedLeadStarted') });
        } catch (leadError) {
          setNotice({ tone: 'error', message: translate(t, 'projectCreatedLeadFailed') });
        }
        if (controller.getSnapshot().projects.some(item => String(item.id) === String(project.id))) {
          setView({ kind: 'project', projectId: project.id });
        }
        return true;
      };

      const importProjects = async ({ items, startLead }) => {
        const actionT = bindLocale(ensureLocale ? ensureLocale() : null, t);
        if (busyRef.current) throw new Error(translate(actionT, 'error_invalid'));
        busyRef.current = true;
        setBusy('importProjects');
        setNotice(null);
        try {
          const response = await postAction('importProjects', { items }, actionT);
          if (!response || !Array.isArray(response.results)) throw new Error(translate(actionT, 'error_invalid'));
          const normalized = normalizeImportResults(response);
          const leadFailures = [];
          if (startLead) {
            for (const project of normalized.created) {
              try {
                await postAction('startLead', { projectId: project.id }, actionT);
              } catch (leadError) {
                leadFailures.push({
                  projectId: project.id,
                  name: project.name || `#${project.id}`,
                  message: localizeError(leadError, actionT),
                });
              }
            }
          }
          const refreshed = await controller.refresh(true);
          if (!refreshed && mountedRef.current) setNotice({ tone: 'error', message: translate(actionT, 'actionSubmittedRefreshFailed') });
          return { ...response, ...normalized, leadFailures, refreshed };
        } finally {
          busyRef.current = false;
          if (mountedRef.current) setBusy(null);
        }
      };

      const openImportedProject = projectId => {
        setView({ kind: 'project', projectId });
        setDialog(null);
      };

      const migrateProjectDirectory = payload => runAction(
        'migrateProjectDirectory',
        payload,
        null,
        `migrateProjectDirectory:${payload.projectId}`,
      );

      const rollbackProjectMigration = ({ projectId, migrationId }) => runAction(
        'rollbackProjectMigration',
        { projectId, migrationId },
        'migrationRolledBackMessage',
        `rollbackProjectMigration:${migrationId}`,
      );

      const openMigrationProject = projectId => {
        setView({ kind: 'project', projectId });
        setDialog(null);
      };

      let content;
      if (!loaded) {
        content = h('div', { className: 'at-loading', role: 'status' }, h(Spinner), translate(t, 'loading'));
      } else if (!hasData) {
        content = h('div', { className: 'at-empty' },
          h('h3', { className: 'at-empty-title' }, translate(t, 'loadFailed')),
          h('p', { className: 'at-empty-body' }, error || translate(t, 'error_network')),
          h(Button, { icon: 'refresh', onClick: () => refresh(true), busy: refreshing }, translate(t, 'retry')),
        );
      } else if (view.kind === 'overview') {
        content = h(Overview, {
          data, t, locale: localeTag, busy,
          onCreateProject: () => setDialog({ kind: 'project' }),
          onImportProjects: () => setDialog({ kind: 'import' }),
          onOpenProject: openProject,
          onStartLead: startLead,
          onDeleteProject: openDeleteProject,
        });
      } else if (!currentProject || (view.kind === 'task' && !currentTask)) {
        content = h('div', { className: 'at-empty' },
          h('h3', { className: 'at-empty-title' }, translate(t, 'notFoundTitle')),
          h('p', { className: 'at-empty-body' }, translate(t, 'notFoundBody')),
          h(Button, { onClick: () => setView({ kind: 'overview' }) }, translate(t, 'backOverview')),
        );
      } else if (view.kind === 'project') {
        content = h(ProjectDetail, {
          key: currentProject.id, project: currentProject, data, t, locale: localeTag, busy,
          onBack: () => setView({ kind: 'overview' }),
          onStartLead: () => startLead(currentProject),
          onOpenLead: () => openLeadSession(currentProject),
          onOpenMemberSession: openMemberSession,
          onOpenDshProject: () => openDshProject(currentProject),
          onOpenProject: openProject,
          onMigrateDirectory: () => setDialog({ kind: 'migration', projectId: currentProject.id }),
          onDeleteProject: openDeleteProject,
          onAddMember: () => setDialog({ kind: 'member', projectId: currentProject.id }),
          onApplyTeam: () => setDialog({ kind: 'applyTeam', projectId: currentProject.id }),
          onCreateTask: () => setDialog({ kind: 'task', projectId: currentProject.id }),
          onOpenTask: openTask,
          onToggleAutoAdvance: autoAdvance => runAction(
            'updateProject',
            { projectId: currentProject.id, autoAdvance: Boolean(autoAdvance) },
            autoAdvance ? 'autoAdvanceEnabled' : 'autoAdvanceDisabled',
            `updateProject:${currentProject.id}`,
          ),
          onUpdateModelDefaults: modelDefaults => runAction(
            'updateProject',
            { projectId: currentProject.id, modelDefaults: normalizeModelDefaults(modelDefaults) },
            'modelDefaultsSaved',
            `updateModelDefaults:${currentProject.id}`,
          ),
        });
      } else {
        content = h(TaskDetail, {
          key: `${currentProject.id}:${currentTask.id}`, task: currentTask, project: currentProject,
          tasks: tasksForProject(data, currentProject), data, t, locale: localeTag, busy,
          onBack: backToProject,
          onOpenTask: openTask,
          onOpenTaskSession: openTaskSession,
          onOpenProject: openProject,
          onAction: (action, payload) => {
            const successKeys = {
              updateTask: 'taskUpdated', dispatchTask: 'taskDispatched',
              submitTask: 'taskSubmitted', reviewTask: payload.decision === 'approve' ? 'taskApproved' : 'taskReturned',
            };
            const key = action === 'reviewTask'
              ? `${action}:${currentProject.id}:${currentTask.id}:${payload.decision}`
              : `${action}:${currentProject.id}:${currentTask.id}`;
            return runAction(action, payload, successKeys[action], key);
          },
        });
      }

      return h('section', {
        ref: mainRef, className: 'at-root', tabIndex: -1, 'aria-label': translate(t, 'appTitle'),
      },
        h('div', { className: 'at-shell' },
          h('header', { className: 'at-header' },
            h('div', { className: 'at-heading' },
              h('p', { className: 'at-eyebrow' }, translate(t, 'eyebrow')),
              h('h1', { className: 'at-title' }, translate(t, 'appTitle')),
              h('p', { className: 'at-subtitle' }, translate(t, 'appSubtitle')),
            ),
            h('div', { className: 'at-header-actions' },
              h(Button, { icon: 'refresh', onClick: () => refresh(false), busy: refreshing, disabled: Boolean(busy) }, refreshing ? translate(t, 'refreshing') : translate(t, 'refresh')),
              h(Button, { icon: 'settings', onClick: () => controller.openSettings() }, translate(t, 'drawerSettings')),
              view.kind === 'overview' ? h(React.Fragment, null,
                h(Button, { icon: 'plus', variant: 'primary', onClick: () => setDialog({ kind: 'project' }), busy }, translate(t, 'createProjectTitle')),
                h(Button, { icon: 'external', onClick: () => setDialog({ kind: 'import' }), disabled: Boolean(busy) }, translate(t, 'importProjects')),
              ) : null,
            ),
          ),
          h('div', { className: 'at-meta' },
            lastUpdated ? h('span', null, translate(t, 'lastUpdated', { time: formatTime(lastUpdated, localeTag, t, false) })) : null,
            h('span', null, settings.refreshIntervalMs === 0
              ? translate(t, 'refreshManual')
              : translate(t, 'refreshEvery', { seconds: settings.refreshIntervalMs / 1000 })),
          ),
          h(Notice, { notice: error ? { tone: 'error', message: `${translate(t, 'loadFailed')} ${error}` } : notice, onDismiss: () => { if (error) refresh(true); else setNotice(null); }, dismissLabel: translate(t, 'dismiss') }),
          content,
        ),
        dialog && dialog.kind === 'project' ? h(CreateProjectDialog, {
          t, busy, onClose: () => setDialog(null),
          onSubmit: createProject,
          teams: allTeams(snapshot), experts: data.experts,
        }) : null,
        dialog && dialog.kind === 'import' ? h(ImportProjectsDialog, {
          t, busy, onClose: () => setDialog(null), onImport: importProjects,
          onOpenProject: openImportedProject, workspaceService: resolveUiWorkspace(ctx),
        }) : null,
        dialog && dialog.kind === 'migration' && dialogProject ? h(ProjectMigrationDialog, {
          t, project: dialogProject, busy, onClose: () => setDialog(null),
          onMigrate: migrateProjectDirectory,
          onRollback: rollbackProjectMigration,
          onOpenProject: openMigrationProject,
          workspaceService: resolveUiWorkspace(ctx),
        }) : null,
        dialog && dialog.kind === 'deleteProject' && dialogProject ? h(ConfirmDialog, {
          title: translate(t, 'projectDeleteConfirmTitle', { name: dialogProject.name }),
          message: translate(t, 'projectDeleteConfirmMessage'),
          confirmLabel: translate(t, busy === `deleteProject:${dialogProject.id}` ? 'projectDeleting' : 'projectDeleteConfirm'),
          cancelLabel: translate(t, 'cancel'),
          busy: busy === `deleteProject:${dialogProject.id}`,
          error: deleteError,
          onClose: () => {
            if (busyRef.current) return;
            setDeleteError('');
            setDialog(null);
          },
          onConfirm: confirmDeleteProject,
        }) : null,
        dialog && dialog.kind === 'member' && dialogProject ? h(AddMemberDialog, {
          t, project: dialogProject, experts: data.experts, busy, onClose: () => setDialog(null),
          onSubmit: payload => runAction('addMember', payload, 'memberAdded', 'addMember'),
        }) : null,
        dialog && dialog.kind === 'applyTeam' && dialogProject ? h(ApplyTeamDialog, {
          controller, snapshot, t, fixedProject: dialogProject, onClose: () => setDialog(null),
          onApplied: (result, refreshed) => setNotice({
            tone: refreshed ? 'success' : 'error',
            message: translate(t, refreshed ? 'teamApplied' : 'actionSubmittedRefreshFailed'),
          }),
        }) : null,
        dialog && dialog.kind === 'task' && dialogProject ? h(CreateTaskDialog, {
          t, project: dialogProject, tasks: tasksForProject(data, dialogProject), busy, onClose: () => setDialog(null),
          onSubmit: payload => runAction('createTask', payload, 'taskCreated', 'createTask'),
        }) : null,
      );
    }

    return {
      // Only Slots is structurally required. Optional host services are resolved
      // defensively so the page still renders in a minimal Client profile.
      inject: ['slots', 'layout', 'uiWorkspace'],
      apply(ctx) {
        const layout = safeService(ctx, 'layout');
        const theme = safeService(ctx, 'theme');
        const uiWorkspace = resolveUiWorkspace(ctx);
        let fallbackT = (key, params) => {
          const text = zhCN[key] || en[key] || key;
          return params ? Object.keys(params).reduce((value, name) => value.split(`{${name}}`).join(String(params[name])), text) : text;
        };
        let disposeLocale = () => {};
        let localeOwner = null;
        const ensureLocale = () => {
          const active = safeService(ctx, 'locale');
          if (!active || typeof active.register !== 'function' || typeof active.bind !== 'function') return null;
          if (localeOwner === active) return active;
          const previousDispose = disposeLocale;
          try {
            const zhDispose = active.register(NAMESPACE, 'zh-CN', zhCN);
            try {
              const enDispose = active.register(NAMESPACE, 'en', en);
              disposeLocale = () => { previousDispose(); zhDispose(); enDispose(); };
            } catch (registrationError) {
              zhDispose();
              throw registrationError;
            }
          } catch (registrationError) {
            // Another copy may already own this namespace. Binding it is
              // still preferable to raw keys, while retaining our fallback.
          }
          localeOwner = active;
          fallbackT = bindLocale(active, fallbackT);
          return active;
        };
        const locale = ensureLocale();
        const t = bindLocale(locale, fallbackT);
        const controller = createTeamController({ ctx, ensureLocale, fallbackT });

        ctx.effect(() => () => disposeLocale());
        ctx.effect(() => () => controller.dispose());
        ctx.effect(() => installModelCatalogRefreshBridge(ctx, t));
        ctx.effect(() => {
          const style = document.createElement('style');
          style.setAttribute('data-dsh-agent-team', '');
          style.textContent = stylesheet;
          document.head.append(style);
          return () => style.remove();
        });

        // Consume these services intentionally: the page is theme-token based,
        // and navigation remains host-owned. Their absence must not crash it.
        void layout;
        void theme;
        void uiWorkspace;

        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main', key: PANEL_ID,
        }, () => h(Workbench, { ctx, controller, t, locale, ensureLocale })));

        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist', id: PANEL_ID, order: 6,
          label: () => translate(bindLocale(safeService(ctx, 'locale'), t), 'panelTitle'),
        }, ({ size, active }) => h(Icon, {
          name: 'team', size: typeof size === 'number' ? size : 16,
          // The shell supplies selection styling through currentColor.
          'data-active': active ? 'true' : 'false',
        })));

        ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
          name: 'sidebar.footer.action', id: 'dsh-agent-team-teams', order: 20,
          label: () => translate(bindLocale(safeService(ctx, 'locale'), t), 'teams'),
        }, ({ wide, useDocumentPortal }) => h(SidebarTeamAction, {
          wide,
          useDocumentPortal,
          controller,
          t,
          localeService: locale,
        })));

        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section', id: 'dsh-agent-team', order: 22,
          label: () => translate(bindLocale(safeService(ctx, 'locale'), t), 'teams'),
        }, ({ close }) => h(TeamSettingsSection, { controller, t, close, localeService: locale })));
      },
    };
  },
});
