# Sealos 新应用

应用 `power-carbon-study`，空间 `ns-1cqo7ki6`。公网地址：https://kgygjwxiowlc.sealoshzh.site 。最终镜像与验证记录见 `deployment-result.json`。

2026-11-30 上线验证通过：2548题及解析、10项自动测试、12项公网浏览器流程；重建容器后数据库指纹不变，登录和学习记录保留。测试账号已清理。

## 运行配置

- Node.js 24 单容器，同时运行前端和 API。
- StatefulSet 固定 1 实例，CPU 200m、内存 512Mi。
- 端口 4317；HTTPS Ingress，无 NodePort。
- 1 GiB 块存储持久卷，`openebs-lvmpv`，挂载 `/app/runtime`。
- `DB_PATH=/app/runtime/study.sqlite`、`AUTO_BACKUP=1`、`SECURE_COOKIES=1`、`TRUST_PROXY_HOPS=1`。
- 管理员账号通过 Kubernetes Secret 引用；本机凭据见 `../private/access.json`，不要提交凭据文件。

`resources.json` 只有非敏感应用配置。新应用的持久卷独立于其他项目，不需要创建 Sealos 数据库实例。更新时保留卷和路径，仅替换镜像；SQLite 应保持单实例。

## 验证与备份

健康检查 `/api/health` 返回可用题量。上线后验证注册、答题解析、错题、收藏、考试、跨端登录、管理员权限和移动布局，并重启容器确认数据仍在。

每小时检查是否已有当天快照，使用 `VACUUM INTO` 保证快照一致，保留最近 7 天，目录 `/app/runtime/backups`。手动备份在应用终端运行 `node scripts/backup.mjs`，下载返回的文件。恢复前停止写入并备份当前库，将主库和同名 WAL/SHM 留作副本，再替换选定快照。

原 PostgreSQL 版部署说明仅适用于旧 `backend/`；本次新应用无需 DATABASE_URL、JWT_SECRET 或 Prisma 初始化。
