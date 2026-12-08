# 技术决策记录

## 001：前端基础技术栈

**状态：已采纳**

项目采用 Vue 3、Naive UI、@vicons/ionicons5、Pinia 和 Vue Router。根据项目需求完成依赖安装与基础注册；业务组件、状态和路由随实际需求增加。没有记录其他备选方案的比较。

## 002：Cloudflare Workers、Hono 与 D1

**状态：已采纳**

按照项目部署和数据库要求，服务端位于 `apps/api`，采用 Hono 并运行在 Cloudflare Workers，数据库采用 D1。单个 Worker 同时提供前端静态资源和 `/api` 路由，减少初始化阶段的部署单元；本地 Vite 通过代理访问 Worker。

D1 使用 `DB` 绑定，本地配置使用占位数据库 ID。真实数据库需在部署前创建或选定并填入配置。数据模型、迁移、认证授权及业务 API 留待需求明确后设计。未记录其他备选方案的比较。

## 相关文档

- [技术架构](ARCHITECTURE.md)
- [开发状态](DEV_STATUS.md)
