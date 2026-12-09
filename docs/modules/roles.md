# 角色模块记忆

## 职责与边界

角色模块维护内置与自定义角色，使用 `模块:资源:操作` 权限标识。账号身份由 `users.role` 表示，固定为 `admin`、`teacher`、`student`。账号通过对应身份的内置角色及已分配的自定义角色获得权限，本班学生接口还按班主任指派限制数据范围。

## 代码入口、接口与依赖

- [角色和关联表迁移](../../apps/api/migrations/0003_roles.sql)：创建 `roles`、`user_roles`，初始化三个内置角色并关联已有账号。
- [页面标识](../../shared/permissions.ts)定义页面要求，[权限服务](../../apps/api/src/services/permissions.ts)从 D1 计算可用的页面和按钮标识。[迁移 0007](../../apps/api/migrations/0007_role_menus_and_buttons.sql)将旧角色授权转为菜单关联。
- [管理接口](../../apps/api/src/routes/management.ts)：`POST /api/roles/page` 提供分页列表，`POST /api/roles` 提供新增，`/api/roles/:id` 提供详情、更新和删除。
- [前端接口](../../apps/web/src/api/management.ts)与[角色页面](../../apps/web/src/views/System/Role/role.vue)负责角色管理。
- [菜单接口](../../apps/api/src/routes/menus.ts)按菜单权限返回角色管理入口，前端[路由守卫](../../apps/web/src/router/guards.ts)据此注册页面。

## 关键流程与数据

角色包含 ID、唯一编码、名称、描述和内置标记。编码不区分大小写，以字母开头，仅允许字母、数字、点、下划线和连字符。内置角色不能删除或修改编码；被用户引用的角色不能删除。列表按名称筛选并分页，详情用于编辑。

新建师生账号自动关联对应的内置角色。管理员通过统一用户管理向教师分配附加角色。角色编辑读取菜单树并以 `menuIds` 保存复选结果，`role_menus` 关联菜单 ID。教师可获得本班学生页面和操作权限，后端还会按当前班主任及班级成员限制数据。系统管理项也可按需授予其他角色。

## 模块约束与技术决策

角色管理入口和操作使用 `system:role:*` 下的具体权限标识，管理员通过 `Authorization: Bearer <token>` 使用会话调用。角色权限由有权编辑角色的账号管理。旧的跨身份内置角色关联保留，计算时忽略。背景见[技术决策](../DECISIONS.md)。

## 当前状态与待办

已实现从菜单树勾选页面及按钮、附加角色分配和本班数据范围。新增业务时，在菜单管理维护与业务接口一致的按钮权限标识，并在接口中定义数据范围。

## 验证与排障

根目录运行 `pnpm build` 检查前端类型、构建和服务端类型。应用全部迁移并以管理员账号登录。401 检查会话，403 检查账号身份或首次改密状态。带历史关联的角色受外键保护，调整这类关联前应先核对数据用途。

## 相关文档

- [技术架构](../ARCHITECTURE.md)
- [开发状态](../DEV_STATUS.md)
- [技术决策记录](../DECISIONS.md)
- [通用列表组件](crud-list-page.md)
