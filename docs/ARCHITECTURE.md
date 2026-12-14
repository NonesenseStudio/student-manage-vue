# 技术架构

## 系统结构

前端位于 `apps/web`，使用 Vue 3、TypeScript、Vite、Naive UI、@vicons/ionicons5、Pinia、Vue Router 和 Axios。应用入口注册 Pinia 和路由，根组件配置 Naive UI 中文语言及主题；有科目查看权限的管理员可在首页查看基础统计和班级待办。侧栏和菜单表单使用 Ionicons；菜单表单按图标英文名称搜索并分页选择，已有图标名称保持兼容。Vite 和 TypeScript 均将 `@` 映射到 `apps/web/src`。

Vite 构建时从 Ionicons 的导出目录生成图标名称列表，并按名称首字母分组加载图标组件。侧栏和图标选择器共用分组，避免显示少量图标时加载整个图标包；名称搜索仍覆盖完整目录。开发服务器不预优化 Ionicons，避免按需发现分组内的图标时反复重新优化并刷新页面；开发环境通过虚拟模块提供各图标，避免 `FingerPrint.js` 组件文件名被浏览器隐私过滤规则误判。

根组件根据路由的 `meta.layout` 包裹页面：`main` 为侧边栏和头部布局，`blank` 为全屏空白布局；未设置时默认使用 `main`。布局结构使用 Naive UI 的布局组件；主布局右上角用户菜单提供个人中心、修改密码、系统设置和退出登录，颜色模式可在系统设置中调整。个人中心通过 `GET /api/profile` 读取当前账号及其姓名、所属班级或任课和班主任班级，不依赖用户管理权限。首页使用 `main`，后续页面可配置 `meta: { layout: 'blank' }` 使用空白布局。

服务端位于 `apps/api`，入口为 `apps/api/src/index.ts`。Hono 运行于 Cloudflare Workers，API 路由统一挂载在 `/api`。`GET /api/health` 返回健康状态，`GET /api/captcha` 返回验证码 ID、SVG 图片和过期时间。验证码摘要和五分钟有效期保存在 D1，登录校验时原子消费验证码。Node.js 用于开发、构建和本地账号初始化。

Worker 同时提供前端构建产物及 API：`/api` 和 `/api/*` 优先进入 Worker，其余请求由静态资源处理，未匹配路径回退至单页应用。Vite 开发服务器将 `/api` 代理到本地 Worker（127.0.0.1:8787）。

D1 通过 Wrangler 的 `DB` 绑定接入。`0001_captchas.sql` 创建验证码表，`0002_users.sql` 创建账号、教师档案、学生档案、班级、任课关系和登录会话。教师和学生档案关联各自角色的账号，学生档案必须关联一个班级。班级持有可空且唯一的班主任引用，允许班级先建档，待管理员指定班主任。教师可以关联多个任课班级，任课关系独立于班主任指派。

前端在 `/login` 提交用户名、密码和验证码，登录响应包含 JWT，前端将其保存在当前标签页的 `sessionStorage`，存储不可用时仅保存在内存。Axios 对同源请求自动添加 `Authorization: Bearer <token>`，验证码请求除外；关闭标签页后需要重新登录。Pinia 保存当前用户，独立路由守卫通过 `GET /api/auth/me` 恢复登录状态，未登录时访问受保护页面会跳转到登录页。路由可通过 `meta.roles` 限制角色，未授权时显示 403；未知路径显示 404；会话探测因网络或服务错误失败时显示 500，并可重试原路径。错误页面无需会话探测，避免重定向循环。角色限制仅为前端导航控制，业务 API 仍须独立授权。主题支持跟随系统、浅色和深色，用户选择保存在本地，并同步到 Naive UI 和页面样式。

前端 `src/components/CrudListPage/` 提供配置驱动的查询栏、数据表、分页和增改表单；页面传入业务请求及字段、列和操作配置。组件不实现业务接口或权限，具体契约和示例见 [通用列表组件](modules/crud-list-page.md)。

