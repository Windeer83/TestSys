# 在线刷题系统

这是一个面向匿名练习场景的在线刷题系统，支持刷题练习、模拟测试、错题复盘、学习统计和题库管理。项目采用前后端分离开发，生产部署时由一个 Docker 镜像同时提供 API 和前端静态页面。

## 功能

- 匿名用户练习与答题记录
- 随机练习、知识点筛选、交卷统计
- 错题本复盘与错题删除
- 模拟测试与测试历史
- 学习统计概览
- 管理后台登录
- 题库 CRUD、JSON 导入和导出

## 技术栈

- 前端：React、Vite、TypeScript、Tailwind CSS、React Router、Axios
- 后端：Node.js、Express、TypeScript、Prisma
- 数据库：PostgreSQL
- 部署：Docker、Sealos

## 目录结构

```text
backend/                 后端 API、Prisma schema
frontend/                前端页面与组件
deploy/sealos/           Sealos 部署说明和环境变量模板
Dockerfile               一体化生产镜像
entrypoint.sh            容器启动脚本
电力交易官方_题库_001-100.json  示例题库
```

## 本地开发

后端：

```bash
cd backend
cp .env.example .env
npm install
npm run prisma:generate
npm run dev
```

前端：

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

本地默认地址：

- 前端：http://localhost:5173
- 后端：http://localhost:3000
- 健康检查：http://localhost:3000/health

## 环境变量

后端参考 [backend/.env.example](backend/.env.example)：

```env
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432
DB_INIT_MODE=safe
ADMIN_USERNAME=admin
ADMIN_PASSWORD=replace-with-a-strong-password
JWT_SECRET=replace-with-a-long-random-secret
CORS_ORIGIN=http://localhost:5173
HOST=0.0.0.0
PORT=3000
```

前端参考 [frontend/.env.example](frontend/.env.example)：

```env
VITE_API_BASE_URL=http://127.0.0.1:3000/api
```

生产 Docker 镜像会把前端构建为静态资源，并由后端同端口托管，所以生产环境通常使用：

```env
VITE_API_BASE_URL=/api
```

## Docker

```bash
docker build -t testsys .
docker run --rm -p 3000:3000 --env-file backend/.env testsys
```

容器启动时默认会执行安全初始化 SQL：

```bash
npx prisma db execute --file prisma/init.sql --url "$DATABASE_URL"
```

它只会 `CREATE TABLE IF NOT EXISTS`，不会删除 Sealos PostgreSQL 里已有的表或数据。需要关闭时可设置：

```env
DB_INIT_MODE=none
```

## Sealos 部署

详见 [deploy/sealos/README.md](deploy/sealos/README.md)。

推荐部署一个应用：

- 镜像：`ghcr.io/windeer83/testsys:main`
- 端口：`3000`
- 公网访问：开启
- 环境变量：复制 `deploy/sealos/env.app.example` 并替换真实值

Sealos PostgreSQL 的 `public` schema 里可能有平台自带表，例如 `postgres_log`。部署时不要使用 `prisma db push`，保持安全初始化模式即可：

```env
DATABASE_URL=postgresql://postgres:密码@question-database-postgresql.ns-1cqo7ki6.svc:5432
DB_INIT_MODE=safe
```

GitHub Actions 会在推送到 `main` 后自动构建并推送 GHCR 镜像。

## 常用接口

- `GET /health`
- `GET /api/questions`
- `GET /api/practice/random?count=5`
- `POST /api/practice/submit`
- `GET /api/wrong-questions`
- `GET /api/statistics/summary`
- `POST /api/admin-auth/login`
- `GET /api/admin/questions`
- `POST /api/admin/questions/import`
- `GET /api/admin/questions/export`

## 题库导入格式

支持 `{ "questions": [] }` 或直接数组：

```json
{
  "questions": [
    {
      "id": "q1",
      "stem": "题干",
      "type": "single",
      "options": [
        { "id": "A", "text": "选项A" },
        { "id": "B", "text": "选项B" }
      ],
      "answer": ["A"],
      "knowledgePoint": "知识点",
      "enabled": true
    }
  ]
}
```
