# 开发状态

## 当前阶段

项目用于个人展示。统一用户管理、班级升年级和毕业归档、菜单和操作权限已接通；已实现分模块教学管理、成绩发布、师生课表、学生本人成绩及操作审计。上线前须核对旧任课和考试名单。

## 任务进展

班级周课表支持直接在单元格选择、更换或清空任课，保存时检查班级和教师的时间冲突。

用户管理的班级侧栏在桌面端填满容器；新增学生和教师时，登录名分别作为学号和工号并要求为纯数字，已有登录名保持不变。

个人中心展示当前账号资料和班级关系，提供修改密码入口；演示账号和权限验证步骤见[演示与检查清单](demo-checklist.md)。

| 任务                 | 状态           | 当前进展                                                                                                     |
| -------------------- | -------------- | ------------------------------------------------------------------------------------------------------------ |
| 前端基础配置         | 已完成         | 接入 Naive UI、图标包、Pinia 和 Vue Router；配置 @ 路径别名，移除模板示例并初始化基础样式。                  |
| 前端布局             | 已完成         | 使用 Naive UI 布局组件提供侧边栏与头部布局、全屏空白布局，按路由配置选择；首页使用主布局。                   |
| 主题与登录界面       | 已完成         | 保留主题和验证码界面，已接入登录、刷新恢复会话、退出登录和首页路由守卫。                                     |
| 路由守卫与错误页     | 已完成         | 守卫独立配置；提供 403、404、500 页面及会话探测失败重试，路由支持按角色限制访问。                            |
| 验证码               | 已完成         | Worker 生成五分钟有效的图形验证码并保存摘要；登录时一次性校验。验证码和登录接口已限流。                      |
| 系统 Logo 与 favicon | 已完成         | 主布局侧栏与浏览器标签页共用学士帽 SVG，图标采用项目蓝色 `#2563EB`。                                         |
| Worker 与 Hono       | 已完成         | 后端位于 `apps/api`；配置静态资源、API 路由及本地开发代理，提供健康检查。                                    |
| D1 基础配置          | 已完成         | 配置本地 DB 绑定并验证查询；远程数据库尚未创建或绑定。                                                       |
| 学生信息管理         | 已完成基础流程 | 建档同时启用登录账号，支持编辑姓名、转班、停用账号和重置密码。支持个人课表、已发布成绩查询和管理员批量操作。 |
| 基础数据模型与认证   | 已完成         | D1 新增用户、教师、学生、班级、任课关系和会话表。支持随机盐密码哈希、JWT 登录和本地管理员初始化。            |
| 前端请求与后端目录   | 已完成         | Axios 请求集中在前端 `src/api/`，支持统一错误提醒和会话失效处理。Worker 源码按路由、服务和绑定类型组织。     |
| 前端通用列表组件     | 已完成         | 提供配置驱动的查询、分页、增改表单和删除确认。用户、班级、角色和菜单页面均已接入业务接口。                   |
| 师生和管理员账号     | 已完成本地流程 | 师生通过统一用户页开户。部署负责人通过命令开通或恢复管理员，支持交接时停用旧账号。                           |
| 班级与班主任管理     | 已完成基础流程 | 初中三年制演示支持入学年份、班号、按年级分组、班主任、任课、转班和毕业归档。                                 |
| 菜单管理             | 已完成         | 支持目录、页面和按钮、组件自动发现、布局、图标、排序、启停、隐藏和动态路由。                                 |
| 角色和操作授权       | 已完成基础流程 | 角色页从菜单树勾选页面和按钮，教师可关联附加角色，本班学生功能同时按班主任关系限制数据范围。                 |
| 自动化测试与正式部署 | 部分完成       | 已接入 Hono 接口测试，尚未部署到 Cloudflare。                                                                |

