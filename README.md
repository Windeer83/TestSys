# 电力交易与碳管理练习册

公网地址：**https://kgygjwxiowlc.sealoshzh.site**。

参考党课练习册升级，采用 Node.js 24 + React + SQLite。一个应用同时提供网页、账号接口和学习记录存储，无需单独创建数据库。

## 题库

- 电力交易：1196 道，保留原文件题号；原资料缺少 200、350、352、757。
- 碳管理：8 章、1352 道，保留原教材题干、答案和解析。
- 共 2548 道，每题提供解析；政策题按原题库及题干引用版本学习。存在明确答案冲突或文本缺损的题保留为“原题辨析”，不计对错、不进入模拟测试。
- `data/source/` 保存输入题库；`data/explanations-power-*.json` 保存补充解析；`data/bank.json` 为运行题库；`data/bank-audit.json` 为数量和覆盖核验。

重建题库：`python scripts/prepare-bank.py --require-complete`。原题号稳定，更新题库不会更换学习记录所绑定的题号。

## 功能

自主练习支持按科目、章节、题型选择全部题目，顺序/随机练习和题号跳转。答错停留展示解析，答对继续。提供模拟测试、计时自动交卷、逐题复盘、错题本、收藏、学习统计与历史。

访客可直接练习；注册保留访客记录，登录已有账号合并访客记录。同一账号在手机与电脑间同步学习进度。管理员从 `/admin` 登录，支持题库 JSON 校验、导入、导出、编辑解析和启停题目。

## 本地启动

安装 Node.js 24 或以上，然后在本目录执行：

```powershell
npm ci
Copy-Item .env.example .env
# 修改 .env 中管理员密码
npm run build
npm start
```

访问 http://localhost:4317。开发模式运行 `npm run dev`，自动备份以 `.env` 的 DB_PATH 为准。

```powershell
npm test
npm run build
python scripts/prepare-bank.py --require-complete
npm run backup
```

根目录 `src/` 和 `server/` 是当前生产程序。原 `frontend/`、`backend/`、Prisma 文件保留为旧版历史参考，当前 Docker 镜像不包含它们。

## Sealos 部署

新应用名：`power-carbon-study`。部署资源见 `deploy/sealos/resources.json`，操作说明见 `deploy/sealos/README.md`。单实例，0.2 核/512 MiB，1 GiB 持久卷挂载 `/app/runtime`，数据库 `/app/runtime/study.sqlite`。普通账号可自行注册；本次生成的管理员凭据保存在本机 `deploy/private/access.json`，该目录不会进入 Git 或镜像。

构建流程 `.github/workflows/power-carbon.yml` 在 `codex/sealos-sqlite-upgrade` 分支运行，发布独立版本标签 `ghcr.io/windeer83/testsys:power-carbon-<提交SHA>`。原 `main` 镜像标签不用于这次新应用。

应用每天生成一致性 SQLite 快照并保留 7 天。快照与主库位于同一持久卷，维护时应定期下载独立副本。更新时保留单实例和现有卷，仅切换镜像。通过 HTTPS 访问，账号 Cookie 为 HttpOnly，密码经随机盐 scrypt 散列保存。
