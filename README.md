# 在线刷题系统

这是一个前后端一体化部署的在线刷题系统，支持普通用户登录、匿名练习、模拟测试、错题复习和题库管理。生产环境由一个 Docker 镜像同时提供 API 和前端页面。

## 功能

- 普通用户注册 / 登录，支持不同设备使用同一账号继续刷题。
- 未登录时可匿名练习，注册账号时可绑定当前设备记录。
- 练习模式支持题量、题型、分类、知识点、错题专项、待复习专项。
- 模拟测试支持题量、单选 / 多选比例、分类和知识点筛选。
- 错题本支持未掌握、复习中、已掌握状态流转。
- 管理后台支持题库 CRUD、启停用、搜索筛选、JSON 导入导出和批量删除。
- Sealos 安全部署，默认使用幂等 SQL 初始化，不执行破坏性的 `prisma db push`。

## 技术栈

- 前端：React、Vite、TypeScript、Tailwind CSS、React Router、Axios
- 后端：Node.js、Express、TypeScript、Prisma
- 数据库：PostgreSQL
- 部署：Docker、Sealos、GitHub Actions、GHCR

## 目录结构

```text
backend/                 后端 API、Prisma schema、安全初始化 SQL
frontend/                前端页面与组件
deploy/sealos/           Sealos 部署说明和环境变量模板
docs/upgrade-plan.md     升级执行文档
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

默认地址：

- 前端：`http://localhost:5173`
- 后端：`http://localhost:3000`
- 健康检查：`http://localhost:3000/health`
- 就绪检查：`http://localhost:3000/api/ready`

## 环境变量

后端参考 [backend/.env.example](backend/.env.example)：

```env
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432
DB_INIT_MODE=safe
ADMIN_USERNAME=admin
ADMIN_PASSWORD=replace-with-a-strong-password
JWT_SECRET=replace-with-a-long-random-secret
USER_JWT_SECRET=
CORS_ORIGIN=http://localhost:5173
HOST=0.0.0.0
PORT=3000
```

`USER_JWT_SECRET` 可选；不填时普通用户登录也使用 `JWT_SECRET`。

前端参考 [frontend/.env.example](frontend/.env.example)：

```env
VITE_API_BASE_URL=http://127.0.0.1:3000/api
```

生产一体化镜像中通常使用 `/api`。

## Docker

```bash
docker build -t testsys .
docker run --rm -p 3000:3000 --env-file backend/.env testsys
```

容器启动时默认执行：

```bash
npx prisma db execute --file prisma/init.sql --url "$DATABASE_URL"
```

该 SQL 只会创建或补齐业务表、字段、索引和约束，不会删除 Sealos PostgreSQL 里的平台表或其他已有表。

## Sealos 部署

详见 [deploy/sealos/README.md](deploy/sealos/README.md)。

推荐配置：

- 镜像：`ghcr.io/windeer83/testsys:main`
- 端口：`3000`
- 公网访问：开启
- 环境变量：复制 `deploy/sealos/env.app.example` 并替换真实值

保留：

```env
DB_INIT_MODE=safe
```

删除旧的：

```env
PRISMA_DB_PUSH=true
```

## 常用接口

- `GET /health`
- `GET /api/ready`
- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/questions`
- `GET /api/questions/filters`
- `GET /api/practice/random`
- `POST /api/practice/submit`
- `GET /api/test/random`
- `POST /api/test/submit`
- `GET /api/wrong-questions`
- `PATCH /api/wrong-questions/:id/status`
- `GET /api/statistics/summary`
- `POST /api/admin-auth/login`
- `GET /api/admin/questions`
- `POST /api/admin/questions/validate-import`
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
      "category": "分类",
      "enabled": true
    }
  ]
}
```