管理员可在独立页面维护科目、任课、课程表、考试及成绩。任课按学年和学期配置，旧无科目关系保留但不再用于当前查询。用户管理支持名单预检、逐条导入、批量转班与停用、按筛选导出和授权详情。班级管理支持切换学年预览、批量毕业归档。

## 验证结果

### 2026-12-14

- Node.js 24 执行 7 组 Hono 和内存 SQLite 测试，覆盖升级、授权、排课、转班、成绩和发布、并发、批量操作、归档和日志。独立 Wrangler 本地 D1 应用全部 10 个迁移，外键检查为空。未修改现有开发库或远程数据库。
- 生产构建通过，主包仍有体积警告。无头 Chrome 使用生产前端、Hono 和内存 SQLite 打开首页及管理页面，检查批处理、切换学年、角色弹窗。两行批量保存读回 80 和 81，模拟并发更新后返回 409，保留两行输入且未部分写入。未覆盖真实 Worker 全流程或大规模导入。

### 此前验证

- 教师批量任课：`pnpm build` 通过；内存 SQLite 验证多班绑定、重复保存保留 ID、同步原教师班级关系，以及已排课和其他教师冲突时事务回滚。浏览器以模拟接口验证教师行和任课弹窗；真实 Worker 接口交互待验证。

- 科目编辑表单：浏览器中使用模拟接口连续执行五次编辑、取消及一次编辑、保存，每次返回新增状态时均仅显示一个新增按钮；真实接口交互未在此次验证中运行。

- 教学管理：`pnpm build` 通过；内存 SQLite 应用全部迁移，验证默认授权、班级和教师课表冲突、成绩上限、零分及转班后已录入成绩保留原班。真实 Worker API 与浏览器完整流程尚未验证。

- 个人中心：`pnpm build` 和 `git diff --check` 通过；使用内存 SQLite 应用全部迁移，检查班主任兼任课、多班任课、学生班级隔离及缺档账号的查询。真实登录、个人中心弹窗及演示权限流程尚未在浏览器实测。

- 系统设置的颜色模式使用横向单选按钮组，标签与控件分列；`pnpm build` 和 `git diff --check` 通过，浏览器交互待验证。

- 用户菜单新增固定尺寸的系统设置弹窗，颜色模式设置移入弹窗并保留原有偏好；`pnpm build` 和 `git diff --check` 通过，浏览器交互待验证。

- 修改密码弹窗沿用现有弹窗的宽度设置方式，限制最大宽度并保留窄屏边距；浏览器交互待验证。

- 主布局提供用户菜单和修改密码弹窗；改密成功后重新登录。此前 `pnpm build` 和 `git diff --check` 通过，浏览器交互待验证。

- 通用表单网格中的表单项改为顶部对齐，避免相邻字段的多行校验提示拉伸表单项；`pnpm build` 通过，浏览器交互待验证。

- 图标过滤规则兼容：通用列表直接导入三个图标，不再请求图标包入口；开发服务器的 F 分组引用虚拟图标模块，不含 `/FingerPrint.js` 请求路径。检查开发服务器输出和 `pnpm build` 均通过，仍需在启用 uBlock Origin 的浏览器中实测动态页面和图标选择。

- 菜单图标开发加载：使用独立 Vite 缓存依次加载 A、S、P 图标分组并转换图标模块，未收到整页刷新消息；根目录 `pnpm build` 通过，生产构建仍生成图标分组。尚未进行浏览器实测。

- 本次使用 Edge 检查登录页：真实验证码接口加载及刷新、空表单校验正常；1366、375 和 320 像素宽度下无页面级横向溢出。使用模拟认证和业务响应检查首页、用户、班级、角色、菜单及本班学生的初始显示，1366 和 375 像素下未观察到控制台异常或页面级横向溢出。真实登录后的接口、表单提交及数据操作尚未验证。`pnpm build` 通过，入口包仍有体积告警。

