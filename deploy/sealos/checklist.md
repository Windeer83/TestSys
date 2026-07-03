# Sealos 上线检查清单

## 上线前

- [ ] GitHub Actions 已成功推送 `ghcr.io/windeer83/testsys:main`
- [ ] GHCR 镜像可被 Sealos 拉取
- [ ] PostgreSQL 已创建
- [ ] `DATABASE_URL` 指向已有 Sealos PostgreSQL
- [ ] `DB_INIT_MODE=safe`
- [ ] 没有设置 `DB_INIT_MODE=push`
- [ ] `ADMIN_PASSWORD` 是强密码
- [ ] `JWT_SECRET` 是长随机字符串
- [ ] `CORS_ORIGIN` 已设置为 Sealos 公网域名

## 上线后

- [ ] `/health` 返回 `{ "ok": true }`
- [ ] `/api` 返回 API 运行信息
- [ ] 首页可以打开
- [ ] 管理后台可以登录
- [ ] 可以导入题库 JSON
- [ ] 练习页可以正常拉题和提交
- [ ] 错题本和学习统计可以写入数据库
