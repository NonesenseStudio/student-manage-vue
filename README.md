# 学生信息管理系统

一个用于个人项目展示的学生信息管理系统，采用 Vue 3 构建前端，使用 Hono 和 Cloudflare Workers 提供服务，并选用 Cloudflare D1 作为数据库。

项目已实现账号登录、统一用户管理、班级升年级及毕业归档，以及基于权限标识的菜单和操作授权。管理员可管理任课、课表、考试及成绩，师生首页提供个人课表，学生可查本人已发布的成绩。升级前请阅读[迁移说明](docs/modules/school-upgrade.md)。

## 技术栈

- 前端：Vue 3、TypeScript、Vite、Naive UI、Pinia、Vue Router、Axios、`@vicons/ionicons5`
- 后端：Hono、Cloudflare Workers
- 数据库：Cloudflare D1
- 包管理：pnpm

## 目录结构

```text
apps/
  web/                  Vue 前端应用
    src/api/            Axios 客户端和业务接口
  api/                  Hono Worker 应用
    src/index.ts        Worker 入口
    src/routes/         API 路由和 HTTP 请求处理
    src/services/       认证、密码和验证码服务
    src/types/          Worker 绑定类型
    migrations/         D1 迁移
    scripts/            部署端管理员开户和恢复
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

### 初始化本地登录账号

```powershell
pnpm --dir apps/api exec wrangler d1 migrations apply DB --local
pnpm --dir apps/api create-admin
```

脚本将创建用户名为 `admin` 的本地管理员，随机生成的密码会显示在终端。可以用 `pnpm --dir apps/api create-admin 你的用户名` 指定其他用户名。如果 `apps/api/.dev.vars` 尚未创建，脚本会生成独立的 JWT 签名密钥和密码密钥。重启正在运行的 Worker 后，新配置会生效。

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

访问 `/login`，使用初始化时终端显示的账号、密码和页面验证码登录。新管理员或重置密码后的账号需先修改临时密码。管理员可先创建班级，再从用户管理页录入教师和学生。班级按三年制初中展示，切换当前学年后自动更新年级。本地 D1 数据保存在 `apps/api/.wrangler/`，不会自动写入远程数据库。

更新代码后，如果登录报错提示缺少 `must_change_password` 等数据库字段，请在项目根目录重新执行 `pnpm --dir apps/api exec wrangler d1 migrations apply DB --local`，应用尚未执行的本地迁移，再重新获取验证码并登录。

## Cloudflare 部署准备

Worker 同时提供前端静态文件和 `/api` 路由。部署前需要准备 Cloudflare 账号及 D1 数据库，将 `apps/api/wrangler.jsonc` 中的 `database_name` 和 `database_id` 更新为实际值，并为 Worker 分别配置随机的 `JWT_SECRET` 和 `PASSWORD_PEPPER`。

配置完成后，在项目根目录执行：

```bash
pnpm build
pnpm --dir apps/api exec wrangler d1 migrations apply DB --remote
pnpm --dir apps/api exec wrangler deploy
```

远程管理员开户、密码重置和交接命令见[部署准备](docs/ARCHITECTURE.md#部署准备)。项目尚未完成正式部署，远程流程、目标 Workers 套餐和数据保护方案待验证。

## 常用命令

| 命令                               | 用途                         |
| ---------------------------------- | ---------------------------- |
| `pnpm dev`                         | 启动本地 Worker              |
| `pnpm --dir apps/web dev`          | 启动前端开发服务器           |
| `pnpm build`                       | 构建前端并检查前后端类型     |
| `pnpm check`                       | 检查后端 TypeScript 类型     |
| `pnpm --dir apps/api create-admin` | 新建本地管理员并生成随机密码 |

根目录执行 `pnpm test`，使用 Node.js 24 的内置测试运行器和 SQLite，在隔离数据上运行 Hono 接口回归测试。

## 项目文档

- [项目介绍](docs/PROJECT.md)
- [技术架构](docs/ARCHITECTURE.md)
- [开发状态](docs/DEV_STATUS.md)
- [技术决策](docs/DECISIONS.md)
- [变更记录](docs/CHANGELOG.md)
- [项目开发指引](AGENTS.md)

## 许可证

本项目采用 [MIT License](LICENSE)。