- 菜单图标按名称首字母分组加载，保留完整搜索目录和旧图标名称；生产构建通过，浏览器交互待验证。前端入口包仍超过 Vite 默认体积告警阈值。

- 页面切换增加过渡动画，并适配系统减少动态效果设置；浏览器交互待验证。

- 主布局侧边栏使用宽度折叠模式，菜单随侧边栏折叠并保留图标；退出登录入口位于右上角用户菜单。

- 班级入学年份和切换学年的起始年份使用年份选择器，保留原有年份范围及整数接口格式；浏览器交互待验证。

- 通用列表组件新增工具栏“展开全部/折叠全部”切换按钮，菜单管理页已启用，树形子级可一键展开或折叠；`pnpm build` 通过，浏览器交互待验证。

- 菜单图标选择支持按英文名称搜索和分页，兼容原有图标名称；弹窗限制宽度、保持搜索结果区高度并适配窄屏，浏览器交互待验证。

- 通用列表使用自适应高度，表格数据区域独立滚动；浏览器交互待验证。

- 主布局限制为视口高度，页面内容溢出时由内容区滚动。

- 角色权限改为由内置及自定义角色配置；构建和隔离 SQLite 迁移、授权检查通过。本地 D1 已应用 0008，管理员角色已有 18 项授权，角色列表与编辑权限生效，外键检查通过；浏览器交互待验证。

- 菜单编辑回归通过。Chrome 使用模拟菜单接口验证切换编辑目录、页面和按钮，关闭后重开、更新上级菜单并重新读取，全程无未捕获异常。
- 隔离 D1 和 Worker 验证了按钮权限新增、启停、删除、角色勾选、独立入口授权和班级数据范围。SQLite 升级检查覆盖既有菜单、布局和角色权限映射。当前本地 D1 备份原菜单及角色权限后已应用 `0007`，外键检查通过。
- Chrome 验证了新增按钮、角色菜单树复选保存、班级切换、重置查询后的班级筛选，以及新增学生和教师的班级默认值。
- 隔离 D1 验证了统一开户、当前学年切换、班级稳定标识、毕业归档、转班后访问范围和角色授权回收。SQLite 升级检查覆盖旧班级和自定义菜单路径。当前本地 D1 已应用 `0006`，没有待执行迁移。
- Chrome 验证了统一用户表单、按年级分组、切换学年、角色权限勾选与保存、菜单权限标识和教师无法进入用户管理。构建、Prettier 和差异检查通过。
- 菜单管理表格在加载菜单树后自动展开各级目录，支持手动折叠；`pnpm build` 通过，浏览器交互待验证。
- 菜单管理改为树形展示，侧栏使用导航接口返回的授权菜单树。`pnpm build` 通过；模拟数据库的接口检查覆盖菜单层级、顺序、导航权限以及未登录和非管理员访问。浏览器交互待验证。
- 已为当前本地 D1 应用 `0004` 和 `0005` 迁移；确认没有待执行迁移、登录所需字段可查询且启用的管理员仍存在。完整登录待使用管理员密码和验证码验证。
- 本次 `pnpm build`、Prettier 和 `git diff --check` 通过。隔离 D1 应用五份迁移，Worker 验证建档开户、停用和改密后会话撤销、班主任数据范围、菜单权限和层级约束。
- Chrome 验证深链接登录、页面组件及图标选择、空白布局、菜单隐藏与停用、师生开户、首次改密和无权访问提示。
- 主布局侧边栏的内边距已移至内容容器；`pnpm build` 和 `git diff --check` 通过，浏览器中的宽屏和窄屏显示待验证。

- 用户与角色分页查询已切换为 POST JSON 请求，旧 GET 列表调用方需同步迁移。`pnpm build`、Prettier 检查及模拟数据库的接口检查通过，覆盖分页、筛选、参数校验、认证和旧列表路由；浏览器交互仍待验证。

