# 学生信息管理系统

一个用于个人项目展示的学生信息管理系统，采用 Vue 3 构建前端，使用 Hono 和 Cloudflare Workers 提供服务，并选用 Cloudflare D1 作为数据库。

项目目前处于初始化阶段：前后端基础配置已完成，首页仍为默认示例页面。学生信息管理、数据库表结构、认证授权和业务接口尚未实现。

## 技术栈

- 前端：Vue 3、TypeScript、Vite、Naive UI、Pinia、Vue Router、`@vicons/ionicons5`
- 后端：Hono、Cloudflare Workers
- 数据库：Cloudflare D1
- 包管理：pnpm

## 目录结构

```text
apps/
  web/                  Vue 前端应用
  api/                  Hono Worker 应用
    src/index.ts        Worker 入口
    wrangler.jsonc      Worker、静态资源和 D1 配置
docs/                   项目文档
package.json            根目录运行脚本
```

## 本地开发

### 环境要求

需要安装 Node.js 和 pnpm。当前已验证的版本为 Node.js 24.21.0 和 pnpm 12.26.0；项目尚未声明完整的 Node.js 支持范围。

### 安装与构建

在项目根目录依次执行：

```bash
pnpm install --frozen-lockfile
pnpm --dir apps/web install --frozen-lockfile
pnpm --dir apps/api install --frozen-lockfile
pnpm build
```

前端和后端分别维护依赖及锁文件。`pnpm build` 会构建前端并检查前后端 TypeScript 类型；首次启动 Worker 前需要先构建前端，以生成静态资源目录。

### 启动服务

在项目根目录打开两个终端，分别执行：

```bash
# 终端一：启动本地 Worker 和 D1
pnpm dev
```

```bash
# 终端二：启动前端开发服务器
pnpm --dir apps/web dev
```

访问 Vite 终端输出的地址进行前端开发。Vite 将 `/api` 请求代理到本地 Worker（`127.0.0.1:8787`）；访问 `/api/health` 应返回 `{"ok":true}`。也可以访问 Wrangler 输出的地址，查看构建后的前端。

本地 D1 数据保存在 `apps/api/.wrangler/`，不会自动写入远程数据库。当前尚无业务数据表或数据库迁移。

## Cloudflare 部署准备

Worker 同时提供前端静态文件和 `/api` 路由。部署前需要准备 Cloudflare 账号及 D1 数据库，并将 `apps/api/wrangler.jsonc` 中的 `database_name` 和 `database_id` 更新为实际值。配置中的全零 ID 仅用于本地开发。

配置完成后，在项目根目录执行：

```bash
pnpm build
pnpm --dir apps/api exec wrangler deploy
```

项目尚未完成正式部署，业务数据模型、访问控制和数据保护方案仍待设计。

## 常用命令

| 命令 | 用途 |
| --- | --- |
| `pnpm dev` | 启动本地 Worker |
| `pnpm --dir apps/web dev` | 启动前端开发服务器 |
| `pnpm build` | 构建前端并检查前后端类型 |
| `pnpm check` | 检查后端 TypeScript 类型 |

根目录的 `pnpm test` 目前是返回失败的占位命令，项目尚无业务自动化测试。

## 项目文档

- [项目介绍](docs/PROJECT.md)
- [技术架构](docs/ARCHITECTURE.md)
- [开发状态](docs/DEV_STATUS.md)
- [技术决策](docs/DECISIONS.md)
- [变更记录](docs/CHANGELOG.md)
- [项目开发指引](AGENTS.md)

## 许可证

本项目采用 [MIT License](LICENSE)。
