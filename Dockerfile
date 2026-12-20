FROM node:24.21.0-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

# dist/server is self-contained (vite ssr.noExternal in astro.config.mjs): no node_modules here.
FROM node:24.21.0-alpine
# Base-image packages lag Alpine's fixes (busybox, openssl). The server never runs npm or yarn;
# dropping them takes their bundled dependencies out of the scan.
RUN apk upgrade --no-cache && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
           /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /opt/yarn-* /usr/local/bin/yarn /usr/local/bin/yarnpkg
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080
COPY --from=build /app/dist ./dist
COPY package.json ./
EXPOSE 8080
# Numeric, so the kubelet can verify runAsNonRoot. 1000 is the image's `node` user.
USER 1000
CMD ["node", "dist/server/entry.mjs"]