- Bearer 认证改动通过 `pnpm build`。隔离本地 Worker 验证登录返回令牌、缺失或无效令牌、旧 Cookie 拒绝、管理员与教师访问、重新登录撤销旧会话及退出撤销；模拟 Axios 验证令牌存储、请求头、跨源不自动发送、401 清理与退出清理。

- 用户和角色页面接入后 `pnpm build`、`git diff --check` 通过；模拟 Axios 适配器验证角色跨页加载、用户详情、ID 编码和更新请求体。浏览器自动操作因无法可靠识别浏览器地址而停止，页面交互尚未验证。
- 用户和角色接口在隔离本地 D1 和 Worker 上验证未登录、非管理员访问限制，用户和角色增改删、重复编码、关联限制及密码重置撤销会话；三份迁移执行成功。
- `pnpm build` 通过；已有教师账号和档案迁移后保留，且关联教师内置角色。Vite 仍提示主包大于 500 kB。

- 通用列表组件新增后 `pnpm build`、路径取值与克隆等工具函数检查以及 `git diff --check` 通过。尝试无浏览器的服务端渲染冒烟检查时，Naive UI 依赖的浮层代码访问 `document` 而失败；现有首页无业务列表，真实接口及浏览器交互仍待接入后验证。

- 路由调整后 `pnpm build` 通过；模拟会话响应验证未登录跳转、角色限制、404、会话失败与恢复和已登录访问登录页。
- 登录表单必填校验调整后，根目录 `pnpm build` 通过。
- 验证码按钮尺寸调整后，根目录 `pnpm build` 和 `git diff --check` 通过。
- 本次主题与登录页调整后，根目录 `pnpm build` 通过；Vite 提示主包压缩前超过 500 kB。
- 根目录 `pnpm build`：前端类型检查和构建、Worker 类型检查通过。
- 主布局与空白布局的路由选择和服务端渲染检查通过。
- 系统 Logo 渲染和窄屏样式的构建检查通过，生产预览中的 Logo 与 favicon 引用同一份可访问的 SVG。
- 本地 Worker 健康检查、未知 API 404、静态资源与 SPA 回退正常；Vite 到 Worker 的 API 代理正常。
- 本地 D1 执行 `SELECT 1` 成功。
- 后端已允许 `esbuild` 和 `workerd` 的依赖安装脚本，`pnpm install --frozen-lockfile` 通过。
- 本次 `pnpm build` 通过，本地 D1 迁移成功；验证码和健康接口返回 200、未知 API 返回 404。
- 认证改动通过 `pnpm build`。在独立的本地 D1 验证了两份迁移、管理员初始化、重复账号约束、班主任唯一性、跨班任课和学生班级外键。
- 本地 Worker 集成验证通过，覆盖正确和错误密码、验证码过期和并发消费、过期或篡改的 JWT、停用账号、登录限流及退出后会话撤销。
- Chrome 本地端到端验证通过，覆盖未登录重定向、提交登录表单、刷新后恢复会话和退出后重新进入登录页。
- Axios 和 Worker 目录调整后，`pnpm build` 通过。本地 Worker 验证了路由、迁移和管理员初始化。Chrome 确认认证与验证码请求均通过 Axios，覆盖错误密码提示、验证码刷新和会话恢复及退出。
- Axios 拦截器通过 `pnpm build` 和请求适配器验证，覆盖请求头、HTTP 错误、网络故障、超时和取消。Chrome 使用本地模拟接口验证了静默会话探测、验证码限流行内提示、登录错误单次提示及会话失效跳转。

## 已知问题与待确认事项