管理员通过用户、班级、角色和菜单页面处理各自的业务，列表和表单复用通用组件。班主任通过「本班学生」查看和修改本班学生姓名。角色模块细节见[角色模块记忆](modules/roles.md)。

Axios 请求拦截器为会话探测和验证码 GET 请求默认附加 `Cache-Control: no-cache`。响应拦截器将 HTTP、超时和网络错误转换为带状态码的 `ApiError`，通过应用的 Naive UI 消息组件提示。业务请求遇到 401 时清除当前用户并跳转登录。登录、会话探测和验证码请求可通过 `skipSessionRedirect` 自行处理 401，`silent` 将提示交给页面或后台调用。请求取消保留 Axios 的取消错误。

## 教学、考试和操作审计

迁移 `0010_school.sql` 延续原科目入口，增加任课管理、课程表、考试安排、成绩录入及操作日志。具体权限与兼容性见[升级说明](modules/school-upgrade.md)。

- `/api/teaching/subjects` 查询科目，`/assignment`、`/timetable` 在同一路由前缀下按学年、学期和班级加载。教师行配置按教师读取任课，批量写入校验教师任课版本，保留未变化的 ID。课表按周一至周五每天八节组织，检查教师和班级冲突，已归档班级禁止调整。
- `/api/exams/exam` 提供考试设置，`/api/exams/score` 提供录入筛选数据。考试开始后按科目生成名单，`GET /api/exams/scores` 从名单查询，`PUT` 使用单条批量写入及版本校验，任一行失败则全部回滚。无成绩记录表示未录入，已保存的空分数表示缺考，零分单独保留。
- `/api/profile/school` 根据登录身份及账号查询学生所在班课表或教师本人课表，仅学生可查自己的已发布和已归档成绩。全校考试、成绩及日志接口要求管理员身份和对应权限。
- `services/audit.ts` 在同一 D1 批次内写入操作者、执行业务写入并清除操作者。触发器记录成绩、考试状态、账号停用与重置、转班、任课、学年、归档、班主任和授权等变更。导出请求单独记录。管理员通过 `/api/exams/audit` 分页查看。日志不包含密码或令牌，无法替代数据库备份。

## 师生开户及班级管理

教师和学生通过「用户管理」和 `/api/users` 统一建档。新增请求包括身份、姓名和登录名，登录名分别作为工号或学号，必须为 1 至 64 位数字；已有账号的登录名保持不变。学生需选择所属班级，教师可选择附加角色，任课在开户后按学年、学期、科目分配。新账号、档案和关联由 D1 批量事务写入，账号默认启用并返回一次性显示的临时密码。能开通的身份为教师和学生，管理员由部署命令开通。缺少档案的旧账号可通过编辑补全。

`POST /api/users/page` 支持分页，并按姓名或登录名、身份、班级和账号状态筛选。用户页通过左侧班级切换右侧列表，筛选匹配学生归属、教师任课或班主任关系。选中在用班级后，新增学生默认归属该班。归档班级可查看成员。`GET /:id` 读取档案和账号状态，`PUT /:id` 编辑姓名、账号状态和班级关系，`POST /:id/reset-password` 生成临时密码。账号 ID 和开户身份固定，转班保留学生账号。

`0004_account_passwords.sql` 为账号增加首次改密标记，并在密码变化或账号被停用时撤销当前会话。首次登录使用临时密码时，业务接口提示先修改临时密码。改密成功后使用新密码重新登录。已有账号在迁移时保留密码、状态和档案。

`0006_school_year_and_permissions.sql` 为班级增加入学年份、班号、归档学年及原班主任引用。在三年制初中演示中，按当前学年与入学年份的差值显示七、八、九年级。管理员通过 `PUT /api/classes/school-year` 切换学年，班级 ID、成员和账号保持原状。旧班级保留名称、成员和指派，可在「待补全年级」中补录入学年份与班号。

切换至入学后的第四学年时，未归档班级列入「待归档」。管理员确认后，`POST /api/classes/:id/archive` 保留师生档案、任课关系和原班主任，结束当前班主任指派。归档班级不能作为新加入或转入的目标。学生的账号状态独立维护。批量归档使用 `/api/classes/archive-batch`，核对当前学年和所有待归档班级。`/api/class-students` 每次查询或编辑都约束到当前班主任负责的未归档班级。

