# Sealos 部署指南

本项目在 Sealos 上按一个一体化应用部署：Vite 前端会在镜像构建时打包成静态文件，Express 后端同时提供 `/api` 和前端页面。

## 1. 镜像

GitHub Actions 构建镜像：

```text
ghcr.io/windeer83/testsys:main
```

演示和快速部署可以使用 `:main`。如果以后要严格回滚，建议使用 Actions 生成的 `sha-*` 标签。

## 2. 数据库

继续使用 Sealos PostgreSQL 内网地址即可，例如：

```text
DATABASE_URL=postgresql://postgres:***@question-database-postgresql.ns-1cqo7ki6.svc:5432
```

不要把真实密码提交到 GitHub，只放到 Sealos 应用环境变量里。

本项目默认使用：

```text
DB_INIT_MODE=safe
```

安全初始化只会创建或补齐业务表、字段、索引和约束，不会执行会误删 Sealos 平台表的 `prisma db push`。

## 3. 应用配置

Sealos App Deploy / App Launchpad：

- 镜像：`ghcr.io/windeer83/testsys:main`
- 容器端口：`3000`
- 公网访问：开启
- 启动命令：留空，使用镜像默认 CMD

环境变量：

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

`JWT_SECRET` 同时用于普通用户登录和管理员 token。请使用足够长的随机字符串。

## 4. 上线检查

部署后检查：

- `https://你的域名/health` 返回 `{ "ok": true }`
- `https://你的域名/api` 返回 API 运行信息
- `https://你的域名/api/ready` 返回数据库就绪信息
- 首页可打开
- 普通用户可以注册 / 登录
- 管理员可以登录后台
- 管理后台可以导入题库 JSON
- 练习、测试、错题本可正常读写数据

如果练习页没有题目，先进入管理后台导入题库 JSON。

## 5. 常见问题

### Pod CrashLoopBackOff

优先看 Sealos 日志中的数据库连接错误，确认 `DATABASE_URL` 的 host、端口、用户名、密码和数据库名正确。

如果看到类似 `cannot drop table postgres_log` 的报错，说明仍在执行破坏性的 Prisma 同步。确认：

```text
DB_INIT_MODE=safe
```

并删除旧的：

```text
PRISMA_DB_PUSH=true
```

### 普通用户登录失败

确认已设置：

```text
JWT_SECRET=足够长的随机字符串
```

连续输错密码会触发短期限流，稍后再试即可。

### 管理后台无法登录

确认 Sealos 环境变量已设置：

```text
ADMIN_USERNAME=admin
ADMIN_PASSWORD=你的管理员密码
JWT_SECRET=足够长的随机字符串
```

### GHCR 镜像拉取失败

如果 GitHub Package 默认为 private，需要在 GitHub Packages 页面把 `testsys` 镜像设为 public，或在 Sealos 配置镜像拉取凭据。
