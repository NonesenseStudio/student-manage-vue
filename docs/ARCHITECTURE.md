# 技术架构

## 系统结构

前端位于 `apps/web`，使用 Vue 3、TypeScript、Vite、Naive UI、@vicons/ionicons5、Pinia、Vue Router 和 Axios。应用入口注册 Pinia 和路由，根组件配置 Naive UI 中文语言及主题；当前首页为基础占位页面。图标包已安装，尚无业务图标使用。Vite 和 TypeScript 均将 `@` 映射到 `apps/web/src`。

根组件根据路由的 `meta.layout` 包裹页面：`main` 为侧边栏和头部布局，`blank` 为全屏空白布局；未设置时默认使用 `main`。布局结构使用 Naive UI 的布局组件。首页使用 `main`，后续页面可配置 `meta: { layout: 'blank' }` 使用空白布局。

服务端位于 `apps/api`，入口为 `apps/api/src/index.ts`。Hono 运行于 Cloudflare Workers，API 路由统一挂载在 `/api`。`GET /api/health` 返回健康状态，`GET /api/captcha` 返回验证码 ID、SVG 图片和过期时间。验证码摘要和五分钟有效期保存在 D1，登录校验时原子消费验证码。Node.js 用于开发、构建和本地账号初始化。

Worker 同时提供前端构建产物及 API：`/api` 和 `/api/*` 优先进入 Worker，其余请求由静态资源处理，未匹配路径回退至单页应用。Vite 开发服务器将 `/api` 代理到本地 Worker（127.0.0.1:8787）。

D1 通过 Wrangler 的 `DB` 绑定接入。`0001_captchas.sql` 创建验证码表，`0002_users.sql` 创建账号、教师档案、学生档案、班级、任课关系和登录会话。教师和学生档案关联各自角色的账号，学生档案必须关联一个班级。班级持有可空且唯一的班主任引用，允许班级先建档，待管理员指定班主任。教师可以关联多个任课班级，任课关系独立于班主任指派。

前端在 `/login` 提交用户名、密码和验证码，登录响应包含 JWT，前端将其保存在当前标签页的 `sessionStorage`，存储不可用时仅保存在内存。Axios 对同源请求自动添加 `Authorization: Bearer <token>`，验证码请求除外；关闭标签页后需要重新登录。Pinia 保存当前用户，独立路由守卫通过 `GET /api/auth/me` 恢复登录状态，未登录时访问受保护页面会跳转到登录页。路由可通过 `meta.roles` 限制角色，未授权时显示 403；未知路径显示 404；会话探测因网络或服务错误失败时显示 500，并可重试原路径。错误页面无需会话探测，避免重定向循环。角色限制仅为前端导航控制，业务 API 仍须独立授权。主题支持跟随系统、浅色和深色，用户选择保存在本地，并同步到 Naive UI 和页面样式。

前端 `src/components/CrudListPage/` 提供配置驱动的查询栏、数据表、分页和增改表单；页面传入业务请求及字段、列和操作配置。组件不实现业务接口或权限，具体契约和示例见 [通用列表组件](modules/crud-list-page.md)。

管理员可通过 `/users` 和 `/roles` 页面管理用户及角色，页面复用通用列表组件并由 `src/api/management.ts` 适配接口；主导航和路由限制为管理员身份。角色模块细节见[角色模块记忆](modules/roles.md)。

Axios 请求拦截器为会话探测和验证码 GET 请求默认附加 `Cache-Control: no-cache`。响应拦截器将 HTTP、超时和网络错误转换为带状态码的 `ApiError`，通过应用的 Naive UI 消息组件提示。业务请求遇到 401 时清除当前用户并跳转登录。登录、会话探测和验证码请求可通过 `skipSessionRedirect` 自行处理 401，`silent` 将提示交给页面或后台调用。请求取消保留 Axios 的取消错误。

## 用户和角色管理

`0003_roles.sql` 新增角色表和用户角色关联表，为已有账号关联对应的内置角色。`users.role` 仍表示固定人员身份，独立权限角色可以多选；教师和学生账号可先创建，档案随后补充。

`/api/users/page` 和 `/api/roles/page` 使用 POST 分页查询，JSON 请求体包含数字 `page`、`pageSize` 及筛选条件，返回 `items`、`total`、`page`、`pageSize`。用户列表支持 `username`、身份 `role` 和 `disabled`（字符串 `0` 或 `1`）筛选，角色列表支持 `name` 筛选。`/api/users` 和 `/api/roles` 的 POST 用于新增，`/:id` 提供 GET 详情、PUT 更新和 DELETE 删除。接口校验登录会话，并暂时只允许管理员身份访问；未登录返回 401，非管理员返回 403。原 GET 列表接口已移除，调用方需切换至 POST 分页接口。

创建用户需要 `username`、`password`、身份 `role`，可选布尔 `disabled` 和角色 ID 数组 `roleIds`；未指定角色时关联对应内置角色。更新需要 `username`、布尔 `disabled` 和 `roleIds`，可选新 `password`；人员身份暂不可修改。用户详情包含关联角色，列表的 `disabled` 为 0 或 1。重置密码和停用会撤销该用户所有会话，不能停用或删除当前账号。删除账号会级联删除关联会话及师生档案，班主任等关联约束可能阻止删除。

角色新增和更新使用 `code`、`name`、`description`（新增时可省略），编码不区分大小写且唯一。内置角色不可删除或修改编码，被用户关联的角色不可删除。用户角色目前仅存储关联，不参与接口授权；菜单和操作权限仍待设计。

## 认证接口

| 接口                    | 行为                                                                                                                                                        |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/auth/login`  | 接收 JSON 字段 `username`、`password`、`captchaId`、`captcha`，返回 `{ user, token }`；JWT 有效期一小时。请求若携带旧 Bearer 令牌，新会话创建后撤销旧会话。 |
| `GET /api/auth/me`      | 从 `Authorization: Bearer <token>` 校验 JWT、D1 会话和账号状态，返回 `{ user }`。无效会话返回 401。                                                         |
| `POST /api/auth/logout` | 接收 JSON 请求及 Bearer 令牌，验证并撤销 D1 会话，返回 204；无效会话返回 401。                                                                              |

密码使用 PBKDF2-HMAC-SHA256、每次生成的随机盐以及独立的服务端密钥 `PASSWORD_PEPPER`。JWT 签名使用 `JWT_SECRET`。验证码按来源 IP 限流，登录按来源 IP 和用户名限流，均使用 Workers 限流绑定。账号停用状态在读取会话时检查。学生和教师资料操作及班主任指派权限将在业务 API 中实现。

用户与角色接口也使用 Bearer 令牌，不再接受旧 Cookie 会话；升级后原 Cookie 登录的用户需重新登录。令牌对同源脚本可读，部署时需防范跨站脚本并使用 HTTPS。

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
  scripts/                本地管理员初始化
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

正式环境的管理员开户方式、业务接口的角色授权和数据保护仍待完善。

## 相关文档

- [项目介绍](PROJECT.md)
- [开发状态](DEV_STATUS.md)
- [技术决策记录](DECISIONS.md)