## 菜单和权限

`0005_menus.sql` 初始化目录和页面，`0007_role_menus_and_buttons.sql` 增加按钮类型和默认操作记录。管理员通过 `/api/menus` 列出和新增菜单，通过 `PUT /:id` 和 `DELETE /:id` 编辑和删除。页面配置 Vue Router 的 `name`、`path`、`component` 和 `meta.layout`，并支持图标、排序、启用和隐藏。按钮挂在页面下，名称、排序、启用和权限标识存入 D1，同一页面内的按钮权限标识唯一。按钮参与授权，导航仅包含目录和页面。菜单管理入口及恢复配置所需的按钮为固定记录。

Vite 自动发现 `src/views/System` 和 `src/views/Teacher` 中的页面组件，表单可直接选择文件路径。登录页、首次改密页及错误页使用静态路由。已实现页面绑定 `shared/permissions.ts` 中的权限标识。菜单保存对应标识，服务端校验标识与组件一致。暂未注册权限的可选组件由管理员访问。迁移将旧师生组件入口指向统一用户页，并隐藏重复的预置入口。

`GET /api/navigation` 按已授权的菜单 ID 返回可访问的启用菜单以及无权访问的启用路径。同一页面组件有多个菜单入口时，按入口单独授权。前端动态注册页面并按有效权限标识显示按钮。隐藏目录或页面只影响侧栏，停用目录、页面或按钮会使对应记录及下级记录的授权失效。访问无权进入的已启用地址显示 403，访问停用、未知或构建中缺失组件的地址显示 404。业务接口按对应权限标识和数据范围独立授权。

`GET /api/menus/tree` 供具有菜单列表或角色列表权限的账号查询完整菜单树，包含停用和隐藏的菜单；菜单管理页按层级展示，加载后自动展开各级目录并允许手动折叠。导航接口同时返回可访问菜单的平铺列表和树，分别用于动态路由注册和侧栏展示，同级菜单按排序、名称和 ID 排列。

角色编辑从 `/api/menus/tree` 读取菜单树，`/api/roles` 使用 `menuIds` 保存勾选。`role_menus` 关联角色和菜单 ID。页面入口与按钮操作可以分别勾选。角色可配置任意菜单及按钮权限；账号的有效权限由对应身份的内置角色及已分配的自定义角色合并。本班学生接口仍按班主任关系限制数据范围。历史跨身份的内置角色关联不会授予权限。迁移 0008 将原本由身份直接授予的系统权限写入管理员角色；后续新增菜单也需配置角色授权。内置角色编码固定，被账号引用的角色无法删除。

## 认证接口

| 接口                      | 行为                                                                                                                                                        |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/auth/login`    | 接收 JSON 字段 `username`、`password`、`captchaId`、`captcha`，返回 `{ user, token }`；JWT 有效期一小时。请求若携带旧 Bearer 令牌，新会话创建后撤销旧会话。 |
| `GET /api/auth/me`        | 从 `Authorization: Bearer <token>` 校验 JWT、D1 会话和账号状态，返回 `{ user }`。无效会话返回 401。                                                         |
| `POST /api/auth/logout`   | 接收 JSON 请求及 Bearer 令牌，验证并撤销 D1 会话，返回 204；无效会话返回 401。                                                                              |
| `POST /api/auth/password` | 接收当前密码 `currentPassword` 和新密码 `password`，验证后清除首次改密标记、撤销现有会话，返回 204。                                                        |

密码使用 PBKDF2-HMAC-SHA256、每次生成的随机盐以及独立的服务端密钥 `PASSWORD_PEPPER`。JWT 签名使用 `JWT_SECRET`。验证码按来源 IP 限流，登录按来源 IP 和用户名限流，改密按账号限流。会话读取会检查账号是否启用。

登录和会话探测返回 `user.permissions`，供菜单和按钮显示使用。每次业务请求按 D1 中的当前关联计算授权。

档案、角色和菜单接口使用 Bearer 令牌。令牌对同源脚本可读，部署时需防范跨站脚本并使用 HTTPS。

## 代码目录

```text
apps/web/                 Vue 前端应用
  src/main.ts             应用入口和插件注册
  src/api/                Axios 实例、认证和验证码接口
  src/router/index.ts     前端路由
  src/router/guards.ts    登录状态及路由权限检查
  src/views/ErrorView.vue 403、404 和 500 错误页面
  src/App.vue             根组件与 Naive UI 配置
  src/layouts/            主布局和全屏空白布局