- 历史考试参考范围需人工核对。导入使用 Excel 粘贴或简单 CSV，不直接解析 xlsx。发布后改分及日志保留规则待确认。
- Wrangler 中 D1 配置标记为本地开发用途；正式部署前必须核实数据库名称和 ID，并应用迁移。
- 管理员开户和恢复命令已支持指定远程 D1。真实环境的命令、目标 Workers 套餐上的密码派生耗时和正式部署待验证。
- 学生自助编辑和教师查询学生成绩的规则待设计。Node.js 的完整支持范围待声明。
- 无法从原名称确定入学年份和班号的旧班级，显示在「待补全年级」，需补录后纳入升学流程。
- Bearer 令牌保存在标签页存储中，可被同源脚本读取；部署需防范 XSS 并启用 HTTPS。旧 Cookie 登录状态需要重新登录。

## 下一步

1. 依据[升级清单](modules/school-upgrade.md)在备份副本核实历史数据和自定义授权。
2. 完成实际 Worker 联调、窄屏验收与批量开户压测，确定发布后更正和数据保留流程。
3. 验证正式环境备份恢复、监控、部署和回退。

## 本次文件变更

- 新增 `apps/api/migrations/0010_school.sql`、`apps/api/scripts/school.test.mjs`、`apps/api/src/routes/exams.ts`、`apps/api/src/services/audit.ts`、`apps/web/src/api/exams.ts`、`apps/web/src/components/CourseSchedule.vue`、`apps/web/src/components/StudentBatch.vue`、`apps/web/src/views/System/School/Assignments.vue`、`apps/web/src/views/System/School/Audit.vue`、`apps/web/src/views/System/School/Exams.vue`、`apps/web/src/views/System/School/Scores.vue`、`apps/web/src/views/System/School/Timetable.vue`、`docs/modules/school-upgrade.md`。
- 修改 `README.md`、`apps/api/src/routes/access.ts`、`apps/api/src/routes/classes.ts`、`apps/api/src/routes/index.ts`、`apps/api/src/routes/management.ts`、`apps/api/src/routes/menus.ts`、`apps/api/src/routes/people.ts`、`apps/api/src/routes/profile.ts`、`apps/api/src/routes/teaching.ts`、`apps/web/src/api/management.ts`、`apps/web/src/api/people.ts`、`apps/web/src/components/PeopleList.vue`、`apps/web/src/views/HomeView.vue`、`apps/web/src/views/System/Role/role.vue`、`apps/web/src/views/System/School/Classes.vue`、`apps/web/src/views/System/School/Teaching.vue`、`docs/ARCHITECTURE.md`、`docs/CHANGELOG.md`、`docs/DECISIONS.md`、`docs/PROJECT.md`、`docs/demo-checklist.md`、`docs/modules/roles.md`、`package.json`、`shared/permissions.ts`、`docs/DEV_STATUS.md`。
- 未删除项目文件。

### 此前文件变更

- 应用本地 D1 的 0008 迁移，恢复管理员角色原有系统权限；更新本开发状态记录。

- 调整角色权限界面、授权服务、角色和菜单接口；新增 `0008_configurable_role_permissions.sql`。
- 更新架构、角色模块、技术决策、开发状态和功能变更记录。

- 修复上级菜单选项的数据格式。[菜单管理页](../apps/web/src/views/System/Menu/Menus.vue)
- 更新 [开发状态](DEV_STATUS.md) 和[功能变更记录](CHANGELOG.md)。

### 上次菜单授权与用户班级筛选

| 变更                 | 文件                                                                                                                                                |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| 新增迁移             | `apps/api/migrations/0007_role_menus_and_buttons.sql`                                                                                               |
| 修改服务端和共享规则 | `apps/api/src/routes/management.ts`、`menus.ts`（同目录）、`apps/api/src/services/permissions.ts`、`shared/menu.ts`、`shared/permissions.ts`        |
| 修改前端             | `apps/web/src/api/management.ts`、`components/PeopleList.vue`、`views/System/Menu/Menus.vue`、`views/System/Role/role.vue`（均位于 `apps/web/src`） |
| 修改文档             | `docs/ARCHITECTURE.md`、`docs/DEV_STATUS.md`、`docs/DECISIONS.md`、`docs/CHANGELOG.md`、`docs/modules/roles.md`                                     |

