# Inert build recipe. The operator must independently approve an exact official node:24.x.y-slim@sha256:... base.
ARG NODE_IMAGE
FROM ${NODE_IMAGE} AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund --registry=https://registry.npmjs.org/ && npm cache clean --force

FROM ${NODE_IMAGE}
WORKDIR /app
ENV NODE_ENV=production
LABEL org.opencontainers.image.title="Project Consulting Index" \
      org.opencontainers.image.version="0.1.6" \
      org.opencontainers.image.source="https://github.com/ramirkoz/project-consulting-mcp" \
      org.opencontainers.image.licenses="MIT"
COPY package.json LICENSE ./
COPY --from=deps /app/node_modules ./node_modules
COPY src/ ./src/
USER node
ENTRYPOINT ["node","/app/src/index.mjs"]