apps/api/                 Hono Worker 应用及独立依赖
  src/index.ts            Worker 入口
  src/routes/             API 路由与 HTTP 请求处理
  src/services/           登录会话、密码和验证码服务
  src/types/              Worker 资源绑定类型
  migrations/             D1 数据库迁移
  scripts/                部署端管理员开户和恢复
  wrangler.jsonc          Worker、静态资源及 D1 绑定配置
  tsconfig.json           Worker 类型检查配置
docs/                     项目文档
```

## 本地运行与验证

需要 Node.js 和 pnpm；当前环境使用 Node.js 24.21.0、pnpm 12.26.0。前端和后端各有独立依赖和锁文件，在仓库根目录执行：

```powershell
pnpm install --frozen-lockfile
pnpm --dir apps/web install --frozen-lockfile
pnpm --dir apps/api install --frozen-lockfile
pnpm build
pnpm --dir apps/api exec wrangler d1 migrations apply student-manage --local
pnpm --dir apps/api create-admin
```

根目录的 `pnpm build` 构建前端并检查 Worker 类型。首次启动 Worker 前需先构建前端，以便静态资源目录存在。`create-admin` 在本地 D1 创建管理员并生成随机密码，缺少 `apps/api/.dev.vars` 时会生成两个本地密钥。已有文件和账号保留原值。使用两个终端分别运行以下命令。

后端的 `pnpm-workspace.yaml` 允许 `esbuild` 和 `workerd` 的安装脚本运行，以支持 pnpm 12 安装 Worker 依赖。

```powershell
# 终端一：本地 Worker 和 D1
pnpm dev

# 终端二：前端开发服务器
pnpm --dir apps/web dev
```

访问 Vite 输出的地址进行前端开发，`/api/health` 可用于检查代理和 Worker；也可访问 Wrangler 输出的地址验证构建后的静态文件。D1 本地数据由 Wrangler 保存在 `apps/api/.wrangler/`，不会自动写入远程数据库。此前根目录 `.wrangler/` 中的本地数据不会自动迁移。根目录 `pnpm test` 仍是失败占位脚本，并非自动化测试。

## 部署准备

`apps/api/wrangler.jsonc` 中的 D1 配置标记为本地开发用途。部署前需确认真实数据库名称和 ID、Cloudflare 账号权限，在对应远程数据库应用迁移，为 Worker 配置独立的 `JWT_SECRET` 与 `PASSWORD_PEPPER`，并验证登录在目标套餐的运行耗时。

部署负责人在部署配置和迁移就绪后使用同一个命令管理具名管理员。远程模式需要 Wrangler 的 D1 写权限，并通过进程环境提供与 Worker 一致的 `PASSWORD_PEPPER`。

```powershell
pnpm --dir apps/api create-admin <管理员登录名> --remote
pnpm --dir apps/api create-admin <管理员登录名> --remote --reset-password
pnpm --dir apps/api create-admin <原管理员登录名> --remote --disable
```

使用其他 Wrangler 配置文件时传入 `--config`。开户可重复运行，已存在的管理员密码保留。交接时先创建接任账号并验证登录，再停用原账号。命令会保留至少一个启用的管理员。真实 Cloudflare 环境的命令验证和数据保护仍待完成。

## 相关文档

- [项目介绍](PROJECT.md)
- [开发状态](DEV_STATUS.md)
- [技术决策记录](DECISIONS.md)