### 上次统一用户管理与班级升学

| 变更           | 文件                                                                                                                                                                                                                                                                                                          |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 新增迁移及规则 | `apps/api/migrations/0006_school_year_and_permissions.sql`、`shared/permissions.ts`、`shared/school.ts`                                                                                                                                                                                                       |
| 新增服务端     | `apps/api/src/routes/classes.ts`、`apps/api/src/services/permissions.ts`                                                                                                                                                                                                                                      |
| 修改服务端     | `apps/api/src/routes/access.ts`、`auth.ts`、`index.ts`、`management.ts`、`menus.ts`、`people.ts`（同目录）                                                                                                                                                                                                    |
| 新增前端       | `apps/web/src/views/System/School/Users.vue`                                                                                                                                                                                                                                                                  |
| 修改前端       | `apps/web/src/api/auth.ts`、`api/management.ts`、`api/menus.ts`、`api/people.ts`、`components/PeopleList.vue`、`stores/auth.ts`、`views/System/Menu/Menus.vue`、`views/System/Role/role.vue`、`views/System/School/Classes.vue`、`views/Teacher/ClassStudents.vue`（均位于 `apps/web/src`），`shared/menu.ts` |
| 修改文档       | `README.md`、`docs/PROJECT.md`、`docs/ARCHITECTURE.md`、`docs/DEV_STATUS.md`、`docs/DECISIONS.md`、`docs/CHANGELOG.md`、`docs/modules/roles.md`                                                                                                                                                               |
| 移除           | `apps/web/src/views/System/School/Teachers.vue`、`apps/web/src/views/System/School/Students.vue`，入口由统一用户页接管。                                                                                                                                                                                      |

### 上次师生开户与动态菜单

| 变更                 | 文件                                                                                                                                                                                                                                                                                                                                                                                    |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 新增迁移             | `apps/api/migrations/0004_account_passwords.sql`、`0005_menus.sql`（同目录）                                                                                                                                                                                                                                                                                                            |
| 新增服务端及共享规则 | `apps/api/src/routes/access.ts`、`people.ts`、`menus.ts`（同目录），`shared/menu.ts`                                                                                                                                                                                                                                                                                                    |
| 新增前端             | `apps/web/src/api/people.ts`、`api/menus.ts`、`components/PeopleList.vue`、`router/menuPages.ts`、`router/menuIcons.ts`、`stores/navigation.ts`、`views/Login/ChangePassword.vue`、`views/System/Menu/Menus.vue`、`views/System/School/Classes.vue`、`views/System/School/Students.vue`、`views/System/School/Teachers.vue`、`views/Teacher/ClassStudents.vue`（均位于 `apps/web/src`） |
| 修改服务端           | `apps/api/scripts/create-admin.mjs`，`apps/api/src/routes/auth.ts`、`routes/index.ts`、`routes/management.ts`、`services/auth.ts`（均位于 `apps/api/src`）                                                                                                                                                                                                                              |
| 修改前端             | `apps/web/src/api/auth.ts`、`api/management.ts`、`layouts/MainLayout.vue`、`router/guards.ts`、`router/index.ts`、`views/Login/login.vue`（均位于 `apps/web/src`）                                                                                                                                                                                                                      |
| 修改文档             | `README.md`、`docs/PROJECT.md`、`docs/ARCHITECTURE.md`、`docs/DEV_STATUS.md`、`docs/DECISIONS.md`、`docs/CHANGELOG.md`、`docs/modules/roles.md`                                                                                                                                                                                                                                         |
| 删除                 | `apps/web/src/views/System/User/user.vue`                                                                                                                                                                                                                                                                                                                                               |

## 相关文档

- [项目介绍](PROJECT.md)
- [技术架构](ARCHITECTURE.md)
- [功能变更记录](CHANGELOG.md)
