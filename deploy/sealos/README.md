# Sealos 部署指南

这个项目适合在 Sealos 部署为一个一体化应用：前端由 Vite 构建成静态文件，后端 Express 同时提供 `/api` 和前端页面。

## 1. 镜像

推送到 GitHub 后，GitHub Actions 会构建：

```text
ghcr.io/windeer83/testsys:main
ghcr.io/windeer83/testsys:sha-xxxxxxx
```

演示阶段可以用 `:main`；如果要可追溯回滚，优先使用 Actions 生成的 `sha-*` 标签。

## 2. 创建 PostgreSQL

在 Sealos 数据库里创建 PostgreSQL，记录：

- host
- port
- database
- username
- password

连接串格式：

```text
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432
```

Sealos 内网地址通常类似：

```text
postgresql://postgres:<password>@testsys-postgresql.ns-1cqo7ki6.svc:5432
```

不要把真实密码提交到 GitHub，只放到 Sealos 应用环境变量里。

注意：Sealos PostgreSQL 可能会在 `public` schema 中放置平台日志表，例如 `postgres_log`。所以本项目默认使用安全初始化 SQL，只补应用表，不会运行会删除外部表的 `prisma db push`。

## 3. 创建应用

在 Sealos App Deploy / App Launchpad 创建应用：

- 镜像：`ghcr.io/windeer83/testsys:main`
- 端口：`3000`
- 公网访问：开启
- 启动命令：留空，使用镜像默认 CMD
- 环境变量：参考 `env.app.example`

环境变量示例：

```text
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432
DB_INIT_MODE=safe
ADMIN_USERNAME=admin
ADMIN_PASSWORD=replace-with-a-strong-password
JWT_SECRET=replace-with-a-long-random-secret
CORS_ORIGIN=https://你的-sealos-公网域名
HOST=0.0.0.0
PORT=3000
```

第一次启动会自动执行安全初始化 SQL，只创建缺失的业务表和索引，不会删除已有表。

你可以直接使用 Sealos 给出的内网连接，例如：

```text
postgresql://postgres:密码@question-database-postgresql.ns-1cqo7ki6.svc:5432
```

应用启动时会自动按 PostgreSQL 默认规则连接 `postgres` 数据库，和你现在日志里显示的一致。

如果你未来要部署到一个全新的隔离 schema，可以额外设置 `DB_SCHEMA=testsys`；但如果要读取当前已有数据，不要设置 `DB_SCHEMA`。

## 4. 验收

上线后检查：

- `https://你的域名/health` 返回 `{ "ok": true }`
- `https://你的域名/api` 返回 API 运行信息
- 首页可以打开
- 练习页可以拉取题目
- 管理后台可以登录
- 管理后台可以导入 `电力交易官方_题库_001-100.json`

如果练习页没有题目，先进入管理后台导入题库 JSON。

## 5. 常见问题

### 应用启动失败

优先看 Sealos 日志里的 `DATABASE_URL` 连接错误，确认数据库 host、端口、用户名、密码和库名都正确。

### 前端能打开但 API 报错

一体化镜像下前端默认请求 `/api`，通常不用额外配置前端 API 地址。检查后端日志和数据库连接即可。

### 管理后台无法登录

确认 Sealos 应用环境变量里已设置：

```text
ADMIN_USERNAME=admin
ADMIN_PASSWORD=你的密码
JWT_SECRET=长随机字符串
```

### GHCR 镜像拉取失败

如果 GitHub Package 默认是 private，需要在 GitHub 仓库的 Packages 页面把 `testsys` 镜像改为 public，或在 Sealos 配置镜像拉取凭据。
