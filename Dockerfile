FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY index.html tsconfig.json vite.config.ts ./
COPY src ./src
RUN npm run build

FROM node:24-bookworm-slim
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4317 DB_PATH=/app/runtime/study.sqlite
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev && mkdir /app/runtime && chown node:node /app/runtime
COPY --from=build /app/dist ./dist
COPY server ./server
COPY scripts/backup.mjs ./scripts/backup.mjs
COPY data/bank.json ./data/bank.json
USER node
VOLUME ["/app/runtime"]
EXPOSE 4317
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:4317/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node","server/index.mjs"]
