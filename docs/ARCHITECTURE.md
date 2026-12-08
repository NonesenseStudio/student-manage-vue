# 技术架构

## 系统结构

前端位于 `apps/web`，使用 Vue 3、TypeScript、Vite、Naive UI、@vicons/ionicons5、Pinia 和 Vue Router。应用入口注册 Pinia 和路由，根组件配置 Naive UI 中文语言；当前首页仍是 Vite 默认示例。图标包已安装，尚无业务图标使用。

服务端位于 `apps/api`，入口为 `apps/api/src/index.ts`。Hono 运行于 Cloudflare Workers，当前仅提供 `GET /api/health`，返回 `{"ok":true}`。Node.js 用于开发和构建，不是线上服务端运行时。

Worker 同时提供前端构建产物及 API：`/api` 和 `/api/*` 优先进入 Worker，其余请求由静态资源处理，未匹配路径回退至单页应用。Vite 开发服务器将 `/api` 代理到本地 Worker（127.0.0.1:8787）。

D1 通过 Wrangler 的 `DB` 绑定接入，当前数据库 ID 仅供本地开发；没有业务表、迁移或数据库查询接口。

## 代码目录

```text
apps/web/                 Vue 前端应用
  src/main.ts             应用入口和插件注册
  src/router/index.ts     前端路由
  src/App.vue             根组件与 Naive UI 配置
apps/api/                 Hono Worker 应用及独立依赖
  src/index.ts            Worker 入口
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
```

根目录的 `pnpm build` 构建前端并检查 Worker 类型。首次启动 Worker 前需先构建前端，以便静态资源目录存在。使用两个终端分别运行：

后端的 `pnpm-workspace.yaml` 允许 `esbuild` 和 `workerd` 的安装脚本运行，以支持 pnpm 12 安装 Worker 依赖。

```powershell
# 终端一：本地 Worker 和 D1
pnpm dev

# 终端二：前端开发服务器
pnpm --dir apps/web dev
```

访问 Vite 输出的地址进行前端开发，`/api/health` 可用于检查代理和 Worker；也可访问 Wrangler 输出的地址验证构建后的静态文件。D1 本地数据由 Wrangler 保存在 `apps/api/.wrangler/`，不会自动写入远程数据库。此前根目录 `.wrangler/` 中的本地数据不会自动迁移。根目录 `pnpm test` 仍是失败占位脚本，并非自动化测试。

## 部署准备

`apps/api/wrangler.jsonc` 中的全零数据库 ID 仅用于本地开发，并不代表真实 D1 数据库。部署前需在 Cloudflare 创建或选择 D1 数据库，将 `database_name` 和 `database_id` 替换为实际值，并配置 Worker 的 Cloudflare 账号权限；然后在根目录先执行 `pnpm build`，再使用 `pnpm --dir apps/api exec wrangler deploy`。不要使用占位 ID 部署。本次未创建云端资源或执行部署。

学生数据模型、业务接口、认证授权、数据保护和正式部署环境仍待设计。

## 相关文档

- [项目介绍](PROJECT.md)
- [开发状态](DEV_STATUS.md)
- [技术决策记录](DECISIONS.md)
