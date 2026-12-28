export type AdminRoleId =
  | "super_admin"
  | "content_admin"
  | "audio_admin"
  | "operations_admin"
  | "service_admin"
  | "analytics_viewer"
  | "custom_admin";

export type AdminPermission =
  // Super-admin exclusively (default forbidden for all sub-admins)
  | "system.settings"
  | "rbac.manage_admins"
  | "rbac.edit_roles"
  | "system.security_backup"
  | "system.deploy"
  // Digital Sutra Library (#19 藏经阁)
  | "sutra.upload"
  | "sutra.edit"
  | "sutra.publish"
  | "sutra.delete"
  | "sutra.ocr"
  // Background Audio
  | "audio.upload"
  | "audio.edit"
  | "audio.publish"
  | "audio.delete"
  | "audio.rules"
  // Indoor Space QA
  | "space_qa.view"
  | "space_qa.edit"
  // Temple Operations, Users & Analytics
  | "users.manage"
  | "service.handle"
  | "operations.manage"
  | "analytics.view"
  | "audit.view";

export const SUPER_ADMIN_ONLY_PERMISSIONS: ReadonlySet<AdminPermission> = new Set([
  "system.settings",
  "rbac.manage_admins",
  "rbac.edit_roles",
  "system.security_backup",
  "system.deploy",
]);

export interface PermissionMeta {
  key: AdminPermission;
  label: string;
  group: "系统核心" | "数字藏经阁" | "背景音效" | "室内空间质量" | "运营与服务";
  policyNote: "默认禁止" | "可按授权" | "可单独授权";
  superAdminOnly?: boolean;
}

export const ALL_PERMISSIONS: PermissionMeta[] = [
  { key: "system.settings", label: "系统全部设置", group: "系统核心", policyNote: "默认禁止", superAdminOnly: true },
  { key: "rbac.manage_admins", label: "创建、停用分管理员", group: "系统核心", policyNote: "默认禁止", superAdminOnly: true },
  { key: "rbac.edit_roles", label: "修改角色权限", group: "系统核心", policyNote: "默认禁止", superAdminOnly: true },
  { key: "system.security_backup", label: "系统安全及备份", group: "系统核心", policyNote: "默认禁止", superAdminOnly: true },
  { key: "system.deploy", label: "生产发布和部署", group: "系统核心", policyNote: "默认禁止", superAdminOnly: true },

  { key: "sutra.upload", label: "上传经书", group: "数字藏经阁", policyNote: "可按授权" },
  { key: "sutra.edit", label: "编辑经书与目录", group: "数字藏经阁", policyNote: "可按授权" },
  { key: "sutra.publish", label: "发布/公开经书", group: "数字藏经阁", policyNote: "可按授权" },
  { key: "sutra.ocr", label: "OCR 识别校录", group: "数字藏经阁", policyNote: "可按授权" },
  { key: "sutra.delete", label: "删除经书", group: "数字藏经阁", policyNote: "可单独授权" },

  { key: "audio.upload", label: "上传背景音效", group: "背景音效", policyNote: "可按授权" },
  { key: "audio.edit", label: "编辑音效信息", group: "背景音效", policyNote: "可按授权" },
  { key: "audio.publish", label: "启用/停用音效", group: "背景音效", policyNote: "可按授权" },
  { key: "audio.rules", label: "修改音效播放规则", group: "背景音效", policyNote: "可按授权" },
  { key: "audio.delete", label: "删除背景音效", group: "背景音效", policyNote: "可单独授权" },

  { key: "space_qa.view", label: "查看室内空间质量", group: "室内空间质量", policyNote: "可按授权" },
  { key: "space_qa.edit", label: "登记/更新修复状态", group: "室内空间质量", policyNote: "可按授权" },

  { key: "operations.manage", label: "活动及公告管理", group: "运营与服务", policyNote: "可按授权" },
  { key: "users.manage", label: "用户管理", group: "运营与服务", policyNote: "可按授权" },
  { key: "service.handle", label: "用户咨询与举报处理", group: "运营与服务", policyNote: "可按授权" },
  { key: "analytics.view", label: "运营数据查看（只读）", group: "运营与服务", policyNote: "可按授权" },
  { key: "audit.view", label: "操作日志查看", group: "运营与服务", policyNote: "可单独授权" },
];

export interface RolePreset {
  id: AdminRoleId;
  label: string;
  description: string;
  defaultPermissions: AdminPermission[];
}

export const ROLE_PRESETS: RolePreset[] = [
  {
    id: "super_admin",
    label: "系统管理员",
    description: "最高权限主管理员账号，不受普通分管理员限制，不可被他人修改或停用。",
    defaultPermissions: ALL_PERMISSIONS.map((p) => p.key),
  },
  {
    id: "content_admin",
    label: "内容管理员",
    description: "负责经书、公告、图片与介绍内容管理（默认不含删除经书）。",
    defaultPermissions: ["sutra.upload", "sutra.edit", "sutra.publish", "sutra.ocr", "operations.manage"],
  },
  {
    id: "audio_admin",
    label: "音效管理员",
    description: "负责背景音乐、诵经声、自然音效上传、编辑与场景播放规则配置。",
    defaultPermissions: ["audio.upload", "audio.edit", "audio.publish", "audio.rules"],
  },
  {
    id: "operations_admin",
    label: "寺院运营管理员",
    description: "负责活动、开放区域、日常运营与室内空间巡检跟进。",
    defaultPermissions: ["operations.manage", "space_qa.view", "space_qa.edit", "analytics.view"],
  },
  {
    id: "service_admin",
    label: "用户服务管理员",
    description: "负责用户咨询、举报核查与服务工单处理。",
    defaultPermissions: ["service.handle", "users.manage"],
  },
  {
    id: "analytics_viewer",
    label: "数据查看管理员",
    description: "只读访问统计、运营报表与室内空间质量报告。",
    defaultPermissions: ["analytics.view", "space_qa.view"],
  },
  {
    id: "custom_admin",
    label: "自定义分管理员",
    description: "由系统管理员按最小权限原则逐项独立授权。",
    defaultPermissions: [],
  },
];

export interface SubAdminRecord {
  uid: string;
  email: string;
  displayName: string;
  role: Exclude<AdminRoleId, "super_admin">;
  permissions: AdminPermission[];
  disabled: boolean;
  note: string;
  createdBy: string;
  createdAt: number;
  updatedAt: number;
}

export interface AuditLogEntry {
  id: string;
  actorUid: string;
  actorEmail: string;
  actorRole: AdminRoleId | "guest";
  action: string;
  target: string;
  summary: string;
  result: "success" | "denied" | "error";
  timestamp: number;
}

export interface RbacActorContext {
  uid: string;
  email: string;
  emailVerified: boolean;
  role: AdminRoleId | "guest";
  isSuperAdmin: boolean;
  permissions: Set<AdminPermission>;
  disabled: boolean;
}
